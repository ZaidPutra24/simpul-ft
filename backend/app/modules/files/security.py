from __future__ import annotations

import io
import os
import secrets
import shlex
import subprocess

from PIL import Image, ImageOps

from app.core.config import settings


class EvidenceError(ValueError):
    pass


class MalwareDetected(EvidenceError):
    pass


_ALLOWED_EXTENSIONS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def _sniff_mime_type(content: bytes) -> str | None:
    if content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if content.startswith(b"RIFF") and len(content) > 12 and content[8:12] == b"WEBP":
        return "image/webp"
    return None


def validate_and_process_evidence(content: bytes, *, is_anonymous: bool) -> tuple[bytes, str]:
    """Validate file content (not extension), strip metadata, and run malware scan hook."""
    if not content:
        raise EvidenceError("Berkas kosong.")
    if len(content) > settings.evidence_max_bytes:
        max_mb = settings.evidence_max_bytes // (1024 * 1024)
        raise EvidenceError(f"Ukuran berkas melebihi batas {max_mb} MB.")

    mime_type = _sniff_mime_type(content)
    if mime_type is None:
        raise EvidenceError("Hanya berkas JPEG, PNG, atau WebP yang diizinkan.")

    try:
        with Image.open(io.BytesIO(content)) as image:
            image.verify()
        with Image.open(io.BytesIO(content)) as image:
            image = ImageOps.exif_transpose(image)
            has_alpha = image.mode in ("RGBA", "LA") or (
                image.mode == "P" and "transparency" in image.info
            )
            if is_anonymous or mime_type == "image/jpeg" or not has_alpha:
                clean_image = image.convert("RGB")
                image_format = (
                    "JPEG"
                    if mime_type == "image/jpeg"
                    else "WEBP"
                    if mime_type == "image/webp"
                    else "PNG"
                )
            else:
                clean_image = image.convert("RGBA")
                image_format = "WEBP" if mime_type == "image/webp" else "PNG"

            # Fresh buffer and fresh image avoid carrying EXIF/XMP/IPTC/PNG text chunks.
            clean_image = Image.frombytes(clean_image.mode, clean_image.size, clean_image.tobytes())
            buffer = io.BytesIO()
            if image_format == "JPEG":
                clean_image.save(buffer, format="JPEG", quality=90, optimize=True)
            elif image_format == "WEBP":
                clean_image.save(buffer, format="WEBP")
            else:
                clean_image.save(buffer, format="PNG")
            processed_content = buffer.getvalue()
    except Exception as error:
        raise EvidenceError("Berkas gambar tidak valid atau rusak.") from error

    run_malware_scan(processed_content)
    return processed_content, mime_type


def run_malware_scan(content: bytes) -> None:
    """Configurable malware scan hook. Set MALWARE_SCAN_COMMAND (e.g. clamscan) in production."""
    command = settings.malware_scan_command
    if not command:
        return
    try:
        args = shlex.split(command)
        result = subprocess.run(
            args,
            input=content,
            capture_output=True,
            timeout=settings.malware_scan_timeout_seconds,
            check=False,
        )
    except (subprocess.SubprocessError, OSError) as error:
        raise EvidenceError("Pemindaian malware gagal dijalankan.") from error
    if result.returncode != 0:
        raise MalwareDetected("Berkas terdeteksi mengandung ancaman keamanan.")


def store_evidence_file(content: bytes, mime_type: str) -> str:
    """Write evidence to private storage dir with random filename outside web root."""
    storage_dir = settings.evidence_storage_dir
    storage_dir.mkdir(parents=True, exist_ok=True)
    extension = _ALLOWED_EXTENSIONS[mime_type]
    for _ in range(5):
        storage_key = f"{secrets.token_hex(32)}{extension}"
        file_path = storage_dir / storage_key
        try:
            with open(file_path, "xb") as handle:
                handle.write(content)
            os.chmod(file_path, 0o600)
            return storage_key
        except FileExistsError:
            continue
    raise EvidenceError("Gagal menyimpan berkas bukti.")


def read_evidence_file(storage_key: str) -> bytes:
    storage_dir = settings.evidence_storage_dir.resolve()
    candidate = (storage_dir / storage_key).resolve()
    if candidate.parent != storage_dir or "/" in storage_key or "\\" in storage_key:
        raise EvidenceError("Kunci penyimpanan berkas tidak valid.")
    if not candidate.is_file():
        raise EvidenceError("Berkas bukti tidak ditemukan.")
    return candidate.read_bytes()
