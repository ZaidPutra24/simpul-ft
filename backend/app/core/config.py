from __future__ import annotations

from pathlib import Path

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


class Settings(BaseSettings):
    app_env: str = "development"
    app_name: str = "SIMPUL FT"
    api_v1_prefix: str = "/api/v1"
    database_url: str
    database_ssl: bool = False
    test_database_url: str | None = None
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    encryption_keys: dict[str, str] = Field(default_factory=dict)
    encryption_active_key_id: str | None = None
    dev_seed_password: SecretStr | None = None
    jwt_secret_key: SecretStr | None = None
    auth_refresh_transport: str = "cookie"
    access_token_ttl_minutes: int = 15
    refresh_token_ttl_days: int = 7
    auth_cookie_secure: bool | None = None
    auth_cookie_samesite: str = "lax"
    auth_cookie_domain: str | None = None
    login_failure_limit: int = 5
    login_failure_window_seconds: int = 900
    login_lockout_seconds: int = 900
    login_rate_limit_per_ip: int = 20
    login_rate_limit_window_seconds: int = 60
    evidence_storage_dir: Path = Path(__file__).resolve().parents[2] / "var" / "evidence"
    evidence_max_bytes: int = 20 * 1024 * 1024
    evidence_max_files: int = 5
    malware_scan_command: str | None = None
    malware_scan_timeout_seconds: int = 30
    report_rate_limit_per_ip: int = 10
    report_rate_limit_window_seconds: int = 300
    report_track_rate_limit_per_ip: int = 20
    report_track_rate_limit_window_seconds: int = 300

    @field_validator("database_url")
    @classmethod
    def require_mysql_pymysql(cls, value: str) -> str:
        url = make_url(value)
        if url.drivername != "mysql+pymysql":
            raise ValueError("DATABASE_URL harus menggunakan driver mysql+pymysql.")
        if url.query.get("charset") != "utf8mb4":
            raise ValueError("DATABASE_URL harus menggunakan charset utf8mb4.")
        return value

    @field_validator("test_database_url")
    @classmethod
    def require_test_mysql_pymysql(cls, value: str | None) -> str | None:
        if value is None:
            return value
        url = make_url(value)
        if url.drivername != "mysql+pymysql" or url.query.get("charset") != "utf8mb4":
            raise ValueError("TEST_DATABASE_URL harus memakai mysql+pymysql dan charset utf8mb4.")
        if url.database != "simpul_test":
            raise ValueError("TEST_DATABASE_URL harus menunjuk ke database simpul_test.")
        return value

    @model_validator(mode="after")
    def validate_encryption_keyring(self) -> Settings:
        if not self.encryption_keys and self.encryption_active_key_id is None:
            return self
        if self.encryption_active_key_id not in self.encryption_keys:
            raise ValueError("ENCRYPTION_ACTIVE_KEY_ID harus ada di ENCRYPTION_KEYS.")
        from app.core.encryption import AESGCMKeyRing, EncryptionError

        try:
            AESGCMKeyRing.from_base64(
                self.encryption_keys,
                self.encryption_active_key_id,
            )
        except EncryptionError as error:
            raise ValueError(str(error)) from None
        return self

    @model_validator(mode="after")
    def validate_auth_settings(self) -> Settings:
        if self.auth_refresh_transport not in {"cookie", "body"}:
            raise ValueError("AUTH_REFRESH_TRANSPORT harus bernilai cookie atau body.")
        if self.auth_cookie_samesite not in {"lax", "strict", "none"}:
            raise ValueError("AUTH_COOKIE_SAMESITE harus bernilai lax, strict, atau none.")
        if self.auth_cookie_secure is None:
            self.auth_cookie_secure = self.app_env.lower() != "development"
        if (
            self.auth_refresh_transport == "cookie"
            and self.auth_cookie_samesite == "none"
            and not self.auth_cookie_secure
        ):
            raise ValueError("Cookie SameSite=None hanya dapat dipakai dengan Secure.")
        if self.jwt_secret_key is not None and len(self.jwt_secret_key.get_secret_value()) < 32:
            raise ValueError("JWT_SECRET_KEY harus memiliki minimal 32 karakter.")
        if (
            min(
                self.access_token_ttl_minutes,
                self.refresh_token_ttl_days,
                self.login_failure_limit,
                self.login_failure_window_seconds,
                self.login_lockout_seconds,
                self.login_rate_limit_per_ip,
                self.login_rate_limit_window_seconds,
                self.evidence_max_bytes,
                self.evidence_max_files,
                self.malware_scan_timeout_seconds,
                self.report_rate_limit_per_ip,
                self.report_rate_limit_window_seconds,
                self.report_track_rate_limit_per_ip,
                self.report_track_rate_limit_window_seconds,
            )
            < 1
        ):
            raise ValueError("Pengaturan masa berlaku dan batas login harus lebih besar dari nol.")
        return self

    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[3] / ".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )


settings = Settings()
