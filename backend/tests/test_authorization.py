import pytest
from fastapi import HTTPException

from app.core.authorization import require_any_role


def test_role_guard_rejects_user_without_allowed_role() -> None:
    with pytest.raises(HTTPException) as error:
        require_any_role({"mahasiswa"}, {"admin_simpul", "satgas"})

    assert error.value.status_code == 403
    assert error.value.detail == "Akses ditolak."


def test_role_guard_allows_matching_role() -> None:
    require_any_role({"satgas", "mahasiswa"}, {"admin_simpul", "satgas"})
