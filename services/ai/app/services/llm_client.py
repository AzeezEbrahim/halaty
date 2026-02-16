import structlog
from openai import AsyncOpenAI

from app.config import settings

logger = structlog.get_logger()


class MultiLLMClient:
    """Unified client wrapping multiple OpenAI-compatible LLM providers."""

    def __init__(self):
        self._clients: dict[str, AsyncOpenAI] = {}
        self._models: dict[str, str] = {}
        self._init_providers()

    def _init_providers(self):
        if settings.glm_api_key:
            self._clients["glm"] = AsyncOpenAI(
                api_key=settings.glm_api_key,
                base_url=settings.glm_base_url,
            )
            self._models["glm"] = settings.glm_model

        if settings.openai_api_key:
            self._clients["openai"] = AsyncOpenAI(
                api_key=settings.openai_api_key,
            )
            self._models["openai"] = settings.openai_model

        if settings.kimi_api_key:
            self._clients["kimi"] = AsyncOpenAI(
                api_key=settings.kimi_api_key,
                base_url=settings.kimi_base_url,
            )
            self._models["kimi"] = settings.kimi_model

    def get_available_providers(self) -> list[str]:
        return list(self._clients.keys())

    def _resolve_provider(self, provider: str | None) -> str:
        if provider and provider in self._clients:
            return provider
        # Default priority: glm > openai > kimi
        for p in ["glm", "openai", "kimi"]:
            if p in self._clients:
                return p
        raise RuntimeError("No LLM provider configured")

    async def chat_completion(
        self,
        messages: list[dict],
        provider: str | None = None,
        max_tokens: int = 4000,
        temperature: float = 0.1,
        response_format: dict | None = None,
    ) -> str:
        """Send chat completion request to the specified provider."""
        p = self._resolve_provider(provider)
        client = self._clients[p]
        model = self._models[p]

        kwargs: dict = {
            "model": model,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature,
        }
        if response_format:
            kwargs["response_format"] = response_format

        logger.info("llm_request", provider=p, model=model, message_count=len(messages))

        completion = await client.chat.completions.create(**kwargs)
        content = completion.choices[0].message.content or ""

        # GLM reasoning models may put content in reasoning_content
        if not content and hasattr(completion.choices[0].message, "reasoning_content"):
            content = getattr(completion.choices[0].message, "reasoning_content", "") or ""

        logger.info(
            "llm_response",
            provider=p,
            tokens_used=getattr(completion.usage, "total_tokens", None),
        )
        return content

    async def get_embedding(self, text: str) -> list[float]:
        """Generate embedding using configured provider."""
        if settings.embedding_provider == "openai" and "openai" in self._clients:
            client = self._clients["openai"]
        elif self._clients:
            client = next(iter(self._clients.values()))
        else:
            raise RuntimeError("No embedding provider configured")

        resp = await client.embeddings.create(
            model=settings.embedding_model,
            input=text,
            dimensions=settings.embedding_dimensions,
        )
        return resp.data[0].embedding


# Singleton
_llm_client: MultiLLMClient | None = None


def get_llm_client() -> MultiLLMClient:
    global _llm_client
    if _llm_client is None:
        _llm_client = MultiLLMClient()
    return _llm_client
