from enum import StrEnum

from sqlalchemy.dialects import mysql
from sqlalchemy.engine.interfaces import Dialect
from sqlalchemy.types import LargeBinary, String, TypeDecorator

from app.core.config import settings
from app.core.encryption import AESGCMKeyRing


class EnumString[EnumValue: StrEnum](TypeDecorator[EnumValue]):
    impl = String
    cache_ok = True

    def __init__(self, enum_class: type[EnumValue], length: int) -> None:
        self.enum_class = enum_class
        super().__init__(length=length)

    @property
    def python_type(self) -> type[EnumValue]:
        return self.enum_class

    def process_bind_param(self, value: EnumValue | str | None, dialect: Dialect) -> str | None:
        if value is None:
            return None
        return self.enum_class(value).value

    def process_result_value(self, value: str | None, dialect: Dialect) -> EnumValue | None:
        if value is None:
            return None
        return self.enum_class(value)


class EncryptedText(TypeDecorator[str]):
    impl = LargeBinary
    cache_ok = True

    def load_dialect_impl(self, dialect: Dialect) -> LargeBinary:
        if dialect.name == "mysql":
            return dialect.type_descriptor(mysql.LONGBLOB())
        return dialect.type_descriptor(LargeBinary())

    def process_bind_param(self, value: str | None, dialect: Dialect) -> bytes | None:
        if value is None:
            return None
        keyring = AESGCMKeyRing.from_base64(
            settings.encryption_keys,
            settings.encryption_active_key_id,
        )
        return keyring.encrypt(value)

    def process_result_value(self, value: bytes | None, dialect: Dialect) -> str | None:
        if value is None:
            return None
        keyring = AESGCMKeyRing.from_base64(
            settings.encryption_keys,
            settings.encryption_active_key_id,
        )
        return keyring.decrypt(bytes(value))
