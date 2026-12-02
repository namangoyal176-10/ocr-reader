from fastapi import APIRouter
from app.config import settings
from app.models.schemas import HealthResponse
from app.services.paddle_service import LANG_MAP, is_paddle_available

router = APIRouter(prefix="/api/v1", tags=["health"])


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok",
        paddleAvailable=is_paddle_available(),
        version=settings.app_version,
        supportedLanguages=sorted(set(LANG_MAP.keys())),
    )
