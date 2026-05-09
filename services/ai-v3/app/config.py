from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Supabase
    supabase_url: str
    supabase_service_role_key: str
    supabase_jwt_secret: str

    # Service auth
    ai_service_api_key: str

    # LiteLLM Proxy
    litellm_url: str = "http://localhost:4000"
    litellm_api_key: str = ""

    # Model aliases (must match model_name values in services/infra/config.yaml)
    model_gemini_flash: str = "gemini-flash"
    model_gemini_flash_lite: str = "gemini-flash-lite"
    model_embedding: str = "gemini-embedding"
    model_glm_ocr: str = "glm-ocr-local"

    # Embeddings
    embedding_dimensions: int = 768

    # OCR engine: "dual" (PP-OCRv5 + GLM-OCR), "glm_only", or "paddle_only"
    ocr_engine: str = "dual"

    # OCR backend: where PaddleOCR runs.
    # "local"  — in-process on the host (dev default; also works in prod CPU container)
    # "modal"  — remote T4 GPU via Modal (prod default; needs MODAL_TOKEN_ID / MODAL_TOKEN_SECRET)
    ocr_backend: str = "local"

    # PaddleOCR v5
    paddleocr_lang: str = "en"
    paddleocr_use_gpu: bool = False
    paddleocr_det_model: str = "PP-OCRv5_server_det"

    # LangExtract (Stage A)
    langextract_passes: int = 2
    langextract_max_workers: int = 4

    # Prefill
    prefill_max_chars: int = 3000
    prefill_timeout_seconds: float = 25.0

    # Canonical mapping thresholds
    canonical_high_threshold: float = 0.85
    canonical_medium_threshold: float = 0.65

    # Document limits
    max_pages_per_document: int = 50
    max_file_size_mb: int = 50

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

    # Prefect
    prefect_api_url: str = "http://localhost:4200/api"

    # LiveKit Agent
    livekit_url: str = ""
    livekit_api_key: str = ""
    livekit_api_secret: str = ""
    voice_agent_name: str = "health-assistant"

    # Voice mode: "realtime" (Gemini speech-to-speech) or "pipeline" (Qwen3-ASR → LiteLLM → GeminiTTS)
    # Realtime: lower latency, smarter, costs ~$0.35/min (direct to Google, bypasses LiteLLM)
    # Pipeline: cheaper ~$0.04/min, self-hosted STT, but slower and less natural
    voice_mode: str = "realtime"
    # Realtime mode settings
    voice_realtime_model: str = "gemini-2.5-flash-native-audio-preview-12-2025"
    voice_realtime_voice: str = "Kore"  # Gemini Live voices: Puck, Charon, Kore, Fenrir, Aoede
    google_api_key: str = ""  # Required for realtime mode (same as GEMINI_API_KEY)
    # Pipeline mode settings
    qwen_asr_url: str = "http://localhost:8001"
    qwen_asr_model: str = "Qwen/Qwen3-ASR-0.6B"
    voice_tts_model: str = "gemini-2.5-flash-preview-tts"
    voice_tts_voice: str = "Kore"  # GeminiTTS voices: Kore, Puck, Charon, Fenrir, Aoede, Leda, Orus, Zephyr

    # Direct PostgreSQL connection (optional — derived from supabase_url if unset)
    database_url: str = ""

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]

    # Local Supabase DB credentials (used only when DATABASE_URL is not set)
    local_db_user: str = "postgres"
    local_db_password: str = "postgres"
    local_db_port: int = 54322
    local_db_name: str = "postgres"

    @property
    def pg_dsn(self) -> str:
        """PostgreSQL DSN — uses DATABASE_URL if set, otherwise derives from supabase_url."""
        if self.database_url:
            return self.database_url
        url = self.supabase_url
        if "127.0.0.1" in url or "localhost" in url:
            return f"postgresql://{self.local_db_user}:{self.local_db_password}@127.0.0.1:{self.local_db_port}/{self.local_db_name}"
        if "host.docker.internal" in url:
            return f"postgresql://{self.local_db_user}:{self.local_db_password}@host.docker.internal:{self.local_db_port}/{self.local_db_name}"
        host = url.replace("https://", "").replace("http://", "").split(":")[0]
        db_host = host.replace(".supabase.co", "").replace(".", "")
        return f"postgresql://postgres.{db_host}:postgres@db.{db_host}.supabase.co:5432/postgres"

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8", "extra": "ignore"}


settings = Settings()  # type: ignore[call-arg]
