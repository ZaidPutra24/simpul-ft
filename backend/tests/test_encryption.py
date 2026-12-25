import base64

import pytest
from sqlalchemy.dialects import mysql

import app.db.types as database_types
from app.core.encryption import (
    AESGCMKeyRing,
    EncryptionError,
    UnknownEncryptionKey,
)
from app.db.types import EncryptedText


def test_aes_gcm_encrypts_and_decrypts_without_storing_plaintext() -> None:
    keyring = AESGCMKeyRing({"test-v1": b"\x01" * 32}, "test-v1")
    plaintext = "informasi pengaduan rahasia"

    encrypted = keyring.encrypt(plaintext)

    assert plaintext.encode("utf-8") not in encrypted
    assert keyring.decrypt(encrypted) == plaintext


def test_key_rotation_reads_old_key_and_reencrypts_with_active_key() -> None:
    old_key = b"\x01" * 32
    new_key = b"\x02" * 32
    old_keyring = AESGCMKeyRing({"key-v1": old_key}, "key-v1")
    rotating_keyring = AESGCMKeyRing(
        {"key-v1": old_key, "key-v2": new_key},
        "key-v2",
    )
    ciphertext = old_keyring.encrypt("laporan")

    rotated = rotating_keyring.rotate(ciphertext)

    assert rotated != ciphertext
    assert b"key-v2" in rotated
    assert rotating_keyring.decrypt(rotated) == "laporan"
    assert old_keyring.decrypt(ciphertext) == "laporan"


def test_rotation_requires_old_key_to_decrypt_existing_ciphertext() -> None:
    old_ciphertext = AESGCMKeyRing({"old": b"\x01" * 32}, "old").encrypt("laporan")
    new_keyring = AESGCMKeyRing({"new": b"\x02" * 32}, "new")

    with pytest.raises(UnknownEncryptionKey):
        new_keyring.rotate(old_ciphertext)


def test_invalid_ciphertext_does_not_fall_back_to_plaintext() -> None:
    keyring = AESGCMKeyRing({"key-v1": b"\x01" * 32}, "key-v1")

    with pytest.raises(EncryptionError):
        keyring.decrypt(b"private report text")


def test_modified_ciphertext_is_rejected() -> None:
    keyring = AESGCMKeyRing({"key-v1": b"\x01" * 32}, "key-v1")
    ciphertext = bytearray(keyring.encrypt("laporan"))
    ciphertext[-1] ^= 1

    with pytest.raises(EncryptionError):
        keyring.decrypt(bytes(ciphertext))


def test_encrypted_sqlalchemy_type_uses_configured_keyring(monkeypatch) -> None:
    key = b"\x07" * 32
    monkeypatch.setattr(
        database_types.settings,
        "encryption_keys",
        {"test": base64.b64encode(key).decode()},
    )
    monkeypatch.setattr(database_types.settings, "encryption_active_key_id", "test")
    column_type = EncryptedText()

    stored = column_type.process_bind_param("sensitive content", mysql.dialect())
    loaded = column_type.process_result_value(stored, mysql.dialect())

    assert stored is not None
    assert b"sensitive content" not in stored
    assert loaded == "sensitive content"
