import fitz
import numpy as np
from PIL import Image
import io
from app.services.pdf_service import inspect_and_render_pdf


def test_digital_vs_scanned_pdf_detection():
    doc = fitz.open()
    # Page 1: Digital PDF with embedded text
    p1 = doc.new_page()
    p1.insert_text((72, 72), "Digital invoice #1042 total amount is $250.00 due immediately.")

    # Page 2: Scanned PDF page (raster image only, zero embedded text)
    p2 = doc.new_page()
    img = Image.fromarray(np.full((200, 300, 3), 255, dtype=np.uint8))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    p2.insert_image(fitz.Rect(20, 20, 280, 180), stream=buf.getvalue())

    pdf_bytes = doc.tobytes()
    doc.close()

    pages = inspect_and_render_pdf(pdf_bytes)
    assert len(pages) == 2
    assert pages[0].is_scanned is False
    assert "Digital invoice #1042" in pages[0].embedded_text
    assert pages[1].is_scanned is True
