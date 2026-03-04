from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Supabase
    supabase_url: str
    supabase_service_role_key: str
    supabase_jwt_secret: str

    # Service auth
    ai_service_api_key: str

    # Ollama (local bare metal — no Docker)
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "glm-ocr"
    ollama_enabled: bool = False

    # GLM / Zhipu (cloud fallback for OCR)
    glm_api_key: str = ""
    glm_base_url: str = "https://api.z.ai/api/coding/paas/v4"
    glm_ocr_model: str = "glm-ocr"

    # Gemini (embeddings + OCR fallback + extraction)
    gemini_api_key: str = ""
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai/"
    gemini_model: str = "gemini-2.0-flash"

    # Embeddings
    embedding_model: str = "gemini-embedding-001"
    embedding_dimensions: int = 768

    # OCR engine: "dual" (PP-OCRv5 + GLM-OCR), "glm_only", or "paddle_only"
    ocr_engine: str = "dual"

    # PaddleOCR v5
    paddleocr_lang: str = "en"
    paddleocr_use_gpu: bool = False
    paddleocr_det_model: str = "PP-OCRv5_server_det"

    # LangExtract (Stage A)
    langextract_model: str = "gemini-2.0-flash"
    langextract_passes: int = 2
    langextract_max_workers: int = 4

    # Instructor (Stage B)
    instructor_model: str = "gemini-2.0-flash"

    # Prefill
    prefill_model: str = "gemini-2.0-flash-lite"
    prefill_max_chars: int = 3000
    prefill_timeout_seconds: float = 3.0

    # Canonical mapping thresholds
    canonical_high_threshold: float = 0.85
    canonical_medium_threshold: float = 0.65

    # CORS
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Logging
    log_level: str = "INFO"

    # Worker
    worker_poll_interval_seconds: int = 30
    worker_max_concurrent_jobs: int = 2

    # Credits
    ai_credits_per_extraction: int = 3
    ai_credits_per_chat: int = 1

    # Direct PostgreSQL connection (optional — derived from supabase_url if unset)
    database_url: str = ""

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    @property
    def pg_dsn(self) -> str:
        """PostgreSQL DSN — uses DATABASE_URL if set, otherwise derives from supabase_url."""
        if self.database_url:
            return self.database_url
        url = self.supabase_url
        if "127.0.0.1" in url or "localhost" in url:
            return "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
        if "host.docker.internal" in url:
            return "postgresql://postgres:postgres@host.docker.internal:54322/postgres"
        host = url.replace("https://", "").replace("http://", "").split(":")[0]
        db_host = host.replace(".supabase.co", "").replace(".", "")
        return f"postgresql://postgres.{db_host}:postgres@db.{db_host}.supabase.co:5432/postgres"

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}


settings = Settings()  # type: ignore[call-arg]
