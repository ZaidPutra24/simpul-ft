from logging.config import fileConfig

from sqlalchemy import engine_from_config, pool

from alembic import context
from app.core.config import settings
from app.db.base import Base
from app.db.session import build_database_connect_args
from app.modules.audit.models import AuditLog
from app.modules.auth.models import (
    AuthLoginThrottle,
    AuthRefreshToken,
    Role,
    StudyProgram,
    User,
    UserRole,
)
from app.modules.files.models import StoredFile
from app.modules.notifications.models import ContentPage, Notification
from app.modules.simpul.models import (
    Aspiration,
    Feedback,
    Mediation,
    MediationAgreement,
    Report,
    ReportAssignment,
    ReportAttachment,
    ReportCategory,
    ReportMessage,
    ReportStatusHistory,
)

config = context.config
config.set_main_option("sqlalchemy.url", settings.database_url.replace("%", "%%"))

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata
_registered_models = (
    StudyProgram,
    Role,
    User,
    UserRole,
    AuthRefreshToken,
    AuthLoginThrottle,
    StoredFile,
    AuditLog,
    ReportCategory,
    Report,
    ReportAttachment,
    ReportAssignment,
    ReportStatusHistory,
    ReportMessage,
    Mediation,
    MediationAgreement,
    Aspiration,
    Feedback,
    ContentPage,
    Notification,
)
if {model.__tablename__ for model in _registered_models} != set(target_metadata.tables):
    raise RuntimeError("Model SQLAlchemy belum seluruhnya terdaftar di Alembic.")
version_table_opts = {
    "mysql_engine": "InnoDB",
    "mysql_charset": "utf8mb4",
    "mysql_collate": "utf8mb4_unicode_ci",
}


def run_migrations_offline() -> None:
    context.configure(
        url=settings.database_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        compare_type=True,
        version_table_opts=version_table_opts,
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    provided_connection = config.attributes.get("connection")
    if provided_connection is not None:
        context.configure(
            connection=provided_connection,
            target_metadata=target_metadata,
            compare_type=True,
            version_table_opts=version_table_opts,
        )
        with context.begin_transaction():
            context.run_migrations()
        provided_connection.commit()
        return

    connectable = engine_from_config(
        {"sqlalchemy.url": settings.database_url},
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=build_database_connect_args(),
    )
    with connectable.connect() as connection:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            compare_type=True,
            version_table_opts=version_table_opts,
        )
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
