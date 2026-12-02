import json
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from app.security.validator import validate_upload
from app.services.preprocessing import (
    apply_preprocessing,
    decode_image_bytes,
    encode_png_data_url,
)

router = APIRouter(prefix="/api/v1/preprocess", tags=["preprocess"])


@router.post("")
async def preprocess_image(
    file: UploadFile = File(...),
    preprocessing_json: str = Form("{}"),
) -> dict[str, object]:
    raw_bytes = await file.read()
    fmt = validate_upload(raw_bytes, file.filename or "image", file.content_type)
    if fmt == "pdf":
        raise HTTPException(status_code=400, detail="Use /api/v1/ocr/process for PDFs")

    try:
        cfg = json.loads(preprocessing_json) if preprocessing_json else {}
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid preprocessing_json")

    img = decode_image_bytes(raw_bytes)
    out = apply_preprocessing(img, cfg)
    return {
        "width": out.shape[1],
        "height": out.shape[0],
        "imageDataUrl": encode_png_data_url(out),
    }
