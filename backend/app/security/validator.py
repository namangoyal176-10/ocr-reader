import re
from fastapi import HTTPException
from PIL import Image
import io
from app.config import settings

MAGIC_SIGNATURES = {
    "pdf": lambda b: b.startswith(b"%PDF"),
    "png": lambda b: b.startswith(b"\x89PNG\r\n\x1a\n"),
    "jpeg": lambda b: b.startswith(b"\xff\xd8\xff"),
    "bmp": lambda b: b.startswith(b"BM"),
    "tiff": lambda b: b.startswith(b"II*\x00") or b.startswith(b"MM\x00*"),
    "webp": lambda b: len(b) >= 12 and b[:4] == b"RIFF" and b[8:12] == b"WEBP",
}

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/tiff",
    "image/bmp",
}


def detect_magic_format(data: bytes) -> str | None:
    head = data[:16]
    for fmt, matcher in MAGIC_SIGNATURES.items():
        if matcher(head):
            return fmt
    return None


def validate_upload(data: bytes, filename: str, content_type: str | None) -> str:
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    max_bytes = settings.max_file_size_mb * 1024 * 1024
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds maximum allowed size of {settings.max_file_size_mb} MB.",
        )

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES and content_type != "application/octet-stream":
        raise HTTPException(status_code=415, detail=f"Unsupported MIME type: {content_type}")

    fmt = detect_magic_format(data)
    if not fmt:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file signature for '{filename}'. Must be a valid image or PDF.",
        )

    if fmt != "pdf":
        try:
            Image.MAX_IMAGE_PIXELS = settings.max_image_pixels
            with Image.open(io.BytesIO(data)) as img:
                img.verify()
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Corrupted or unsafe image: {exc}")

    return fmt


def sanitize_text(text: str) -> str:
    # Remove null bytes and non-printable control chars except \n, \r, \t
    return re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", text)
