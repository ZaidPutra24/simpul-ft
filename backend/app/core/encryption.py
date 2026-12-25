from __future__ import annotations

import base64
import binascii
import os
import re
import struct
from collections.abc import Mapping

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

_MAGIC = b"SFT\x01"
_NONCE_LENGTH = 12
_KEY_ID_PATTERN = re.compile(r"^[A-Za-z0-9._-]{1,64}$")
_AAD = b"SIMPUL-FT:report-field:v1"


class EncryptionError(ValueError):
    pass


class UnknownEncryptionKey(EncryptionError):
    pass


class AESGCMKeyRing:
    def __init__(self, keys: Mapping[str, bytes], active_key_id: str) -> None:
        if not keys or active_key_id not in keys:
            raise EncryptionError("Kunci aktif enkripsi tidak tersedia.")
        if any(not _KEY_ID_PATTERN.fullmatch(key_id) for key_id in keys):
            raise EncryptionError("ID kunci enkripsi tidak valid.")
        if any(len(key) != 32 for key in keys.values()):
            raise EncryptionError("Kunci AES-GCM harus berukuran 32 byte.")
        self._keys = dict(keys)
        self.active_key_id = active_key_id

    @classmethod
    def from_base64(cls, keys: Mapping[str, str], active_key_id: str | None) -> AESGCMKeyRing:
        if active_key_id is None:
            raise EncryptionError("ENCRYPTION_ACTIVE_KEY_ID belum diatur.")
        decoded_keys: dict[str, bytes] = {}
        try:
            for key_id, encoded_key in keys.items():
                decoded_keys[key_id] = base64.b64decode(encoded_key, validate=True)
        except (binascii.Error, ValueError):
            raise EncryptionError("Kunci enkripsi harus berupa Base64 yang valid.") from None
        return cls(decoded_keys, active_key_id)

    def encrypt(self, plaintext: str) -> bytes:
        key_id = self.active_key_id.encode("ascii")
        nonce = os.urandom(_NONCE_LENGTH)
        ciphertext = AESGCM(self._keys[self.active_key_id]).encrypt(
            nonce,
            plaintext.encode("utf-8"),
            _AAD,
        )
        return _MAGIC + struct.pack("B", len(key_id)) + key_id + nonce + ciphertext

    def decrypt(self, ciphertext: bytes) -> str:
        key_id, nonce, encrypted_value = self._unpack(ciphertext)
        key = self._keys.get(key_id)
        if key is None:
            raise UnknownEncryptionKey(f"Kunci enkripsi {key_id!r} tidak tersedia.")
        try:
            return AESGCM(key).decrypt(nonce, encrypted_value, _AAD).decode("utf-8")
        except InvalidTag:
            raise EncryptionError("Data terenkripsi tidak dapat diverifikasi.") from None
        except UnicodeDecodeError:
            raise EncryptionError("Data terenkripsi bukan teks UTF-8 yang valid.") from None

    def rotate(self, ciphertext: bytes) -> bytes:
        key_id, _, _ = self._unpack(ciphertext)
        if key_id == self.active_key_id:
            return ciphertext
        return self.encrypt(self.decrypt(ciphertext))

    @staticmethod
    def _unpack(ciphertext: bytes) -> tuple[str, bytes, bytes]:
        if not ciphertext.startswith(_MAGIC):
            raise EncryptionError("Format data terenkripsi tidak dikenal.")
        key_id_length_offset = len(_MAGIC)
        if len(ciphertext) <= key_id_length_offset:
            raise EncryptionError("Data terenkripsi tidak lengkap.")
        key_id_length = ciphertext[key_id_length_offset]
        key_id_start = key_id_length_offset + 1
        nonce_start = key_id_start + key_id_length
        value_start = nonce_start + _NONCE_LENGTH
        if not key_id_length or len(ciphertext) <= value_start:
            raise EncryptionError("Data terenkripsi tidak lengkap.")
        try:
            key_id = ciphertext[key_id_start:nonce_start].decode("ascii")
        except UnicodeDecodeError:
            raise EncryptionError("ID kunci pada data terenkripsi tidak valid.") from None
        if not _KEY_ID_PATTERN.fullmatch(key_id):
            raise EncryptionError("ID kunci pada data terenkripsi tidak valid.")
        return key_id, ciphertext[nonce_start:value_start], ciphertext[value_start:]
