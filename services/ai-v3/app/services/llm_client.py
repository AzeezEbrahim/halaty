"""Unified LLM client — routes all calls through LiteLLM proxy.

v4: single AsyncOpenAI client pointing at LiteLLM gateway.
Fallbacks, retries, cost tracking handled by LiteLLM.
"""

import base64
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
    """Unified client — single AsyncOpenAI pointing at LiteLLM proxy.

    LiteLLM handles provider routing, fallbacks, retries, and cost tracking.
    """

    def __init__(self):
        self._client = AsyncOpenAI(
            api_key=settings.litellm_api_key,
            base_url=f"{settings.litellm_url}/v1",
        )
        self._model_map = {
            "gemini": settings.model_gemini_flash,
            "gemini-lite": settings.model_gemini_flash_lite,
        }

    def get_available_providers(self) -> list[str]:
        return list(self._model_map.keys())

    async def chat_completion(
        self,
        messages: list[dict],
        provider: str | None = None,
        max_tokens: int = 4000,
        temperature: float = 0.1,
        response_format: dict | None = None,
        user: str | None = None,
    ) -> str:
        """Send chat completion through LiteLLM proxy."""
        model = self._model_map.get(provider or "", settings.model_gemini_flash)

        logger.info("llm_request", model=model, message_count=len(messages))

        kwargs: dict = {
            "model": model,
            "messages": messages,
            "max_tokens": max_tokens,
            "temperature": temperature,
        }
        if response_format:
            kwargs["response_format"] = response_format
        if user:
            kwargs["user"] = user

        completion = await self._client.chat.completions.create(**kwargs)
        content = completion.choices[0].message.content or ""

        if not content and hasattr(completion.choices[0].message, "reasoning_content"):
            content = getattr(completion.choices[0].message, "reasoning_content", "") or ""

        logger.info(
            "llm_response",
            model=model,
            tokens_used=getattr(completion.usage, "total_tokens", None),
        )
        return content

    async def chat_completion_json(
        self,
        messages: list[dict],
        provider: str | None = None,
        max_tokens: int = 4000,
        temperature: float = 0.1,
        user: str | None = None,
    ) -> dict | list | None:
        """Chat completion with strict JSON parsing."""
        content = await self.chat_completion(
            messages=messages,
            provider=provider,
            max_tokens=max_tokens,
            temperature=temperature,
            response_format={"type": "json_object"},
            user=user,
        )
        if not content:
            return None

        parsed = _extract_json(content)
        if parsed is not None:
            return parsed

        logger.warning("llm_json_parse_failed", content=content[:200])
        return None

    async def chat_completion_vision(
        self,
        image_bytes: bytes,
        mime_type: str,
        prompt: str,
        max_tokens: int = 8192,
        temperature: float = 0.1,
        model_override: str | None = None,
        user: str | None = None,
    ) -> str:
        """Send image + text prompt through LiteLLM proxy (vision)."""
        b64 = base64.b64encode(image_bytes).decode("utf-8")
        model = model_override or settings.model_gemini_flash

        kwargs: dict = {
            "model": model,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64}"}},
                        {"type": "text", "text": prompt},
                    ],
                }
            ],
            "max_tokens": max_tokens,
            "temperature": temperature,
        }
        if user:
            kwargs["user"] = user

        completion = await self._client.chat.completions.create(**kwargs)
        return completion.choices[0].message.content or ""

    async def transcribe_audio(
        self,
        audio_bytes: bytes,
        mime_type: str,
        prompt: str = "Transcribe this audio recording accurately. Preserve the original language. Return only the transcript text, nothing else.",
        max_tokens: int = 4096,
        user: str | None = None,
    ) -> str:
        """Transcribe audio via Gemini's multimodal audio understanding."""
        b64 = base64.b64encode(audio_bytes).decode("utf-8")
        model = settings.model_gemini_flash

        kwargs: dict = {
            "model": model,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {"type": "input_audio", "input_audio": {"data": b64, "format": mime_type.split("/")[-1]}},
                        {"type": "text", "text": prompt},
                    ],
                }
            ],
            "max_tokens": max_tokens,
            "temperature": 0.0,
        }
        if user:
            kwargs["user"] = user

        completion = await self._client.chat.completions.create(**kwargs)
        return completion.choices[0].message.content or ""

    async def get_embedding(self, text: str, user: str | None = None) -> list[float]:
        """Generate embedding through LiteLLM proxy."""
        kwargs: dict = {
            "model": settings.model_embedding,
            "input": text,
            "dimensions": settings.embedding_dimensions,
        }
        if user:
            kwargs["user"] = user

        response = await self._client.embeddings.create(**kwargs)
        return list(response.data[0].embedding)

    async def get_embeddings_batch(self, texts: list[str], user: str | None = None) -> list[list[float]]:
        """Generate embeddings for multiple texts in one API call."""
        if not texts:
            return []

        kwargs: dict = {
            "model": settings.model_embedding,
            "input": texts,
            "dimensions": settings.embedding_dimensions,
        }
        if user:
            kwargs["user"] = user

        response = await self._client.embeddings.create(**kwargs)
        return [list(item.embedding) for item in response.data]


# Singleton
_llm_client: MultiLLMClient | None = None


def get_llm_client() -> MultiLLMClient:
    global _llm_client
    if _llm_client is None:
        _llm_client = MultiLLMClient()
    return _llm_client
