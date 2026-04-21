"""LiveKit voice agent — pipeline STT→LLM→TTS health assistant.

Pipeline:
  STT: Qwen3-ASR (self-hosted, OpenAI-compatible) — $0
  LLM: Gemini Flash via LiteLLM — ~$0.003/turn
  TTS: Google Cloud TTS Chirp3-HD — ~$0.003/turn

Each user-agent turn deducts 1 AI credit (same as text chat).
Session auto-ends when credits run out or max duration reached.

Run: cd services/ai-v3 && python run_agent.py dev
"""

from __future__ import annotations

import asyncio
import json
import re
import time
from pathlib import Path

import structlog
from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    ChatContext,
    ChatMessage,
    JobContext,
    RunContext,
    function_tool,
)
from livekit.plugins import google, openai as openai_plugin, silero

from app.config import settings
from app.services.supabase_client import get_supabase_client

logger = structlog.get_logger()


# ── System prompt ─────────────────────────────────────────────────────────

_cached_template: str | None = None


def _load_template() -> str:
    global _cached_template
    if _cached_template:
        return _cached_template

    candidates = [
        Path(__file__).parent.parent.parent.parent / "infra" / "prompts" / "health-assistant.md",
        Path(__file__).parent.parent.parent / "prompts" / "health-assistant.md",
    ]
    for p in candidates:
        if p.exists():
            _cached_template = p.read_text(encoding="utf-8")
            logger.info("voice_agent_template_loaded", path=str(p))
            return _cached_template

    _cached_template = (
        "You are {{patient_name}}'s health assistant on Halaty.\n\n"
        "{{profile_data}}\n\n{{health_data}}\n\n{{attachment_data}}"
    )
    logger.warning("voice_agent_template_fallback")
    return _cached_template


def _build_profile_section(name: str, profile: dict) -> str:
    parts: list[str] = []
    if profile.get("date_of_birth"):
        parts.append(f"Date of birth: {profile['date_of_birth']}")
    if profile.get("gender"):
        parts.append(f"Gender: {profile['gender']}")
    if profile.get("blood_type"):
        parts.append(f"Blood type: {profile['blood_type']}")
    if profile.get("height_cm"):
        parts.append(f"Height: {profile['height_cm']} cm")
    if profile.get("weight_kg"):
        parts.append(f"Weight: {profile['weight_kg']} kg")
    if profile.get("allergies"):
        allergies = profile["allergies"]
        if isinstance(allergies, list):
            allergies = ", ".join(allergies)
        parts.append(f"Allergies: {allergies}")
    if profile.get("chronic_conditions"):
        cc = profile["chronic_conditions"]
        if isinstance(cc, list):
            cc = ", ".join(cc)
        parts.append(f"Chronic conditions: {cc}")
    if profile.get("family_chronic_diseases"):
        fcd = profile["family_chronic_diseases"]
        if isinstance(fcd, list):
            fcd = ", ".join(fcd)
        parts.append(f"Family medical history: {fcd}")
    if profile.get("is_smoker"):
        parts.append("Smoker: yes")
    if profile.get("is_nicotine_user"):
        parts.append("Nicotine user: yes")
    if profile.get("important_notes"):
        parts.append(f"Important notes: {profile['important_notes']}")
    if not parts:
        return ""
    return f"## Patient Profile ({name})\n" + "\n".join(parts)


def _build_instructions(patient_name: str, profile: dict, locale: str) -> str:
    template = _load_template()
    profile_section = _build_profile_section(patient_name, profile)

    variables = {
        "patient_name": patient_name or "the user",
        "profile_data": profile_section,
        "health_data": "Use your tools to look up health data when the user asks questions.",
        "attachment_data": "",
    }
    prompt = re.sub(r"\{\{(\w+)\}\}", lambda m: variables.get(m.group(1), ""), template)

    # Voice-specific addendum
    prompt += """

## Voice Mode Instructions
- You are in a voice conversation. Keep responses concise and conversational.
- Do NOT use markdown formatting (no **, ##, tables, bullet lists). Speak naturally.
- Do NOT include links or URLs in your speech.
- When citing sources, say the document title and date verbally.
- CRITICAL: Always respond in the SAME language the user is speaking. If they speak English, respond in English. If they speak Arabic, respond in Arabic. Match their language exactly.
- Use your tools to look up health data before answering questions about labs, medications, vitals, etc.
"""
    return prompt


# ── Health Assistant Agent ─────────────────────────────────────────────────

class HealthAssistant(Agent):
    """LiveKit voice agent with health data tools and per-turn credit deduction."""

    def __init__(
        self,
        profile_id: str,
        user_id: str,
        user_name: str,
        locale: str,
        instructions: str,
        max_duration_seconds: int = 900,
    ):
        super().__init__(instructions=instructions)
        self._profile_id = profile_id
        self._user_id = user_id
        self._user_name = user_name
        self._locale = locale
        self._max_duration = max_duration_seconds
        self._session_start = 0.0
        self._turn_count = 0

    def _db(self):
        return get_supabase_client()

    async def on_enter(self):
        """Greet the user when the session starts."""
        self._session_start = time.monotonic()

        greeting = (
            f"Greet {self._user_name} warmly and briefly in English. "
            "Ask how you can help with their health records today. "
            "Keep it to one short sentence."
        )
        self.session.generate_reply(instructions=greeting)

    async def on_user_turn_completed(
        self, turn_ctx: ChatContext, new_message: ChatMessage
    ) -> None:
        """Clean STT output, deduct credit, enforce limits."""
        self._turn_count += 1

        # Qwen3-ASR wraps output in "language XX<asr_text>actual text" — strip the tags
        raw_text = new_message.text_content if new_message else ""
        if "<asr_text>" in raw_text:
            clean = raw_text.split("<asr_text>", 1)[-1]
            # Also strip closing tag if present
            clean = clean.replace("</asr_text>", "").strip()
            if clean and clean != raw_text:
                # Replace the message content in the chat context
                new_message.content = clean
                logger.debug("voice_stt_cleaned", raw=raw_text[:80], clean=clean[:80])

        # Check session duration
        elapsed = time.monotonic() - self._session_start
        if elapsed >= self._max_duration:
            logger.info("voice_session_time_limit", user_id=self._user_id, elapsed=elapsed)
            if self._locale == "ar":
                self.session.generate_reply(instructions="أخبر المستخدم أن الجلسة انتهت بسبب الوقت. ودّعه بلطف.")
            else:
                self.session.generate_reply(instructions="Tell the user the session has ended due to time. Say goodbye warmly.")
            # Schedule disconnect after reply
            asyncio.get_event_loop().call_later(10, lambda: asyncio.ensure_future(self._disconnect()))
            return

        # Deduct 1 credit for this turn
        try:
            db = self._db()
            success = await db.deduct_credits(
                user_id=self._user_id,
                credits=1,
                operation="voice_chat",
                reference_type="voice_session",
            )
            if not success:
                logger.info("voice_session_credits_exhausted", user_id=self._user_id)
                if self._locale == "ar":
                    self.session.generate_reply(instructions="أخبر المستخدم أن رصيد الذكاء الاصطناعي نفد. انصحه بالترقية.")
                else:
                    self.session.generate_reply(instructions="Tell the user they've run out of AI credits. Suggest upgrading their plan.")
                asyncio.get_event_loop().call_later(10, lambda: asyncio.ensure_future(self._disconnect()))
                return
        except Exception as e:
            logger.warning("voice_credit_deduction_error", error=str(e))

    async def _disconnect(self):
        """Gracefully disconnect from the room."""
        try:
            if self.session and self.session.room:
                await self.session.room.disconnect()
        except Exception as e:
            logger.warning("voice_disconnect_error", error=str(e))

    # ── Tools ──────────────────────────────────────────────────────────────

    @function_tool
    async def search_health_records(self, context: RunContext, query: str):
        """Semantic search across all of the user's embedded health documents. Use for broad or open-ended health questions.

        Args:
            query: Natural language search query
        """
        try:
            from app.services.llm_client import get_llm_client

            llm = get_llm_client()
            embedding = await llm.get_embedding(query)
            matches = await self._db().match_embeddings(
                embedding, self._profile_id, threshold=0.5, count=10
            )
            if not matches:
                return {"results": [], "message": "No matching documents found."}
            return {"results": matches[:10], "count": len(matches)}
        except Exception as e:
            return {"error": f"Search unavailable: {e}"}

    @function_tool
    async def get_lab_results(
        self,
        context: RunContext,
        test_name: str = "",
        date_from: str = "",
        date_to: str = "",
        abnormal_only: bool = False,
        limit: int = 30,
    ):
        """Query the user's lab test results. Can filter by test name, date range, or abnormal-only.

        Args:
            test_name: Filter by test name (partial match, case-insensitive)
            date_from: Start date in YYYY-MM-DD format
            date_to: End date in YYYY-MM-DD format
            abnormal_only: Only return abnormal results
            limit: Max results (default 30)
        """
        try:
            params: dict[str, str] = {
                "profile_id": f"eq.{self._profile_id}",
                "order": "test_date.desc",
                "limit": str(limit),
                "select": "id,test_name,canonical_name,value,normalized_value,unit,canonical_unit,reference_min,reference_max,is_abnormal,is_critical,test_date,category",
            }
            if test_name:
                params["or"] = f"(test_name.ilike.%{test_name}%,canonical_name.ilike.%{test_name}%)"
            if date_from:
                params["test_date"] = f"gte.{date_from}"
            if date_to:
                if "test_date" in params:
                    # PostgREST doesn't support two filters on same column via params easily
                    pass
                else:
                    params["test_date"] = f"lte.{date_to}"
            if abnormal_only:
                params["is_abnormal"] = "eq.true"

            rows = await self._db().query("lab_results", params)
            results = [
                {
                    "test_name": r.get("canonical_name") or r.get("test_name"),
                    "value": r.get("normalized_value") or r.get("value"),
                    "unit": r.get("canonical_unit") or r.get("unit"),
                    "reference_range": (
                        f"{r.get('reference_min')}-{r.get('reference_max')}"
                        if r.get("reference_min") is not None
                        else None
                    ),
                    "is_abnormal": r.get("is_abnormal"),
                    "is_critical": r.get("is_critical"),
                    "test_date": r.get("test_date"),
                    "category": r.get("category"),
                }
                for r in rows
            ]
            return {"results": results, "count": len(results)}
        except Exception as e:
            return {"error": f"Failed to query lab results: {e}"}

    @function_tool
    async def get_medications(
        self,
        context: RunContext,
        active_only: bool = True,
        name: str = "",
    ):
        """Query the user's medications. Returns name, dosage, frequency, start/end dates.

        Args:
            active_only: Only return active medications (default true)
            name: Filter by medication name (partial match)
        """
        try:
            params: dict[str, str] = {
                "profile_id": f"eq.{self._profile_id}",
                "order": "start_date.desc",
                "select": "id,name,dosage_amount,dosage_unit,frequency_count,frequency_unit,start_date,end_date,is_active,instructions,prescribed_by,prescribed_for,ai_notes",
            }
            if active_only:
                params["is_active"] = "eq.true"
            if name:
                params["name"] = f"ilike.%{name}%"
            rows = await self._db().query("medications", params)
            return {"medications": rows, "count": len(rows)}
        except Exception as e:
            return {"error": f"Failed to query medications: {e}"}

    @function_tool
    async def get_vital_signs(
        self,
        context: RunContext,
        vital_type: str = "",
        date_from: str = "",
        date_to: str = "",
        limit: int = 20,
    ):
        """Query the user's vital signs (blood pressure, heart rate, temperature, weight, etc.).

        Args:
            vital_type: Vital type: blood_pressure, heart_rate, temperature, respiratory_rate, oxygen_saturation, weight, height, bmi
            date_from: Start date in YYYY-MM-DD format
            date_to: End date in YYYY-MM-DD format
            limit: Max results (default 20)
        """
        try:
            params: dict[str, str] = {
                "profile_id": f"eq.{self._profile_id}",
                "order": "measurement_date.desc",
                "limit": str(limit),
                "select": "id,vital_type,value_primary,value_secondary,unit,measurement_date,document_id",
            }
            if vital_type:
                params["vital_type"] = f"eq.{vital_type}"
            if date_from:
                params["measurement_date"] = f"gte.{date_from}"
            if date_to:
                if "measurement_date" not in params:
                    params["measurement_date"] = f"lte.{date_to}"
            rows = await self._db().query("vital_signs", params)
            return {"vitals": rows, "count": len(rows)}
        except Exception as e:
            return {"error": f"Failed to query vital signs: {e}"}

    @function_tool
    async def get_diagnoses(self, context: RunContext):
        """Get all diagnoses for the user. Returns diagnosis names, codes, dates, and source documents."""
        try:
            params: dict[str, str] = {
                "profile_id": f"eq.{self._profile_id}",
                "order": "diagnosis_date.desc",
                "select": "id,name,diagnosis_code,code_system,diagnosis_date,ai_notes,document_id",
            }
            rows = await self._db().query("diagnoses", params)
            return {"diagnoses": rows, "count": len(rows)}
        except Exception as e:
            return {"error": f"Failed to query diagnoses: {e}"}

    @function_tool
    async def get_documents(self, context: RunContext):
        """List all of the user's uploaded documents (medical reports, lab reports, prescriptions)."""
        try:
            params: dict[str, str] = {
                "profile_id": f"eq.{self._profile_id}",
                "order": "document_date.desc",
                "select": "id,title,document_date,hospital_name,doctor_name,file_format,processing_status,tags",
            }
            rows = await self._db().query("documents", params)
            return {"documents": rows, "count": len(rows)}
        except Exception as e:
            return {"error": f"Failed to query documents: {e}"}

    @function_tool
    async def get_document_summary(self, context: RunContext, document_id: str):
        """Get details about a specific document by ID. Returns title, summary, date, hospital, doctor, and extracted text.

        Args:
            document_id: The document ID (UUID) to look up
        """
        try:
            doc = await self._db().get_document(document_id)
            if not doc:
                return {"error": "Document not found"}
            # Verify it belongs to this profile
            if doc.get("profile_id") != self._profile_id:
                return {"error": "Document not found"}
            return {
                "title": doc.get("title"),
                "document_date": doc.get("document_date"),
                "hospital_name": doc.get("hospital_name"),
                "doctor_name": doc.get("doctor_name"),
                "ai_summary": doc.get("ai_summary"),
                "extracted_text": (doc.get("extracted_text") or "")[:3000],
                "tags": doc.get("tags"),
            }
        except Exception as e:
            return {"error": f"Failed to get document: {e}"}

    @function_tool
    async def get_profile_health(self, context: RunContext):
        """Get the user's profile health metadata including blood type, allergies, chronic conditions, family medical history, smoking status, height, weight, and important notes."""
        try:
            rows = await self._db().query("profiles", {
                "id": f"eq.{self._profile_id}",
                "select": "first_name,last_name,date_of_birth,gender,blood_type,allergies,chronic_conditions,family_chronic_diseases,is_smoker,is_nicotine_user,height_cm,weight_kg,important_notes",
            })
            if not rows:
                return {"error": "Profile not found"}
            return rows[0]
        except Exception as e:
            return {"error": f"Failed to get profile: {e}"}

    @function_tool
    async def get_voice_notes(self, context: RunContext):
        """List the user's voice notes. Returns titles, durations, transcript status, and transcript text if available."""
        try:
            rows = await self._db().query("voice_notes", {
                "profile_id": f"eq.{self._profile_id}",
                "order": "created_at.desc",
                "select": "id,title,duration_seconds,transcript,transcription_status,created_at",
            })
            return {"voice_notes": rows, "count": len(rows)}
        except Exception as e:
            return {"error": f"Failed to query voice notes: {e}"}

    @function_tool
    async def get_voice_note_transcript(self, context: RunContext, voice_note_id: str):
        """Get the transcript of a voice note by ID.

        Args:
            voice_note_id: The voice note ID (UUID)
        """
        try:
            note = await self._db().get_voice_note(voice_note_id)
            if not note:
                return {"error": "Voice note not found"}
            if note.get("profile_id") != self._profile_id:
                return {"error": "Voice note not found"}
            if note.get("transcript"):
                return {
                    "title": note.get("title"),
                    "duration_seconds": note.get("duration_seconds"),
                    "transcript": note["transcript"],
                }
            return {
                "title": note.get("title"),
                "transcription_status": note.get("transcription_status"),
                "note": "This voice note has not been transcribed yet."
                if note.get("transcription_status") != "processing"
                else "This voice note is currently being transcribed.",
            }
        except Exception as e:
            return {"error": f"Failed to get voice note: {e}"}

    @function_tool
    async def get_imaging_studies(self, context: RunContext, modality: str = ""):
        """List the user's medical imaging studies (CT, MRI, X-ray, ultrasound, etc.).

        Args:
            modality: Filter by modality: CT, MRI, XR, US, MG, NM, PT, etc.
        """
        try:
            params: dict[str, str] = {
                "profile_id": f"eq.{self._profile_id}",
                "order": "study_date.desc",
                "select": "id,title,modality,body_part,study_date,series_count,image_count,ai_summary,processing_status",
            }
            if modality:
                params["modality"] = f"eq.{modality}"
            rows = await self._db().query("imaging_studies", params)
            return {"imaging_studies": rows, "count": len(rows)}
        except Exception as e:
            return {"error": f"Failed to query imaging studies: {e}"}

    @function_tool
    async def get_case_studies(self, context: RunContext):
        """List the user's case studies. A case study is a curated collection of records prepared for sharing with doctors."""
        try:
            rows = await self._db().query("case_studies", {
                "profile_id": f"eq.{self._profile_id}",
                "order": "updated_at.desc",
                "select": "id,title,description,created_at,updated_at",
            })
            return {"case_studies": rows, "count": len(rows)}
        except Exception as e:
            return {"error": f"Failed to query case studies: {e}"}

    @function_tool
    async def get_shares(self, context: RunContext):
        """List the user's shared links. Shares are case studies shared via secure links with doctors."""
        try:
            # Shares are linked to case_studies, need a join
            rows = await self._db().query("shares", {
                "select": "id,share_token,short_code,status,shared_via,expires_at,created_at,case_studies!inner(id,title,profile_id)",
                "case_studies.profile_id": f"eq.{self._profile_id}",
                "order": "created_at.desc",
            })
            return {"shares": rows, "count": len(rows)}
        except Exception as e:
            return {"error": f"Failed to query shares: {e}"}


# ── Agent Server Entry Point ──────────────────────────────────────────────

server = AgentServer()


@server.rtc_session(agent_name=settings.voice_agent_name)
async def health_agent_session(ctx: JobContext):
    """LiveKit RTC session handler — pipeline: STT→LLM→TTS."""
    metadata = json.loads(ctx.job.metadata or "{}")
    profile_id = metadata.get("profile_id", "")
    user_id = metadata.get("user_id", "")
    user_name = metadata.get("user_name", "User")
    locale = metadata.get("locale", "en")
    max_duration = int(metadata.get("max_duration_seconds", 900))

    logger.info(
        "voice_session_start",
        profile_id=profile_id,
        user_id=user_id,
        user_name=user_name,
        locale=locale,
        max_duration=max_duration,
    )

    # Load profile data from Supabase
    db = get_supabase_client()

    # Verify the user owns this profile (defense-in-depth)
    if user_id and profile_id:
        owns_profile = await db.verify_profile_ownership(user_id, profile_id)
        if not owns_profile:
            logger.error(
                "voice_session_profile_ownership_failed",
                user_id=user_id,
                profile_id=profile_id,
            )
            await ctx.disconnect()
            return

    profile_rows = await db.query("profiles", {
        "id": f"eq.{profile_id}",
        "select": "first_name,last_name,date_of_birth,gender,blood_type,allergies,chronic_conditions,family_chronic_diseases,is_smoker,is_nicotine_user,height_cm,weight_kg,important_notes",
    })
    profile = profile_rows[0] if profile_rows else {}

    instructions = _build_instructions(user_name, profile, locale)

    if settings.voice_mode == "realtime":
        # Realtime: Gemini speech-to-speech (single model, low latency, smarter)
        # Connects directly to Google (bypasses LiteLLM — no WebSocket tool calling support)
        logger.info("voice_mode_realtime", model=settings.voice_realtime_model)
        session = AgentSession(
            llm=google.realtime.RealtimeModel(
                model=settings.voice_realtime_model,
                voice=settings.voice_realtime_voice,
                api_key=settings.google_api_key,
            ),
        )
    else:
        # Pipeline: Qwen3-ASR (STT) → Gemini Flash via LiteLLM (LLM) → GeminiTTS
        # Cheaper (~$0.04/min vs $0.35/min), self-hosted STT, but slower
        logger.info("voice_mode_pipeline", stt=settings.qwen_asr_model, llm=settings.model_gemini_flash)
        session = AgentSession(
            stt=openai_plugin.STT(
                base_url=settings.qwen_asr_url + "/v1",
                api_key="not-needed",
                model=settings.qwen_asr_model,
                language=locale,
            ),
            llm=openai_plugin.LLM(
                base_url=settings.litellm_url + "/v1",
                api_key=settings.litellm_api_key,
                model=settings.model_gemini_flash,
            ),
            tts=google.beta.GeminiTTS(
                model=settings.voice_tts_model,
                voice_name=settings.voice_tts_voice,
            ),
            vad=silero.VAD.load(),
            allow_interruptions=True,
        )

    agent = HealthAssistant(
        profile_id=profile_id,
        user_id=user_id,
        user_name=user_name,
        locale=locale,
        instructions=instructions,
        max_duration_seconds=max_duration,
    )

    await session.start(room=ctx.room, agent=agent)
