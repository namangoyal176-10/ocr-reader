import fitz
import io
from PIL import Image, ImageDraw
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    data = res.json()
    assert data["status"] == "ok"
    assert "supportedLanguages" in data


def test_preprocess_endpoint_rejects_corrupt():
    res = client.post(
        "/api/v1/preprocess",
        files={"file": ("bad.png", b"\x89PNG\r\n\x1a\nbad", "image/png")},
        data={"preprocessing_json": "{}"},
    )
    assert res.status_code == 400


def test_preprocess_endpoint_valid_image():
    img = Image.new("RGB", (200, 80), color=(255, 255, 255))
    draw = ImageDraw.Draw(img)
    draw.text((15, 25), "Lumina OCR", fill=(0, 0, 0))
    buf = io.BytesIO()
    img.save(buf, format="PNG")

    res = client.post(
        "/api/v1/preprocess",
        files={"file": ("test.png", buf.getvalue(), "image/png")},
        data={"preprocessing_json": '{"grayscale": true, "contrastEnhance": true}'},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["width"] == 200
    assert body["imageDataUrl"].startswith("data:image/png;base64,")


def test_digital_pdf_ocr_job():
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((50, 70), "Invoice #INV-9901\nTotal: $420.50\nDate: 2026-12-02")
    pdf_bytes = doc.tobytes()
    doc.close()

    with TestClient(app) as c:
        submit = c.post(
            "/api/v1/ocr/process",
            files={"file": ("invoice.pdf", pdf_bytes, "application/pdf")},
            data={"language": "eng", "mode": "advanced"},
        )
        assert submit.status_code == 200
        job_id = submit.json()["job_id"]

        import time

        for _ in range(30):
            status = c.get(f"/api/v1/ocr/jobs/{job_id}").json()
            if status["status"] == "completed":
                assert "INV-9901" in status["result"]["pages"][0]["text"]
                assert status["result"]["documentType"] == "invoice"
                return
            if status["status"] == "error":
                raise AssertionError(f"Job failed: {status['error']}")
            time.sleep(0.1)
    raise AssertionError("Digital PDF job did not complete in time")
