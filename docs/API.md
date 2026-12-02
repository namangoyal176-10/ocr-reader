# Backend REST API Reference

Base URL: `http://localhost:8000` (configurable via `Settings → Backend API URL`).

## `GET /api/v1/health`
Returns backend status, PaddleOCR availability, version, and supported language codes.

## `POST /api/v1/preprocess`
Applies OpenCV preprocessing to an uploaded image and returns a PNG data URL.
- **Form fields:**
  - `file`: Image file (`JPG`, `PNG`, `WEBP`, `TIFF`, `BMP`)
  - `preprocessing_json`: JSON string matching `PreprocessingConfig`

## `POST /api/v1/ocr/process`
Submits an image or PDF for asynchronous OCR processing.
- **Form fields:**
  - `file`: Image or PDF file
  - `language`: Language code (`eng`, `hin`, `eng+hin`, `spa`, `fra`, `deu`, `ara`, `jpn`, `chi_sim`)
  - `mode`: `advanced` or `handwriting`
  - `preprocessing_json`: JSON string of `PreprocessingConfig`
  - `selected_pages`: Optional comma-separated 1-based page numbers (e.g. `1,2,5`)
- **Response:** `{"job_id": "<uuid>"}`

## `GET /api/v1/ocr/jobs/{job_id}`
Polls job progress (`queued`, `processing`, `completed`, `error`, `cancelled`) and returns the full `OcrDocument` payload upon completion.

## `DELETE /api/v1/ocr/jobs/{job_id}`
Cancels an in-progress OCR job.
