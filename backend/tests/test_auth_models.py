from sqlalchemy.orm import configure_mappers

from app.db.base import Base
from app.modules.auth.models import Role, StudyProgram, User, UserRole


def test_auth_models_map_to_foundation_tables() -> None:
    configure_mappers()

    assert {"study_programs", "roles", "users", "user_roles"} <= set(Base.metadata.tables)
    assert "id" in UserRole.__table__.c
    assert "created_at" in UserRole.__table__.c
    assert "updated_at" in UserRole.__table__.c
    assert UserRole.user_id.foreign_keys
    assert UserRole.role_id.foreign_keys
    assert StudyProgram.__tablename__ == "study_programs"
    assert Role.__tablename__ == "roles"
    assert User.__tablename__ == "users"
