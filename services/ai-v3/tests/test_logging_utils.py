"""Tests for the shared logging utility."""
import pytest
from app.utils.logging import _PHI_KEYS, redact_phi, _NAME_TO_LEVEL


class TestPhiKeys:
    """Test the PHI key constants."""

    def test_phi_keys_is_frozenset(self):
        assert isinstance(_PHI_KEYS, frozenset)

    def test_phi_keys_not_empty(self):
        assert len(_PHI_KEYS) > 0

    def test_phi_keys_contains_expected(self):
        """Common PHI fields should be in the redaction set."""
        expected = {"content", "extracted_text", "message", "summary"}
        assert expected.issubset(_PHI_KEYS)


class TestRedactPhi:
    """Test the PHI redaction processor."""

    def test_redacts_content_field(self):
        event = {"content": "sensitive data", "level": "info"}
        result = redact_phi(None, None, event)
        assert result["content"] == "[REDACTED]"

    def test_redacts_message_field(self):
        event = {"message": "Patient info", "event": "test"}
        result = redact_phi(None, None, event)
        assert result["message"] == "[REDACTED]"
        assert result["event"] == "test"  # non-PHI preserved

    def test_preserves_non_phi_fields(self):
        event = {"status": "ok", "count": 42, "event": "test"}
        result = redact_phi(None, None, event)
        assert result["status"] == "ok"
        assert result["count"] == 42

    def test_redacts_multiple_phi_fields(self):
        event = {"summary": "secret", "content": "also secret", "event": "log"}
        result = redact_phi(None, None, event)
        assert result["summary"] == "[REDACTED]"
        assert result["content"] == "[REDACTED]"
        assert result["event"] == "log"

    def test_empty_event(self):
        result = redact_phi(None, None, {})
        assert result == {}

    def test_returns_same_dict(self):
        """redact_phi should mutate and return the same dict."""
        event = {"content": "data"}
        result = redact_phi(None, None, event)
        assert result is event


class TestNameToLevel:
    """Test the log level mapping."""

    def test_contains_standard_levels(self):
        assert "DEBUG" in _NAME_TO_LEVEL
        assert "INFO" in _NAME_TO_LEVEL
        assert "WARNING" in _NAME_TO_LEVEL
        assert "ERROR" in _NAME_TO_LEVEL
        assert "CRITICAL" in _NAME_TO_LEVEL

    def test_levels_are_integers(self):
        for name, level in _NAME_TO_LEVEL.items():
            assert isinstance(level, int), f"{name} level is not an int"

    def test_levels_are_ordered(self):
        assert _NAME_TO_LEVEL["DEBUG"] < _NAME_TO_LEVEL["INFO"]
        assert _NAME_TO_LEVEL["INFO"] < _NAME_TO_LEVEL["WARNING"]
        assert _NAME_TO_LEVEL["WARNING"] < _NAME_TO_LEVEL["ERROR"]

    def test_debug_is_10(self):
        assert _NAME_TO_LEVEL["DEBUG"] == 10

    def test_info_is_20(self):
        assert _NAME_TO_LEVEL["INFO"] == 20
