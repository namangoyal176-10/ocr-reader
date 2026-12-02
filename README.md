# Lumina OCR — Intelligent Document Workspace

Lumina OCR is a privacy-first, production-grade OCR web application that converts images, screenshots, scanned documents, and multi-page PDFs into editable, searchable, and exportable text.

## Key Capabilities

- **Dual OCR Architecture**
  - **Quick Scan (Local Browser):** 100% client-side OCR via `Tesseract.js` v7 Web Workers and `PDF.js` — zero server uploads, offline-capable once language assets are cached.
  - **Advanced Scan (Python Backend):** Server-side `PaddleOCR` 3.7 with text orientation detection, multi-column layout reconstruction, table extraction, and experimental handwriting support.
- **Computer Vision Preprocessing:** Grayscale, denoising, contrast enhancement, adaptive thresholding, sharpening, auto-rotation, deskewing, background removal, 2× upscaling, Sobel edge detection preview, manual rotation, and an interactive before-and-after comparison slider.
- **PDF Intelligence:** Automatic detection of digital vs. scanned PDF pages, embedded text extraction, selected-page OCR, thumbnail navigation, and cancellation.
- **Interactive Split-Screen Workspace:** Zoom/pan/rotate viewer with interactive bounding boxes, confidence highlighting, OCR confidence heatmap, undo/redo editor, find & replace, and low-confidence token inspector.
- **7-Format Export:** TXT, Markdown, DOCX, Searchable PDF (invisible selectable text layer), JSON, CSV (for detected tables), and HTML (single page or full document).
- **Local History & Batch Processing:** IndexedDB persistence via `Dexie.js` with full-text search, batch queue, and side-by-side engine comparison.

## Quick Start

See [docs/SETUP.md](docs/SETUP.md) for macOS, Windows, and Linux instructions.

```bash
# 1. Start Backend (optional for Quick Scan, required for Advanced Scan)
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# 2. Start Frontend
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Documentation

- [Architecture & Data Flow](docs/ARCHITECTURE.md)
- [REST API Reference](docs/API.md)
- [Local Setup (macOS / Windows / Linux)](docs/SETUP.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [OCR Evaluation Report](docs/EVALUATION_REPORT.md)
# ocr-reader
