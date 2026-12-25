from __future__ import annotations

import hashlib
import hmac
import threading
import time
from collections import defaultdict, deque

from fastapi import HTTPException, status

from app.core.config import settings


class InMemoryRateLimiter:
    """Rate limit tanpa menyimpan atau mencatat alamat IP.

    Kunci disimpan sebagai HMAC dari IP + scope hanya di memori proses dan
    dibuang setelah jendela waktu berlalu.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._last_cleanup = time.monotonic()

    def _key(self, scope: str, subject: str) -> str:
        secret = settings.jwt_secret_key
        secret_bytes = (
            secret.get_secret_value().encode("utf-8")
            if secret is not None
            else b"simpul-ft-ephemeral-rate-limit"
        )
        digest = hmac.new(secret_bytes, f"{scope}:{subject}".encode(), hashlib.sha256)
        return digest.hexdigest()

    def _config(self, scope: str) -> tuple[int, int]:
        if scope == "report_create":
            return (settings.report_rate_limit_per_ip, settings.report_rate_limit_window_seconds)
        if scope == "report_track":
            return (
                settings.report_track_rate_limit_per_ip,
                settings.report_track_rate_limit_window_seconds,
            )
        if scope == "track_failure":
            return 5, 900
        raise ValueError(f"Unknown rate limit scope: {scope}")

    def _prune(self, hits: deque[float], now: float, window: int) -> None:
        while hits and now - hits[0] >= window:
            hits.popleft()

    def _cleanup(self, now: float, window: int) -> None:
        if now - self._last_cleanup <= window:
            return
        for item_key in list(self._hits):
            item_hits = self._hits[item_key]
            self._prune(item_hits, now, window)
            if not item_hits:
                del self._hits[item_key]
        self._last_cleanup = now

    def check(self, scope: str, client_ip_or_id: str) -> None:
        now = time.monotonic()
        limit, window = self._config(scope)
        key = self._key(scope, client_ip_or_id)
        with self._lock:
            self._cleanup(now, window)
            hits = self._hits[key]
            self._prune(hits, now, window)
            if len(hits) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Terlalu banyak permintaan. Coba lagi nanti.",
                )
            hits.append(now)

    def is_limited(self, scope: str, subject: str) -> bool:
        now = time.monotonic()
        limit, window = self._config(scope)
        key = self._key(scope, subject)
        with self._lock:
            self._cleanup(now, window)
            hits = self._hits[key]
            self._prune(hits, now, window)
            return len(hits) >= limit

    def record(self, scope: str, subject: str) -> None:
        now = time.monotonic()
        _limit, window = self._config(scope)
        key = self._key(scope, subject)
        with self._lock:
            self._cleanup(now, window)
            hits = self._hits[key]
            self._prune(hits, now, window)
            hits.append(now)


rate_limiter = InMemoryRateLimiter()
