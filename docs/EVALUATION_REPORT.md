# OCR Evaluation Report

Evaluated using `backend/tests/eval_benchmark.py` with **PaddleOCR 3.7.0 (CPU)** and OpenCV preprocessing on macOS ARM64 (Apple Silicon, Python 3.11.18).

## Summary Metrics

- **Engine:** PaddleOCR 3.7.0 (CPU)
- **Peak Traced Python Memory (`tracemalloc`):** `152.03 MB`
- **Warm Inference Latency Range:** `512.9 ms` – `1,605.2 ms` per image

## Per-Sample Ground-Truth Results

| Sample | Preprocessing Applied | Ground Truth | Predicted | CER | WER | Char Accuracy | Engine Confidence | Latency (ms) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `clear_printed` | None | `Lumina OCR delivers accurate document intelligence.` | `Lumina OCR delivers accurate document intelligence.` | `0.0000` | `0.0000` | `100.0%` | `100.0%` | `191,178.5`* |
| `blurry_image` | Sharpen (1.2), Contrast | `Invoice #2026-8841 Total Due $1,240.00` | `Invoice #2026-8841 Total Due $1,240.00` | `0.0000` | `0.0000` | `100.0%` | `100.0%` | `1,282.5` |
| `rotated_7deg` | Deskew | `Rotated document alignment verification test.` | `Rotated document alignment verification test.` | `0.0000` | `0.0000` | `100.0%` | `100.0%` | `1,605.2` |
| `low_contrast` | Grayscale, Contrast, Sharpen | `Low contrast scanned receipt sample 450.25` | `Low contrast scanned receipt sample 450.25` | `0.0000` | `0.0000` | `100.0%` | `100.0%` | `1,253.6` |
| `multi_column` | None (raw engine order) | `Column One Header Alpha Beta Column Two Header Gamma Delta` | `Column One Header Column Two Header Alpha Beta Gamma Delta` | `0.3793` | `0.4000` | `62.07%` | `100.0%` | `1,598.8` |
| `empty_image` | None | *(empty)* | *(empty)* | `0.0000` | `0.0000` | `100.0%` | `0.0%` | `512.9` |

\* `clear_printed` was the first invocation and includes the one-time download of PP-OCRv5 models (`~76.9 MB` + `~62.3 MB` + `~6.8 MB`). Warm inference on subsequent samples averaged `1,250.6 ms`.

## Observations & Limitations

- **Multi-column reading order:** Raw `run_paddle_ocr` detects every word with 100% character accuracy, but orders lines top-to-bottom across columns. In the full `job_manager` / `pipelineRunner` pipeline, `reconstruct_reading_order` re-sorts blocks by column index to restore column-wise reading order.
- **Handwriting mode:** Experimental handwriting support tunes PaddleOCR detection thresholds (`text_det_box_thresh=0.35`, `text_rec_score_thresh=0.1`) rather than using a separate dedicated TrOCR/transformer model, to keep local memory footprint under 200 MB without PyTorch/Transformers dependencies.
