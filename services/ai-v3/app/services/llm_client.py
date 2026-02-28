"""Unified LLM client — Ollama (local), Gemini (cloud), GLM/Zhipu (cloud).

v3: replaces OpenAI/Kimi with Ollama + keeps Gemini/GLM.
"""

import json
import re

import structlog
from openai import AsyncOpenAI

from app.config import settings

logger = structlog.get_logger()


def _extract_json(text: str) -> dict | list | None:
    """Extract JSON from text that may contain reasoning/markdown wrapping."""
    text = text.strip()

    # 1. Try as-is
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # 2. Strip markdown code fences
    stripped = re.sub(r"^```\w*\s*", "", text)
    stripped = re.sub(r"\s*```$", "", stripped).strip()
    if stripped != text:
        try:
            return json.loads(stripped)
        except json.JSONDecodeError:
            pass

    # 3. Balanced-brace extraction
    candidates: list = []
    for i, ch in enumerate(text):
        if ch not in ("{", "["):
            continue
        close = "}" if ch == "{" else "]"
        depth = 0
        in_str = False
        esc = False
        for j in range(i, len(text)):
            c = text[j]
            if esc:
                esc = False
                continue
            if c == "\\" and in_str:
                esc = True
                continue
            if c == '"':
                in_str = not in_str
                continue
            if in_str:
                continue
            if c == ch:
                depth += 1
            elif c == close:
                depth -= 1
                if depth == 0:
                    candidate = text[i : j + 1]
                    try:
                        candidates.append(json.loads(candidate))
                    except json.JSONDecodeError:
                        pass
                    break

    if candidates:
        return candidates[-1]

    return None


class MultiLLMClient:
    """Unified client wrapping Ollama, Gemini, and GLM providers."""

    def __init__(self):
        self._clients: dict[str, AsyncOpenAI] = {}
        self._models: dict[str, str] = {}
        self._init_providers()

    def _init_providers(self):
        # Ollama (local, bare metal)
        # OpenAI SDK needs /v1 suffix; native API calls use base_url directly
        if settings.ollama_enabled:
            ollama_openai_url = settings.ollama_base_url.rstrip("/") + "/v1"
            self._clients["ollama"] = AsyncOpenAI(
                api_key="ollama",  # Ollama doesn't need a real key
                base_url=ollama_openai_url,
            )
            self._models["ollama"] = settings.ollama_model

        # GLM / Zhipu (cloud)
        if settings.glm_api_key:
            self._clients["glm"] = AsyncOpenAI(
                api_key=settings.glm_api_key,
                base_url=settings.glm_base_url,
            )
            self._models["glm"] = settings.glm_ocr_model

        # Gemini via OpenAI-compatible endpoint
        if settings.gemini_api_key:
            gemini_base = "https://generativelanguage.googleapis.com/v1beta/openai/"
            self._clients["gemini"] = AsyncOpenAI(
                api_key=settings.gemini_api_key,
                base_url=gemini_base,
            )
            self._models["gemini"] = "gemini-2.0-flash"

            # Gemini Flash Lite — faster for simple tasks like prefill
            self._clients["gemini-lite"] = AsyncOpenAI(
                api_key=settings.gemini_api_key,
                base_url=gemini_base,
            )
            self._models["gemini-lite"] = "gemini-2.0-flash-lite"

    def get_available_providers(self) -> list[str]:
        return list(self._clients.keys())

    def _resolve_provider(self, provider: str | None) -> str:
        if provider and provider in self._clients:
            return provider
        # Fallback order: gemini → glm → ollama
        for p in ["gemini", "glm", "ollama"]:
            if p in self._clients:
                return p
        raise RuntimeError("No LLM provider configured")

    def _get_fallback_chain(self, provider: str | None) -> list[str]:
        """Build a provider fallback chain: requested → gemini → gemini-lite → glm → ollama."""
        chain: list[str] = []
        if provider and provider in self._clients:
            chain.append(provider)
        for p in ["gemini", "gemini-lite", "glm", "ollama"]:
            if p in self._clients and p not in chain:
                chain.append(p)
        return chain

    async def chat_completion(
        self,
        messages: list[dict],
        provider: str | None = None,
        max_tokens: int = 4000,
        temperature: float = 0.1,
        response_format: dict | None = None,
    ) -> str:
        """Send chat completion request, falling back through providers on failure."""
        chain = self._get_fallback_chain(provider)
        if not chain:
            raise RuntimeError("No LLM provider configured")

        logger.info("llm_request", providers=chain, message_count=len(messages))

        last_error: Exception | None = None
        failed: list[str] = []
        for p in chain:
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

            try:
                completion = await client.chat.completions.create(**kwargs)
                content = completion.choices[0].message.content or ""

                if not content and hasattr(completion.choices[0].message, "reasoning_content"):
                    content = getattr(completion.choices[0].message, "reasoning_content", "") or ""

                logger.info(
                    "llm_response",
                    provider=p,
                    tokens_used=getattr(completion.usage, "total_tokens", None),
                    **({"fallbacks": failed} if failed else {}),
                )
                return content
            except Exception as e:
                last_error = e
                # Extract short error reason (e.g. "429" or "500") instead of full body
                err_str = str(e)
                short = err_str[:80] if len(err_str) > 80 else err_str
                failed.append(f"{p}:{short}")
                continue

        logger.error("llm_all_failed", failed=failed)
        raise last_error or RuntimeError("All LLM providers failed")

    async def chat_completion_json(
        self,
        messages: list[dict],
        provider: str | None = None,
        max_tokens: int = 4000,
        temperature: float = 0.1,
    ) -> dict | list | None:
        """Chat completion with strict JSON parsing."""
        content = await self.chat_completion(
            messages=messages,
            provider=provider,
            max_tokens=max_tokens,
            temperature=temperature,
            response_format={"type": "json_object"},
        )
        if not content:
            return None

        parsed = _extract_json(content)
        if parsed is not None:
            return parsed

        logger.warning("llm_json_parse_failed", content=content[:200])
        return None

    async def get_embedding(self, text: str) -> list[float]:
        """Generate embedding using Gemini embedding model."""
        from google import genai
        from google.genai import types

        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY required for embeddings")

        client = genai.Client(api_key=settings.gemini_api_key)
        result = await client.aio.models.embed_content(
            model=settings.embedding_model,
            contents=text,
            config=types.EmbedContentConfig(
                output_dimensionality=settings.embedding_dimensions,
            ),
        )
        return list(result.embeddings[0].values)

    async def get_embeddings_batch(self, texts: list[str]) -> list[list[float]]:
        """Generate embeddings for multiple texts in one API call."""
        from google import genai
        from google.genai import types

        if not texts:
            return []

        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY required for embeddings")

        client = genai.Client(api_key=settings.gemini_api_key)
        result = await client.aio.models.embed_content(
            model=settings.embedding_model,
            contents=texts,
            config=types.EmbedContentConfig(
                output_dimensionality=settings.embedding_dimensions,
            ),
        )
        return [list(e.values) for e in result.embeddings]


# Singleton
_llm_client: MultiLLMClient | None = None


def get_llm_client() -> MultiLLMClient:
    global _llm_client
    if _llm_client is None:
        _llm_client = MultiLLMClient()
    return _llm_client
