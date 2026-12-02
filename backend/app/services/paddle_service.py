import time
import numpy as np
from typing import Any
from app.models.schemas import BoundingBox, OcrBlock, OcrLine, OcrWord
from app.security.validator import sanitize_text

LANG_MAP = {
    "eng": "en",
    "en": "en",
    "hin": "hi",
    "hi": "hi",
    "eng+hin": "hi",
    "spa": "es",
    "fra": "fr",
    "deu": "german",
    "ita": "it",
    "por": "pt",
    "ara": "ar",
    "jpn": "japan",
    "chi_sim": "ch",
}

_OCR_CACHE: dict[tuple[str, bool], Any] = {}


def is_paddle_available() -> bool:
    try:
        import paddleocr  # noqa: F401
        return True
    except Exception:
        return False


def get_paddle_engine(language: str, handwriting: bool = False):
    from paddleocr import PaddleOCR

    paddle_lang = LANG_MAP.get(language, "en")
    cache_key = (paddle_lang, handwriting)
    if cache_key not in _OCR_CACHE:
        kwargs: dict[str, Any] = {
            "lang": paddle_lang,
            "use_doc_orientation_classify": True,
            "use_doc_unwarping": False,
            "use_textline_orientation": True,
        }
        if handwriting:
            kwargs["text_det_box_thresh"] = 0.35
            kwargs["text_det_thresh"] = 0.2
            kwargs["text_rec_score_thresh"] = 0.1
        _OCR_CACHE[cache_key] = PaddleOCR(**kwargs)
    return _OCR_CACHE[cache_key]


def run_paddle_ocr(
    img_bgr: np.ndarray,
    language: str,
    handwriting: bool = False,
) -> tuple[str, float, list[OcrBlock], list[OcrWord], int]:
    start = time.perf_counter()
    engine = get_paddle_engine(language, handwriting=handwriting)
    results = engine.predict(img_bgr)

    blocks: list[OcrBlock] = []
    all_words: list[OcrWord] = []
    text_lines: list[str] = []
    confidences: list[float] = []

    line_idx = 0
    for res in results:
        data = res.json["res"] if hasattr(res, "json") and isinstance(res.json, dict) and "res" in res.json else res
        if not isinstance(data, dict):
            continue
        rec_texts = data.get("rec_texts") or []
        rec_scores = data.get("rec_scores") or []
        dt_polys = data.get("dt_polys") or data.get("rec_polys") or []

        for idx, raw_text in enumerate(rec_texts):
            clean = sanitize_text(str(raw_text).strip())
            if not clean:
                continue
            score = float(rec_scores[idx]) * 100.0 if idx < len(rec_scores) else 0.0
            score = round(min(100.0, max(0.0, score)), 1)
            confidences.append(score)

            poly = dt_polys[idx] if idx < len(dt_polys) else [[0, 0], [10, 0], [10, 10], [0, 10]]
            xs = [float(pt[0]) for pt in poly]
            ys = [float(pt[1]) for pt in poly]
            bbox = BoundingBox(x0=min(xs), y0=min(ys), x1=max(xs), y1=max(ys))

            line_id = f"p-line-{line_idx}"
            block_id = f"p-blk-{line_idx}"

            tokens = clean.split()
            line_words: list[OcrWord] = []
            box_w = max(1.0, bbox.x1 - bbox.x0)
            total_chars = max(1, sum(len(t) for t in tokens))
            cur_x = bbox.x0
            for w_idx, tok in enumerate(tokens):
                w_span = box_w * (len(tok) / total_chars)
                w_obj = OcrWord(
                    id=f"{line_id}-w{w_idx}",
                    text=tok,
                    confidence=score,
                    bbox=BoundingBox(x0=cur_x, y0=bbox.y0, x1=cur_x + w_span, y1=bbox.y1),
                    lineId=line_id,
                )
                cur_x += w_span
                line_words.append(w_obj)
                all_words.append(w_obj)

            line_obj = OcrLine(
                id=line_id,
                text=clean,
                confidence=score,
                bbox=bbox,
                words=line_words,
            )
            blocks.append(
                OcrBlock(
                    id=block_id,
                    category="paragraph",
                    readingOrder=line_idx,
                    columnIndex=0,
                    text=clean,
                    confidence=score,
                    bbox=bbox,
                    lines=[line_obj],
                )
            )
            text_lines.append(clean)
            line_idx += 1

    mean_conf = round(sum(confidences) / len(confidences), 1) if confidences else 0.0
    elapsed_ms = int((time.perf_counter() - start) * 1000)
    return "\n".join(text_lines), mean_conf, blocks, all_words, elapsed_ms
