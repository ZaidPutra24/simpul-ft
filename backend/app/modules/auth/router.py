import secrets

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.core.authorization import current_user_roles, get_current_user, permissions_for_roles
from app.core.config import settings
from app.db.session import get_db
from app.modules.auth.models import User
from app.modules.auth.schema import (
    ChangePasswordRequest,
    ChangePasswordResponse,
    CurrentUserResponse,
    LoginRequest,
    LogoutResponse,
    RefreshRequest,
    TokenResponse,
    UserRead,
)
from app.modules.auth.service import AuthResult, AuthService

router = APIRouter(tags=["Autentikasi"])


def _client_ip(request: Request) -> str:
    if request.client is None:
        return "unknown"
    return request.client.host


def _set_auth_cookies(response: Response, result: AuthResult) -> None:
    base_options: dict[str, object] = {
        "secure": bool(settings.auth_cookie_secure),
        "samesite": settings.auth_cookie_samesite,
        "max_age": settings.refresh_token_ttl_days * 24 * 60 * 60,
    }
    if settings.auth_cookie_domain:
        base_options["domain"] = settings.auth_cookie_domain
    response.set_cookie(
        "simpul_refresh",
        result.refresh_token,
        httponly=True,
        path=f"{settings.api_v1_prefix}/auth",
        **base_options,
    )
    response.set_cookie(
        "simpul_csrf",
        result.csrf_token,
        httponly=False,
        path="/",
        **base_options,
    )


def _clear_auth_cookies(response: Response) -> None:
    base_options: dict[str, object] = {
        "secure": bool(settings.auth_cookie_secure),
        "samesite": settings.auth_cookie_samesite,
    }
    if settings.auth_cookie_domain:
        base_options["domain"] = settings.auth_cookie_domain
    response.delete_cookie(
        "simpul_refresh",
        httponly=True,
        path=f"{settings.api_v1_prefix}/auth",
        **base_options,
    )
    response.delete_cookie(
        "simpul_csrf",
        httponly=False,
        path="/",
        **base_options,
    )


def _validate_csrf(csrf_cookie: str | None, csrf_header: str | None) -> None:
    if not csrf_cookie or not csrf_header or not secrets.compare_digest(csrf_cookie, csrf_header):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Token CSRF tidak valid.",
        )


@router.post(
    "/login",
    response_model=TokenResponse,
    response_model_exclude_none=True,
    summary="Login akun",
)
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    session: Session = Depends(get_db),
) -> TokenResponse:
    result = AuthService(session).login(payload.identifier, payload.password, _client_ip(request))
    response_data = TokenResponse(
        access_token=result.access_token,
        expires_in=result.expires_in,
        refresh_token=result.refresh_token if settings.auth_refresh_transport == "body" else None,
        csrf_token=result.csrf_token if settings.auth_refresh_transport == "body" else None,
    )
    if settings.auth_refresh_transport == "cookie":
        _set_auth_cookies(response, result)
    return response_data


@router.post(
    "/refresh",
    response_model=TokenResponse,
    response_model_exclude_none=True,
    summary="Rotasi refresh token",
)
def refresh(
    request: Request,
    response: Response,
    payload: RefreshRequest | None = None,
    csrf_header: str | None = Header(default=None, alias="X-CSRF-Token"),
    session: Session = Depends(get_db),
) -> TokenResponse:
    if settings.auth_refresh_transport == "cookie":
        _validate_csrf(request.cookies.get("simpul_csrf"), csrf_header)
        refresh_token = request.cookies.get("simpul_refresh")
    else:
        refresh_token = payload.refresh_token if payload is not None else None
    if not refresh_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token tidak valid.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    result = AuthService(session).refresh(refresh_token)
    response_data = TokenResponse(
        access_token=result.access_token,
        expires_in=result.expires_in,
        refresh_token=result.refresh_token if settings.auth_refresh_transport == "body" else None,
        csrf_token=result.csrf_token if settings.auth_refresh_transport == "body" else None,
    )
    if settings.auth_refresh_transport == "cookie":
        _set_auth_cookies(response, result)
    return response_data


@router.post("/logout", response_model=LogoutResponse, summary="Logout dan cabut refresh token")
def logout(
    request: Request,
    response: Response,
    payload: RefreshRequest | None = None,
    csrf_header: str | None = Header(default=None, alias="X-CSRF-Token"),
    session: Session = Depends(get_db),
) -> LogoutResponse:
    if settings.auth_refresh_transport == "cookie":
        if request.cookies.get("simpul_refresh"):
            _validate_csrf(request.cookies.get("simpul_csrf"), csrf_header)
        refresh_token = request.cookies.get("simpul_refresh")
        _clear_auth_cookies(response)
    else:
        refresh_token = payload.refresh_token if payload is not None else None
    AuthService(session).logout(refresh_token)
    return LogoutResponse()


@router.post(
    "/change-password",
    response_model=ChangePasswordResponse,
    summary="Ubah kata sandi akun aktif",
)
def change_password(
    payload: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    session: Session = Depends(get_db),
) -> ChangePasswordResponse:
    AuthService(session).change_password(
        user,
        current_password=payload.current_password,
        new_password=payload.new_password,
    )
    return ChangePasswordResponse()


@router.get(
    "/me",
    response_model=CurrentUserResponse,
    summary="Akun dan izin aktif",
)
def get_me(
    user: User = Depends(get_current_user),
    session: Session = Depends(get_db),
) -> CurrentUserResponse:
    roles = current_user_roles(user, session)
    return CurrentUserResponse(
        user=UserRead.model_validate(user),
        roles=roles,
        permissions=permissions_for_roles(roles),
    )
