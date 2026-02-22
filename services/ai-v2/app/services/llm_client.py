"""Multi-provider LLM client with strict JSON mode enforcement."""

import json
import re

import structlog
from openai import AsyncOpenAI

from app.config import settings

logger = structlog.get_logger()


def _extract_json(text: str) -> dict | list | None:
    """Extract JSON from text that may contain reasoning/markdown wrapping.

    Handles GLM-4.7 and other reasoning models that emit chain-of-thought
    before or around the JSON payload.
    """
    text = text.strip()

    # 1. Try as-is
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # 2. Strip markdown code fences (multi-line and single-line)
    stripped = re.sub(r"^```\w*\s*", "", text)
    stripped = re.sub(r"\s*```$", "", stripped).strip()
    if stripped != text:
        try:
            return json.loads(stripped)
        except json.JSONDecodeError:
            pass

    # 3. Balanced-brace extraction: find each { or [ and its matching close
    #    This handles reasoning text before/after the JSON payload.
    #    Collect ALL valid JSON candidates, return the LAST one (reasoning
    #    models echo the prompt template early; the real answer comes last).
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
                    break  # move to next potential start
        # continue to next potential start position

    if candidates:
        return candidates[-1]  # Last valid JSON is most likely the real answer

    return None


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

        # Log actual response length for debugging
        logger.debug("llm_content", provider=p, content_length=len(content), first_50=content[:50] if content else "")

        logger.info(
            "llm_response",
            provider=p,
            tokens_used=getattr(completion.usage, "total_tokens", None),
        )
        return content

    async def chat_completion_json(
        self,
        messages: list[dict],
        provider: str | None = None,
        max_tokens: int = 4000,
        temperature: float = 0.1,
    ) -> dict | list | None:
        """Chat completion with strict JSON parsing. Returns parsed JSON or None."""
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
        """Generate embedding using Gemini text-embedding-004."""
        from google import genai
        from google.genai import types

        if not settings.gemini_api_key:
            raise RuntimeError("GEMINI_API_KEY required for embeddings")

        client = genai.Client(api_key=settings.gemini_api_key)
        result = client.models.embed_content(
            model=settings.embedding_model,
            contents=text,
            config=types.EmbedContentConfig(
                output_dimensionality=settings.embedding_dimensions,
            ),
        )
        return list(result.embeddings[0].values)


# Singleton
_llm_client: MultiLLMClient | None = None


def get_llm_client() -> MultiLLMClient:
    global _llm_client
    if _llm_client is None:
        _llm_client = MultiLLMClient()
    return _llm_client
