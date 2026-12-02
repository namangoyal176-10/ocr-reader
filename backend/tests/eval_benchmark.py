"""
Real OCR Evaluation Benchmark for Lumina OCR.
Generates a controlled ground-truth dataset across challenging conditions:
1. Clear printed text
2. Blurry image (Gaussian blur)
3. Rotated document (7 deg skew)
4. Low-contrast document
5. Multi-column document
6. Empty / blank image

Measures actual Character Error Rate (CER), Word Error Rate (WER),
recognition accuracy, latency (ms), and peak memory (MB) via tracemalloc.
"""
import json
import time
import tracemalloc
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from app.services.paddle_service import run_paddle_ocr
from app.services.preprocessing import apply_preprocessing


def levenshtein(a: list[str] | str, b: list[str] | str) -> int:
    n, m = len(a), len(b)
    if n == 0:
        return m
    if m == 0:
        return n
    dp = list(range(m + 1))
    for i in range(1, n + 1):
        prev = dp[0]
        dp[0] = i
        for j in range(1, m + 1):
            cur = dp[j]
            cost = 0 if a[i - 1] == b[j - 1] else 1
            dp[j] = min(dp[j] + 1, dp[j - 1] + 1, prev + cost)
            prev = cur
    return dp[m]


def compute_cer_wer(gt: str, pred: str) -> tuple[float, float]:
    gt_norm = " ".join(gt.split())
    pred_norm = " ".join(pred.split())
    cer = levenshtein(gt_norm, pred_norm) / max(1, len(gt_norm))
    gt_words = gt_norm.split()
    pred_words = pred_norm.split()
    wer = levenshtein(gt_words, pred_words) / max(1, len(gt_words))
    return round(cer, 4), round(wer, 4)


def render_text_image(
    lines: list[str],
    size: tuple[int, int] = (900, 320),
    bg_color: tuple[int, int, int] = (255, 255, 255),
    fg_color: tuple[int, int, int] = (15, 15, 15),
    font_size: int = 28,
) -> np.ndarray:
    img = Image.new("RGB", size, color=bg_color)
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", font_size)
    except Exception:
        font = ImageFont.load_default()
    y = 40
    for line in lines:
        draw.text((45, y), line, fill=fg_color, font=font)
        y += font_size + 16
    return cv2.cvtColor(np.array(img), cv2.COLOR_RGB2BGR)


def build_dataset() -> list[dict]:
    gt_1 = "Lumina OCR delivers accurate document intelligence."
    clear_img = render_text_image(["Lumina OCR delivers", "accurate document intelligence."])

    gt_2 = "Invoice #2026-8841 Total Due $1,240.00"
    blur_img = cv2.GaussianBlur(
        render_text_image(["Invoice #2026-8841", "Total Due $1,240.00"]), (5, 5), 1.4
    )

    gt_3 = "Rotated document alignment verification test."
    base_rot = render_text_image(["Rotated document alignment", "verification test."])
    h, w = base_rot.shape[:2]
    mat = cv2.getRotationMatrix2D((w / 2, h / 2), 7.0, 1.0)
    rot_img = cv2.warpAffine(base_rot, mat, (w, h), borderValue=(255, 255, 255))

    gt_4 = "Low contrast scanned receipt sample 450.25"
    low_c_img = render_text_image(
        ["Low contrast scanned", "receipt sample 450.25"],
        bg_color=(200, 200, 200),
        fg_color=(145, 145, 145),
    )

    gt_5 = "Column One Header Alpha Beta Column Two Header Gamma Delta"
    multi = Image.new("RGB", (1000, 260), color=(255, 255, 255))
    draw = ImageDraw.Draw(multi)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", 26)
    except Exception:
        font = ImageFont.load_default()
    draw.text((40, 45), "Column One Header", fill=(10, 10, 10), font=font)
    draw.text((40, 95), "Alpha Beta", fill=(10, 10, 10), font=font)
    draw.text((540, 45), "Column Two Header", fill=(10, 10, 10), font=font)
    draw.text((540, 95), "Gamma Delta", fill=(10, 10, 10), font=font)
    multi_img = cv2.cvtColor(np.array(multi), cv2.COLOR_RGB2BGR)

    empty_img = np.full((240, 640, 3), 255, dtype=np.uint8)

    return [
        {"name": "clear_printed", "gt": gt_1, "img": clear_img, "prep": {}},
        {
            "name": "blurry_image",
            "gt": gt_2,
            "img": blur_img,
            "prep": {"sharpen": True, "sharpenAmount": 1.2, "contrastEnhance": True},
        },
        {"name": "rotated_7deg", "gt": gt_3, "img": rot_img, "prep": {"deskew": True}},
        {
            "name": "low_contrast",
            "gt": gt_4,
            "img": low_c_img,
            "prep": {"grayscale": True, "contrastEnhance": True, "sharpen": True},
        },
        {"name": "multi_column", "gt": gt_5, "img": multi_img, "prep": {}},
        {"name": "empty_image", "gt": "", "img": empty_img, "prep": {}},
    ]


def main():
    dataset = build_dataset()
    results = []

    tracemalloc.start()
    for sample in dataset:
        t0 = time.perf_counter()
        proc = apply_preprocessing(sample["img"], sample["prep"])
        text, conf, blocks, words, ocr_ms = run_paddle_ocr(proc, "eng")
        total_ms = round((time.perf_counter() - t0) * 1000, 1)

        if sample["gt"] == "":
            cer = 0.0 if text.strip() == "" else 1.0
            wer = 0.0 if text.strip() == "" else 1.0
        else:
            cer, wer = compute_cer_wer(sample["gt"], text)

        results.append(
            {
                "sample": sample["name"],
                "ground_truth": sample["gt"],
                "predicted": text.replace("\n", " "),
                "cer": cer,
                "wer": wer,
                "char_accuracy_pct": round((1.0 - min(1.0, cer)) * 100, 2),
                "engine_confidence_pct": conf,
                "latency_ms": total_ms,
            }
        )

    current_mem, peak_mem = tracemalloc.get_traced_memory()
    tracemalloc.stop()

    report = {
        "engine": "PaddleOCR 3.7.0 (CPU)",
        "peak_memory_mb": round(peak_mem / (1024 * 1024), 2),
        "samples": results,
    }
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
