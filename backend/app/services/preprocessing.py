import base64
import cv2
import numpy as np
from typing import Any


def encode_png_data_url(img_bgr: np.ndarray) -> str:
    ok, buf = cv2.imencode(".png", img_bgr)
    if not ok:
        raise ValueError("Failed to encode image as PNG")
    b64 = base64.b64encode(buf.tobytes()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def decode_image_bytes(data: bytes) -> np.ndarray:
    arr = np.frombuffer(data, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode image bytes with OpenCV")
    return img


def apply_preprocessing(img_bgr: np.ndarray, config: dict[str, Any]) -> np.ndarray:
    out = img_bgr.copy()

    # 1. Optional manual crop (normalized 0..1)
    crop = config.get("crop")
    if isinstance(crop, dict):
        h, w = out.shape[:2]
        x0 = max(0, int(crop.get("x", 0) * w))
        y0 = max(0, int(crop.get("y", 0) * h))
        cw = max(10, int(crop.get("width", 1) * w))
        ch = max(10, int(crop.get("height", 1) * h))
        out = out[y0 : min(h, y0 + ch), x0 : min(w, x0 + cw)]

    # 2. Resolution enhancement (2x bicubic)
    if config.get("upscale") and out.shape[1] < 1800:
        out = cv2.resize(out, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)

    # 3. Manual rotation
    angle = float(config.get("manualRotationDeg", 0) or 0)
    if angle != 0:
        out = _rotate_bound(out, angle)

    # 4. Deskewing via minimum-area bounding box on dark foreground pixels
    if config.get("deskew"):
        out = _deskew_image(out)

    # 5. Denoise
    if config.get("denoise"):
        strength = int(config.get("denoiseStrength", 1) or 1)
        h_param = min(15, 4 * strength)
        out = cv2.fastNlMeansDenoisingColored(out, None, h_param, h_param, 7, 21)

    # 6. Grayscale or working luminance
    use_gray = bool(
        config.get("grayscale")
        or config.get("adaptiveThreshold")
        or config.get("backgroundRemoval")
    )
    if use_gray:
        gray = cv2.cvtColor(out, cv2.COLOR_BGR2GRAY)

        if config.get("backgroundRemoval"):
            dilated = cv2.dilate(gray, np.ones((7, 7), np.uint8))
            bg = cv2.medianBlur(dilated, 21)
            gray = 255 - cv2.absdiff(gray, bg)
            gray = cv2.normalize(gray, None, 0, 255, cv2.NORM_MINMAX)

        if config.get("contrastEnhance"):
            clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
            gray = clahe.apply(gray)

        if config.get("adaptiveThreshold"):
            block_size = int(config.get("thresholdBlockSize", 15) or 15)
            if block_size % 2 == 0:
                block_size += 1
            block_size = max(3, block_size)
            gray = cv2.adaptiveThreshold(
                gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, block_size, 10
            )

        out = cv2.cvtColor(gray, cv2.COLOR_GRAY2BGR)
    elif config.get("contrastEnhance"):
        factor = float(config.get("contrastAmount", 1.25) or 1.25)
        out = cv2.convertScaleAbs(out, alpha=factor, beta=128 * (1 - factor))

    # 7. Sharpening
    if config.get("sharpen"):
        amount = float(config.get("sharpenAmount", 0.8) or 0.8)
        blurred = cv2.GaussianBlur(out, (0, 0), 1.5)
        out = cv2.addWeighted(out, 1.0 + amount, blurred, -amount, 0)

    return out


def _rotate_bound(image: np.ndarray, angle_deg: float) -> np.ndarray:
    h, w = image.shape[:2]
    center = (w / 2.0, h / 2.0)
    mat = cv2.getRotationMatrix2D(center, -angle_deg, 1.0)
    cos = abs(mat[0, 0])
    sin = abs(mat[0, 1])
    new_w = int((h * sin) + (w * cos))
    new_h = int((h * cos) + (w * sin))
    mat[0, 2] += (new_w / 2.0) - center[0]
    mat[1, 2] += (new_h / 2.0) - center[1]
    return cv2.warpAffine(
        image, mat, (new_w, new_h), flags=cv2.INTER_CUBIC, borderValue=(255, 255, 255)
    )


def _deskew_image(image: np.ndarray) -> np.ndarray:
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    gray = cv2.bitwise_not(gray)
    thresh = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY | cv2.THRESH_OTSU)[1]
    coords = np.column_stack(np.where(thresh > 0))
    if len(coords) < 20:
        return image
    angle = cv2.minAreaRect(coords)[-1]
    if angle < -45:
        angle = -(90 + angle)
    else:
        angle = -angle
    if abs(angle) < 0.5 or abs(angle) > 25:
        return image
    return _rotate_bound(image, angle)
