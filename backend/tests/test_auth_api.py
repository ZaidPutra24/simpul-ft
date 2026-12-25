import pytest
from argon2 import PasswordHasher
from sqlalchemy import select

from app.core.config import settings
from app.db.seed import seed_reference_data
from app.modules.auth.enums import RoleCode
from app.modules.auth.models import Role, User, UserRole
from app.modules.auth.service import create_access_token

_PASSWORD_HASHER = PasswordHasher()


def _make_user(
    db_session, *, nim: str, email: str, role_code: RoleCode, password: str = "Pass12345!"
):
    role = db_session.scalar(select(Role).where(Role.code == role_code))
    user = User(
        nim_nip=nim,
        name=f"User {role_code.value}",
        email=email,
        password_hash=_PASSWORD_HASHER.hash(password),
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()
    db_session.add(UserRole(user_id=user.id, role_id=role.id))
    db_session.flush()
    return user


def _auth_header(user_id):
    token = create_access_token(user_id)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def auth_settings(monkeypatch):
    monkeypatch.setattr(
        settings,
        "jwt_secret_key",
        type("S", (), {"get_secret_value": lambda self: "test-secret-key-min-32-chars-long!!"})(),
    )
    monkeypatch.setattr(settings, "auth_refresh_transport", "body")
    monkeypatch.setattr(settings, "access_token_ttl_minutes", 15)
    monkeypatch.setattr(settings, "refresh_token_ttl_days", 7)
    monkeypatch.setattr(settings, "login_failure_limit", 5)
    monkeypatch.setattr(settings, "login_failure_window_seconds", 900)
    monkeypatch.setattr(settings, "login_lockout_seconds", 900)
    monkeypatch.setattr(settings, "login_rate_limit_per_ip", 20)
    monkeypatch.setattr(settings, "login_rate_limit_window_seconds", 60)
    return settings


def test_login_me_refresh_logout_body_mode(database_client, db_session, auth_settings):
    seed_reference_data(db_session)
    _make_user(
        db_session,
        nim="1001",
        email="mhs@example.org",
        role_code=RoleCode.MAHASISWA,
        password="Rahasia123!",
    )
    db_session.commit()

    login = database_client.post(
        "/api/v1/auth/login",
        json={"identifier": "1001", "password": "Rahasia123!"},
    )
    assert login.status_code == 200
    body = login.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["refresh_token"]
    assert body["expires_in"] == 900

    me = database_client.get(
        "/api/v1/auth/me", headers={"Authorization": f"Bearer {body['access_token']}"}
    )
    assert me.status_code == 200
    me_body = me.json()
    assert me_body["user"]["nim_nip"] == "1001"
    assert me_body["roles"] == ["mahasiswa"]
    assert "reports:create" in me_body["permissions"]

    refreshed = database_client.post(
        "/api/v1/auth/refresh", json={"refresh_token": body["refresh_token"]}
    )
    assert refreshed.status_code == 200
    refreshed_body = refreshed.json()
    assert refreshed_body["refresh_token"] != body["refresh_token"]

    # old refresh token reuse revoked family
    reuse = database_client.post(
        "/api/v1/auth/refresh", json={"refresh_token": body["refresh_token"]}
    )
    assert reuse.status_code == 401

    logout = database_client.post(
        "/api/v1/auth/logout", json={"refresh_token": refreshed_body["refresh_token"]}
    )
    assert logout.status_code == 200
    assert logout.json()["message"] == "Berhasil keluar."


def test_login_rejects_bad_password(database_client, db_session, auth_settings):
    seed_reference_data(db_session)
    _make_user(
        db_session,
        nim="1002",
        email="mhs2@example.org",
        role_code=RoleCode.MAHASISWA,
        password="Rahasia123!",
    )
    db_session.commit()

    res = database_client.post(
        "/api/v1/auth/login", json={"identifier": "1002", "password": "salah"}
    )
    assert res.status_code == 401
    assert res.json()["error"]["message"] == "Autentikasi diperlukan."


def test_login_lockout_after_repeated_failures(
    database_client, db_session, auth_settings, monkeypatch
):
    monkeypatch.setattr(settings, "login_failure_limit", 2)
    monkeypatch.setattr(settings, "login_rate_limit_per_ip", 100)
    seed_reference_data(db_session)
    _make_user(
        db_session,
        nim="1003",
        email="mhs3@example.org",
        role_code=RoleCode.MAHASISWA,
        password="Rahasia123!",
    )
    db_session.commit()

    for _ in range(2):
        res = database_client.post(
            "/api/v1/auth/login", json={"identifier": "1003", "password": "salah"}
        )
        assert res.status_code == 401

    locked = database_client.post(
        "/api/v1/auth/login", json={"identifier": "1003", "password": "Rahasia123!"}
    )
    assert locked.status_code == 429


@pytest.mark.parametrize("role", list(RoleCode))
def test_me_returns_role_and_permissions_for_each_role(
    database_client, db_session, auth_settings, role
):
    seed_reference_data(db_session)
    user = _make_user(
        db_session,
        nim=f"2{role.value}",
        email=f"{role.value}@example.org",
        role_code=role,
        password="Rahasia123!",
    )
    db_session.commit()

    res = database_client.get("/api/v1/auth/me", headers=_auth_header(user.id))
    assert res.status_code == 200
    body = res.json()
    assert body["roles"] == [role.value]
    assert isinstance(body["permissions"], list)
    assert len(body["permissions"]) > 0


@pytest.mark.parametrize("role", list(RoleCode))
def test_users_endpoint_access_matrix_per_role(database_client, db_session, auth_settings, role):
    seed_reference_data(db_session)
    user = _make_user(
        db_session,
        nim=f"3{role.value}",
        email=f"u-{role.value}@example.org",
        role_code=role,
        password="Rahasia123!",
    )
    db_session.commit()

    res = database_client.get("/api/v1/users", headers=_auth_header(user.id))
    if role == RoleCode.SUPER_ADMIN:
        assert res.status_code == 200
    else:
        assert res.status_code == 403
        assert res.json()["error"]["message"] == "Akses ditolak."


def test_users_endpoint_rejects_unauthenticated(database_client):
    res = database_client.get("/api/v1/users")
    assert res.status_code == 401
