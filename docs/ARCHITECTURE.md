# Architecture & Data Flow

## System Overview

Lumina OCR uses a **hybrid privacy-first architecture**:
1. **Browser-Local Pipeline (Default — Quick Scan):** Runs entirely in the browser using Web Workers (`Tesseract.js` v7), `PDF.js`, HTML5 Canvas/ImageData Computer Vision, and `IndexedDB` (`Dexie.js`). Zero network requests are made with document data.
2. **Server-Side Pipeline (Opt-In — Advanced Scan / Experimental Handwriting):** Requires explicit user consent (`serverConsentGranted` in `settingsSlice`). Uploads the file to `FastAPI` over HTTP, validates magic bytes & dimensions, processes asynchronously in a background task using `PyMuPDF`, `OpenCV`, and `PaddleOCR` 3.7, and immediately deletes temporary files upon completion.

## Modular OCR Pipeline

```
File Input
  → File Validation (magic bytes, MIME type, file size, image decode)
  → Document Type Detection (Image vs PDF)
  → PDF Intelligence (PyMuPDF / PDF.js embedded text vs scanned page detection)
  → Image Quality Assessment (Laplacian blur, luminance contrast, skew angle)
  → Image Preprocessing (Grayscale, Denoise, CLAHE/Stretch, Adaptive Threshold, Sharpen, Deskew, Upscale, Crop)
  → Text Detection & OCR Recognition (Tesseract.js Worker or PaddleOCR)
  → Layout Reconstruction (Multi-column reading order, block classification, table & invoice field extraction)
  → Confidence Analysis (Word-level engine confidence, low-confidence flagging, non-destructive suggestions)
  → Interactive Workspace (Split-screen viewer + undo/redo editor + Dexie.js persistence)
  → Export (TXT, MD, DOCX, Searchable PDF, JSON, CSV, HTML)
```

## State & Persistence

- **Redux Toolkit** manages active workspace state, undo/redo stacks per page, zoom/pan/rotation, overlay mode, batch queue, and user settings.
- **Dexie.js (IndexedDB)** persists processed `OcrDocument` records and a lowercase full-text search index locally in the browser.
