import pytest
from fastapi import HTTPException
from app.security.validator import sanitize_text, validate_upload


def test_empty_upload_rejected():
    with pytest.raises(HTTPException) as exc:
        validate_upload(b"", "empty.png", "image/png")
    assert exc.value.status_code == 400


def test_spoofed_magic_bytes_rejected():
    with pytest.raises(HTTPException) as exc:
        validate_upload(b"#!/bin/sh\nrm -rf /", "evil.png", "image/png")
    assert exc.value.status_code == 400


def test_corrupted_png_rejected():
    with pytest.raises(HTTPException) as exc:
        validate_upload(b"\x89PNG\r\n\x1a\ncorrupted_payload", "broken.png", "image/png")
    assert exc.value.status_code == 400


def test_sanitize_text_strips_control_chars():
    dirty = "Hello\x00World\x07\nLine2\tTabbed"
    assert sanitize_text(dirty) == "HelloWorld\nLine2\tTabbed"
