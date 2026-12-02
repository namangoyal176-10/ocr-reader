import asyncio
import os
import tempfile
import time
import uuid
from typing import Any
from app.models.schemas import JobStatusResponse, OcrDocument, PageResult
from app.services.layout_service import (
    detect_document_type,
    extract_invoice_fields,
    extract_tables_from_blocks,
    reconstruct_reading_order,
)
from app.services.paddle_service import run_paddle_ocr
from app.services.pdf_service import inspect_and_render_pdf
from app.services.preprocessing import (
    apply_preprocessing,
    decode_image_bytes,
    encode_png_data_url,
)


class OcrJob:
    def __init__(self, job_id: str):
        self.job_id = job_id
        self.status: str = "queued"
        self.progress: int = 0
        self.message: str = "Queued"
        self.result: OcrDocument | None = None
        self.error: str | None = None
        self.cancelled: bool = False


class JobManager:
    def __init__(self):
        self.jobs: dict[str, OcrJob] = {}

    def create_job(self) -> OcrJob:
        job_id = str(uuid.uuid4())
        job = OcrJob(job_id)
        self.jobs[job_id] = job
        return job

    def get_status(self, job_id: str) -> JobStatusResponse | None:
        job = self.jobs.get(job_id)
        if not job:
            return None
        return JobStatusResponse(
            job_id=job.job_id,
            status=job.status,  # type: ignore[arg-type]
            progress=job.progress,
            message=job.message,
            result=job.result,
            error=job.error,
        )

    def cancel_job(self, job_id: str) -> bool:
        job = self.jobs.get(job_id)
        if not job:
            return False
        job.cancelled = True
        job.status = "cancelled"
        job.message = "Cancelled by user"
        return True

    async def run_ocr_job(
        self,
        job: OcrJob,
        file_bytes: bytes,
        filename: str,
        mime_type: str,
        fmt: str,
        language: str,
        mode: str,
        preprocessing_cfg: dict[str, Any],
        selected_pages: list[int] | None,
    ) -> None:
        # Write to an isolated temporary file if needed and always delete after processing
        tmp_path: str | None = None
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=f".{fmt}") as tmp:
                tmp.write(file_bytes)
                tmp_path = tmp.name

            job.status = "processing"
            job.progress = 10
            job.message = "Decoding document..."

            result = await asyncio.to_thread(
                self._process_sync,
                job,
                file_bytes,
                filename,
                mime_type,
                fmt == "pdf",
                language,
                mode,
                preprocessing_cfg,
                selected_pages,
            )

            if job.cancelled:
                job.status = "cancelled"
                return

            job.result = result
            job.status = "completed"
            job.progress = 100
            job.message = "Completed"
        except Exception as exc:
            if not job.cancelled:
                job.status = "error"
                job.error = str(exc)
                job.message = "Processing failed"
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

    def _process_sync(
        self,
        job: OcrJob,
        file_bytes: bytes,
        filename: str,
        mime_type: str,
        is_pdf: bool,
        language: str,
        mode: str,
        preprocessing_cfg: dict[str, Any],
        selected_pages: list[int] | None,
    ) -> OcrDocument:
        started = time.perf_counter()
        pages: list[PageResult] = []
        handwriting = mode == "handwriting"

        if is_pdf:
            pdf_pages = inspect_and_render_pdf(file_bytes, selected_pages=selected_pages)
            total = max(1, len(pdf_pages))
            for idx, p in enumerate(pdf_pages):
                if job.cancelled:
                    break
                job.progress = 15 + int((idx / total) * 80)
                job.message = f"Processing PDF page {p.page_number} of {total}..."
                orig_url = encode_png_data_url(p.image_bgr)

                if not p.is_scanned:
                    pages.append(
                        PageResult(
                            pageNumber=p.page_number,
                            width=p.width,
                            height=p.height,
                            imageDataUrl=orig_url,
                            sourceType="pdf_text",
                            text=p.embedded_text,
                            editedText=p.embedded_text,
                            confidence=100.0,
                        )
                    )
                    continue

                proc_bgr = apply_preprocessing(p.image_bgr, preprocessing_cfg)
                proc_url = encode_png_data_url(proc_bgr)
                text, conf, blocks, words, ms = run_paddle_ocr(
                    proc_bgr, language, handwriting=handwriting
                )
                ordered_blocks = reconstruct_reading_order(blocks, proc_bgr.shape[1])
                tables = extract_tables_from_blocks(ordered_blocks, p.page_number)
                reordered_text = "\n".join(b.text for b in ordered_blocks) or text

                pages.append(
                    PageResult(
                        pageNumber=p.page_number,
                        width=proc_bgr.shape[1],
                        height=proc_bgr.shape[0],
                        imageDataUrl=orig_url,
                        preprocessedDataUrl=proc_url,
                        sourceType="pdf_scanned",
                        text=reordered_text,
                        editedText=reordered_text,
                        confidence=conf,
                        lowConfidenceWordCount=sum(1 for w in words if w.confidence < 70),
                        blocks=ordered_blocks,
                        words=words,
                        tables=tables,
                        processingMs=ms,
                    )
                )
        else:
            img_bgr = decode_image_bytes(file_bytes)
            orig_url = encode_png_data_url(img_bgr)
            job.progress = 30
            job.message = "Applying OpenCV preprocessing..."
            proc_bgr = apply_preprocessing(img_bgr, preprocessing_cfg)
            proc_url = encode_png_data_url(proc_bgr)

            job.progress = 55
            job.message = "Running PaddleOCR recognition..."
            text, conf, blocks, words, ms = run_paddle_ocr(
                proc_bgr, language, handwriting=handwriting
            )
            ordered_blocks = reconstruct_reading_order(blocks, proc_bgr.shape[1])
            tables = extract_tables_from_blocks(ordered_blocks, 1)
            reordered_text = "\n".join(b.text for b in ordered_blocks) or text

            pages.append(
                PageResult(
                    pageNumber=1,
                    width=proc_bgr.shape[1],
                    height=proc_bgr.shape[0],
                    imageDataUrl=orig_url,
                    preprocessedDataUrl=proc_url,
                    sourceType="image",
                    text=reordered_text,
                    editedText=reordered_text,
                    confidence=conf,
                    lowConfidenceWordCount=sum(1 for w in words if w.confidence < 70),
                    blocks=ordered_blocks,
                    words=words,
                    tables=tables,
                    processingMs=ms,
                )
            )

        full_text = "\n\n".join(p.text for p in pages)
        words_count = len(full_text.split()) if full_text.strip() else 0
        mean_conf = (
            round(sum(p.confidence for p in pages) / len(pages), 1) if pages else 0.0
        )
        all_tables = [t for p in pages for t in p.tables]
        now_ms = int(time.time() * 1000)

        return OcrDocument(
            id=str(uuid.uuid4()),
            name=filename,
            mimeType=mime_type,
            fileSize=len(file_bytes),
            isPdf=is_pdf,
            pageCount=len(pages),
            language=language,
            mode=mode,  # type: ignore[arg-type]
            documentType=detect_document_type(full_text, all_tables),
            status="completed",
            createdAt=now_ms,
            updatedAt=now_ms,
            meanConfidence=mean_conf,
            totalWords=words_count,
            totalCharacters=len(full_text),
            processingMs=int((time.perf_counter() - started) * 1000),
            pages=pages,
            extractedFields=extract_invoice_fields(full_text),
            thumbnailDataUrl=pages[0].imageDataUrl if pages else None,
        )


job_manager = JobManager()
