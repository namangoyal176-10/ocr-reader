import asyncio
import json
from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, UploadFile
from app.models.schemas import JobStatusResponse, JobSubmitResponse
from app.security.validator import validate_upload
from app.services.job_manager import job_manager

router = APIRouter(prefix="/api/v1/ocr", tags=["ocr"])


@router.post("/process", response_model=JobSubmitResponse)
async def submit_ocr_job(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    language: str = Form("eng"),
    mode: str = Form("advanced"),
    preprocessing_json: str = Form("{}"),
    selected_pages: str = Form(""),
) -> JobSubmitResponse:
    raw_bytes = await file.read()
    filename = file.filename or "upload"
    fmt = validate_upload(raw_bytes, filename, file.content_type)

    try:
        preprocessing_cfg = json.loads(preprocessing_json) if preprocessing_json else {}
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="Invalid preprocessing_json payload")

    pages_list: list[int] | None = None
    if selected_pages.strip():
        try:
            pages_list = [int(x.strip()) for x in selected_pages.split(",") if x.strip()]
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid selected_pages format")

    job = job_manager.create_job()
    background_tasks.add_task(
        job_manager.run_ocr_job,
        job=job,
        file_bytes=raw_bytes,
        filename=filename,
        mime_type=file.content_type or f"application/{fmt}",
        fmt=fmt,
        language=language,
        mode=mode,
        preprocessing_cfg=preprocessing_cfg,
        selected_pages=pages_list,
    )
    return JobSubmitResponse(job_id=job.job_id)


@router.get("/jobs/{job_id}", response_model=JobStatusResponse)
async def get_ocr_job_status(job_id: str) -> JobStatusResponse:
    status = job_manager.get_status(job_id)
    if not status:
        raise HTTPException(status_code=404, detail="Job not found")
    return status


@router.delete("/jobs/{job_id}")
async def cancel_ocr_job(job_id: str) -> dict[str, bool]:
    ok = job_manager.cancel_job(job_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Job not found")
    return {"cancelled": True}
