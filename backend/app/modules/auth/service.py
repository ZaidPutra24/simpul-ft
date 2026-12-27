from __future__ import annotations

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.modules.auth.models import AuthLoginThrottle, AuthRefreshToken, User
from app.modules.auth.repository import UserRepository

_PASSWORD_HASHER = PasswordHasher()
_DUMMY_PASSWORD_HASH = _PASSWORD_HASHER.hash(secrets.token_urlsafe(32))
_JWT_ISSUER = "simpul-ft"


@dataclass(frozen=True)
class AuthResult:
    user: User
    access_token: str
    refresh_token: str
    csrf_token: str
    expires_in: int


def _secret_key() -> bytes:
    if settings.jwt_secret_key is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Autentikasi belum dikonfigurasi.",
        )
    return settings.jwt_secret_key.get_secret_value().encode("utf-8")


def _utc_now() -> datetime:
    return datetime.now(UTC)


def _subject_hash(scope: str, subject: str) -> str:
    digest = hmac.new(
        _secret_key(),
        f"simpul-login:{scope}:{subject}".encode(),
        hashlib.sha256,
    )
    return digest.hexdigest()


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def create_access_token(user_id: UUID, now: datetime | None = None) -> str:
    issued_at = now or _utc_now()
    expires_at = issued_at + timedelta(minutes=settings.access_token_ttl_minutes)
    return jwt.encode(
        {
            "sub": str(user_id),
            "iat": issued_at,
            "exp": expires_at,
            "iss": _JWT_ISSUER,
            "typ": "access",
            "jti": str(uuid4()),
        },
        _secret_key(),
        algorithm="HS256",
    )


def decode_access_token(token: str) -> UUID:
    try:
        claims = jwt.decode(
            token,
            _secret_key(),
            algorithms=["HS256"],
            issuer=_JWT_ISSUER,
            options={"require": ["exp", "iat", "iss", "sub", "typ", "jti"]},
        )
        if claims.get("typ") != "access":
            raise jwt.InvalidTokenError("Unexpected token type.")
        return UUID(claims["sub"])
    except (jwt.InvalidTokenError, TypeError, ValueError, KeyError) as error:
        raise ValueError("Invalid access token.") from error


class AuthService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.users = UserRepository(session)

    def login(self, identifier: str, password: str, client_ip: str) -> AuthResult:
        now = _utc_now()
        normalized_identifier = identifier.strip()
        if "@" in normalized_identifier:
            normalized_identifier = normalized_identifier.lower()

        ip_throttle = self.users.ensure_throttle(
            scope="ip",
            subject_hash=_subject_hash("ip", client_ip),
            now=now,
        )
        identifier_throttle = self.users.ensure_throttle(
            scope="identifier",
            subject_hash=_subject_hash("identifier", normalized_identifier.lower()),
            now=now,
        )
        self._reset_expired_window(
            ip_throttle,
            now=now,
            window_seconds=settings.login_rate_limit_window_seconds,
        )
        self._reset_expired_window(
            identifier_throttle,
            now=now,
            window_seconds=settings.login_failure_window_seconds,
        )

        if ip_throttle.request_count >= settings.login_rate_limit_per_ip:
            self.session.commit()
            raise self._too_many_requests()
        ip_throttle.request_count += 1

        if identifier_throttle.locked_until is not None and identifier_throttle.locked_until > now:
            self.session.commit()
            raise self._too_many_requests()

        user = self.users.get_by_identifier(normalized_identifier)
        password_hash = user.password_hash if user is not None else _DUMMY_PASSWORD_HASH
        try:
            password_matches = _PASSWORD_HASHER.verify(password_hash, password)
        except (VerifyMismatchError, VerificationError, InvalidHashError):
            password_matches = False

        if user is None or not user.is_active or not password_matches:
            identifier_throttle.failed_count += 1
            if identifier_throttle.failed_count >= settings.login_failure_limit:
                identifier_throttle.locked_until = now + timedelta(
                    seconds=settings.login_lockout_seconds
                )
            self.session.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Kredensial tidak valid.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        identifier_throttle.failed_count = 0
        identifier_throttle.locked_until = None
        refresh_token = secrets.token_urlsafe(48)
        refresh_expires = now + timedelta(days=settings.refresh_token_ttl_days)
        self.users.add_refresh_token(
            AuthRefreshToken(
                family_id=uuid4(),
                user_id=user.id,
                token_hash=_token_hash(refresh_token),
                expires_at=refresh_expires,
            )
        )
        self.session.commit()
        return self._result(user, refresh_token, now)

    def refresh(self, refresh_token: str) -> AuthResult:
        now = _utc_now()
        token_record = self.users.get_refresh_token(_token_hash(refresh_token), lock=True)
        if token_record is None:
            self.session.rollback()
            raise self._invalid_refresh()

        if token_record.revoked_at is not None:
            self.users.revoke_refresh_family(token_record.family_id, now)
            self.session.commit()
            raise self._invalid_refresh()
        if token_record.expires_at <= now:
            token_record.revoked_at = now
            self.session.commit()
            raise self._invalid_refresh()

        user = self.users.get_by_id(token_record.user_id)
        if user is None or not user.is_active:
            self.users.revoke_refresh_family(token_record.family_id, now)
            self.session.commit()
            raise self._invalid_refresh()

        token_record.revoked_at = now
        new_refresh_token = secrets.token_urlsafe(48)
        self.users.add_refresh_token(
            AuthRefreshToken(
                family_id=token_record.family_id,
                user_id=user.id,
                token_hash=_token_hash(new_refresh_token),
                expires_at=now + timedelta(days=settings.refresh_token_ttl_days),
            )
        )
        self.session.commit()
        return self._result(user, new_refresh_token, now)

    def logout(self, refresh_token: str | None) -> None:
        if not refresh_token:
            return
        now = _utc_now()
        token_record = self.users.get_refresh_token(_token_hash(refresh_token), lock=True)
        if token_record is None:
            self.session.rollback()
            return
        if token_record.revoked_at is not None:
            self.users.revoke_refresh_family(token_record.family_id, now)
        else:
            token_record.revoked_at = now
        self.session.commit()

    def change_password(
        self,
        user: User,
        current_password: str,
        new_password: str,
    ) -> None:
        try:
            password_matches = _PASSWORD_HASHER.verify(user.password_hash, current_password)
        except (VerifyMismatchError, VerificationError, InvalidHashError):
            password_matches = False
        if not password_matches:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Kata sandi saat ini tidak sesuai.",
            )
        if new_password == current_password:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
                detail="Kata sandi baru harus berbeda dari kata sandi saat ini.",
            )
        user.password_hash = _PASSWORD_HASHER.hash(new_password)
        self.session.commit()

    @staticmethod
    def _reset_expired_window(
        throttle: AuthLoginThrottle,
        *,
        now: datetime,
        window_seconds: int,
    ) -> None:
        if (now - throttle.window_started_at).total_seconds() >= window_seconds:
            throttle.window_started_at = now
            throttle.request_count = 0
            throttle.failed_count = 0
            if throttle.locked_until is None or throttle.locked_until <= now:
                throttle.locked_until = None

    @staticmethod
    def _too_many_requests() -> HTTPException:
        return HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Terlalu banyak percobaan login. Coba lagi nanti.",
        )

    @staticmethod
    def _invalid_refresh() -> HTTPException:
        return HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token tidak valid.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    @staticmethod
    def _result(user: User, refresh_token: str, now: datetime) -> AuthResult:
        return AuthResult(
            user=user,
            access_token=create_access_token(user.id, now),
            refresh_token=refresh_token,
            csrf_token=secrets.token_urlsafe(32),
            expires_in=settings.access_token_ttl_minutes * 60,
        )
