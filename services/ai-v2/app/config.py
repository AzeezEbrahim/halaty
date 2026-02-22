from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Supabase
    supabase_url: str
    supabase_service_role_key: str
    supabase_jwt_secret: str

    # Service auth
    ai_service_api_key: str

    # GLM-OCR (self-hosted vLLM)
    glm_ocr_base_url: str = "http://glm-ocr:8000/v1"

    # LLM providers
    glm_api_key: str = ""
    glm_base_url: str = "https://open.bigmodel.cn/api/paas/v4"
    glm_model: str = "glm-4.7"

    openai_api_key: str = ""
    openai_model: str = "gpt-4o"

    kimi_api_key: str = ""
    kimi_base_url: str = "https://api.moonshot.cn/v1"
    kimi_model: str = "moonshot-v1-128k"

    # Gemini (for embeddings + OCR fallback)
    gemini_api_key: str = ""

    # Embeddings (Gemini gemini-embedding-001, 768 dimensions)
    embedding_provider: str = "gemini"
    embedding_model: str = "gemini-embedding-001"
    embedding_dimensions: int = 768

    # Pipeline config
    prefill_max_chars: int = 3000  # Max chars sent to LLM for prefill
    prefill_llm_provider: str | None = None  # Default: auto-select smallest
    extraction_llm_provider: str | None = None  # Default: auto-select
    fuzzy_match_max_distance: int = 2  # Levenshtein distance for fuzzy matching
    fuzzy_match_min_length: int = 5  # Min term length for fuzzy matching

    # CORS
    allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    # Logging
    log_level: str = "INFO"

    # Worker
    worker_poll_interval_seconds: int = 30

    # Credits (extraction = OCR + LLM + normalization + embeddings)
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
