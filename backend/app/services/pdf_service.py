import fitz  # PyMuPDF
import numpy as np
import re
from dataclasses import dataclass
from app.config import settings
from app.security.validator import sanitize_text


@dataclass
class PdfPageData:
    page_number: int
    width: int
    height: int
    embedded_text: str
    is_scanned: bool
    image_bgr: np.ndarray


def inspect_and_render_pdf(
    pdf_bytes: bytes,
    selected_pages: list[int] | None = None,
    dpi: int = 180,
) -> list[PdfPageData]:
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    try:
        total_pages = min(len(doc), settings.max_pdf_pages)
        target = (
            [p for p in selected_pages if 1 <= p <= total_pages]
            if selected_pages
            else list(range(1, total_pages + 1))
        )
        results: list[PdfPageData] = []
        zoom = dpi / 72.0
        matrix = fitz.Matrix(zoom, zoom)

        for page_num in target:
            page = doc[page_num - 1]
            embedded = sanitize_text(page.get_text("text").strip())
            alnum_count = len(re.findall(r"[a-zA-Z0-9\u0900-\u097F]", embedded))
            is_scanned = alnum_count < 25

            pix = page.get_pixmap(matrix=matrix, alpha=False)
            img = np.frombuffer(pix.samples, dtype=np.uint8).reshape(pix.height, pix.width, 3)
            # PyMuPDF outputs RGB; convert to BGR for OpenCV
            img_bgr = img[:, :, ::-1].copy()

            results.append(
                PdfPageData(
                    page_number=page_num,
                    width=pix.width,
                    height=pix.height,
                    embedded_text=embedded,
                    is_scanned=is_scanned,
                    image_bgr=img_bgr,
                )
            )
        return results
    finally:
        doc.close()
