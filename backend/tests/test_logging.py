import json
import logging

from app.core.logging import StructuredFormatter


def test_structured_formatter_uses_safe_event_allowlist() -> None:
    record = logging.LogRecord(
        name="app.core.errors",
        level=logging.ERROR,
        pathname=__file__,
        lineno=1,
        msg="sensitive report contents",
        args=(),
        exc_info=None,
    )
    record.request_id = "request-id"
    record.exception_type = "RuntimeError"
    record.report_description = "private report description"

    formatted = StructuredFormatter().format(record)
    parsed = json.loads(formatted)

    assert parsed["event"] == "log_event"
    assert parsed["request_id"] == "request-id"
    assert parsed["exception_type"] == "RuntimeError"
    assert "sensitive report contents" not in formatted
    assert "private report description" not in formatted


def test_structured_formatter_preserves_known_request_event() -> None:
    record = logging.LogRecord(
        name="app.core.errors",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="http.request_complete",
        args=(),
        exc_info=None,
    )
    record.method = "GET"
    record.status_code = 200
    record.duration_ms = 1.25

    parsed = json.loads(StructuredFormatter().format(record))

    assert parsed["event"] == "http.request_complete"
    assert parsed["method"] == "GET"
    assert parsed["status_code"] == 200
    assert parsed["duration_ms"] == 1.25
