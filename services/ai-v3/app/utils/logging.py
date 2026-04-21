"""Shared structlog utilities — PHI redaction processor."""

import logging

_NAME_TO_LEVEL: dict[str, int] = {
    "DEBUG": logging.DEBUG,
    "INFO": logging.INFO,
    "WARNING": logging.WARNING,
    "ERROR": logging.ERROR,
    "CRITICAL": logging.CRITICAL,
}

_PHI_KEYS = frozenset({
    "fact", "chunk_text", "extracted_text", "message", "content",
    "source_text", "raw_value_text", "summary",
})


def redact_phi(logger, method_name, event_dict):
    """Structlog processor that redacts PHI-sensitive fields."""
    for key in _PHI_KEYS:
        if key in event_dict:
            event_dict[key] = "[REDACTED]"
    return event_dict
