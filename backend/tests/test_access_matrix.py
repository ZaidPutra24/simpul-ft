import pytest
from fastapi import HTTPException

from app.core.authorization import permissions_for_roles, require_any_role
from app.modules.auth.enums import RoleCode

ALL_ROLES = [role.value for role in RoleCode]

# Matriks akses per peran (endpoint/kebutuhan -> peran yang diizinkan)
ACCESS_MATRIX: dict[str, set[str]] = {
    "users:manage": {RoleCode.SUPER_ADMIN.value},
    "reports:verify": {RoleCode.ADMIN_SIMPUL.value},
    "reports:update_assigned": {RoleCode.PETUGAS_SIMPUL.value},
    "reports:sensitive_assigned": {RoleCode.SATGAS_PPKPT.value},
    "dashboard:read": {RoleCode.PIMPINAN.value, RoleCode.AUDITOR.value},
    "audit:read": {RoleCode.SUPER_ADMIN.value, RoleCode.AUDITOR.value},
    "reports:create": {RoleCode.MAHASISWA.value},
}


@pytest.mark.parametrize("role", ALL_ROLES)
def test_every_role_has_defined_permission_set(role: str) -> None:
    perms = permissions_for_roles([role])
    assert isinstance(perms, list)
    assert len(perms) > 0
    assert perms == sorted(perms)


@pytest.mark.parametrize("role", ALL_ROLES)
def test_only_super_admin_can_manage_users(role: str) -> None:
    allowed = ACCESS_MATRIX["users:manage"]
    if role in allowed:
        require_any_role([role], allowed)
    else:
        with pytest.raises(HTTPException) as err:
            require_any_role([role], allowed)
        assert err.value.status_code == 403


@pytest.mark.parametrize("role", ALL_ROLES)
def test_only_admin_simpul_can_verify_reports(role: str) -> None:
    allowed = ACCESS_MATRIX["reports:verify"]
    if role in allowed:
        require_any_role([role], allowed)
    else:
        with pytest.raises(HTTPException) as err:
            require_any_role([role], allowed)
        assert err.value.status_code == 403


@pytest.mark.parametrize("role", ALL_ROLES)
def test_only_petugas_can_update_assigned_reports(role: str) -> None:
    allowed = ACCESS_MATRIX["reports:update_assigned"]
    if role in allowed:
        require_any_role([role], allowed)
    else:
        with pytest.raises(HTTPException) as err:
            require_any_role([role], allowed)
        assert err.value.status_code == 403


@pytest.mark.parametrize("role", ALL_ROLES)
def test_only_satgas_can_handle_sensitive_assigned(role: str) -> None:
    allowed = ACCESS_MATRIX["reports:sensitive_assigned"]
    if role in allowed:
        require_any_role([role], allowed)
    else:
        with pytest.raises(HTTPException) as err:
            require_any_role([role], allowed)
        assert err.value.status_code == 403


@pytest.mark.parametrize("role", ALL_ROLES)
def test_dashboard_read_only_pimpinan_and_auditor(role: str) -> None:
    allowed = ACCESS_MATRIX["dashboard:read"]
    if role in allowed:
        require_any_role([role], allowed)
    else:
        with pytest.raises(HTTPException) as err:
            require_any_role([role], allowed)
        assert err.value.status_code == 403


@pytest.mark.parametrize("role", ALL_ROLES)
def test_audit_read_only_super_admin_and_auditor(role: str) -> None:
    allowed = ACCESS_MATRIX["audit:read"]
    if role in allowed:
        require_any_role([role], allowed)
    else:
        with pytest.raises(HTTPException) as err:
            require_any_role([role], allowed)
        assert err.value.status_code == 403


@pytest.mark.parametrize("role", ALL_ROLES)
def test_only_mahasiswa_can_create_report(role: str) -> None:
    allowed = ACCESS_MATRIX["reports:create"]
    if role in allowed:
        require_any_role([role], allowed)
    else:
        with pytest.raises(HTTPException) as err:
            require_any_role([role], allowed)
        assert err.value.status_code == 403


def test_permissions_for_roles_union_and_sorted() -> None:
    perms = permissions_for_roles([RoleCode.SUPER_ADMIN.value, RoleCode.AUDITOR.value])
    assert perms == sorted(set(perms))
    assert "users:read" in perms
    assert "dashboard:read" in perms
    assert "audit:read" in perms


def test_unknown_role_has_no_permissions() -> None:
    assert permissions_for_roles(["bukan_role"]) == []
