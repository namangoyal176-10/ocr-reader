from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Lumina OCR Backend"
    app_version: str = "1.0.0"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    max_file_size_mb: int = 50
    max_pdf_pages: int = 100
    max_image_pixels: int = 40_000_000
    temp_dir: str = "/tmp/lumina_ocr_tmp"

    model_config = SettingsConfigDict(env_file=".env", env_prefix="LUMINA_", extra="ignore")


settings = Settings()
