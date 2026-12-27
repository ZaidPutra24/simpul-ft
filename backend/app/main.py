from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.errors import install_error_handlers
from app.core.logging import configure_logging
from app.core.openapi import install_openapi
from app.modules.audit.router import router as audit_router
from app.modules.auth.router import router as auth_router
from app.modules.files.router import router as files_router
from app.modules.health.router import router as health_router
from app.modules.notifications.router import router as notifications_router
from app.modules.simpul.router import router as simpul_router
from app.modules.users.router import router as users_router

configure_logging()

_is_production = settings.app_env.lower() == "production"
app = FastAPI(
    title=settings.app_name,
    docs_url=None if _is_production else "/docs",
    redoc_url=None if _is_production else "/redoc",
    openapi_url=None if _is_production else "/openapi.json",
)
install_error_handlers(app)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix=settings.api_v1_prefix)
app.include_router(auth_router, prefix=f"{settings.api_v1_prefix}/auth")
app.include_router(users_router, prefix=f"{settings.api_v1_prefix}/users")
app.include_router(simpul_router, prefix=f"{settings.api_v1_prefix}/simpul")
app.include_router(notifications_router, prefix=f"{settings.api_v1_prefix}/notifications")
app.include_router(files_router, prefix=f"{settings.api_v1_prefix}/files")
app.include_router(audit_router, prefix=f"{settings.api_v1_prefix}/audit")
install_openapi(app)
