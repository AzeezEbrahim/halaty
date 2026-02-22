
import httpx
import structlog

from app.config import settings

logger = structlog.get_logger()


class SupabaseClient:
    """Supabase client using service_role_key (bypasses RLS)."""

    def __init__(self):
        self._base_url = settings.supabase_url
        self._headers = {
            "apikey": settings.supabase_service_role_key,
            "Authorization": f"Bearer {settings.supabase_service_role_key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }
        self._client = httpx.AsyncClient(
            base_url=f"{self._base_url}/rest/v1",
            headers=self._headers,
            timeout=30.0,
        )
        self._storage_client = httpx.AsyncClient(
            base_url=f"{self._base_url}/storage/v1",
            headers={
                "apikey": settings.supabase_service_role_key,
                "Authorization": f"Bearer {settings.supabase_service_role_key}",
            },
            timeout=60.0,
        )

    async def close(self):
        await self._client.aclose()
        await self._storage_client.aclose()

    # ── Profile ownership ───────────────────────────────────────────────

    async def verify_profile_ownership(self, user_id: str, profile_id: str) -> bool:
        """Check that profile_id belongs to user_id. Returns True if valid."""
        resp = await self._client.get(
            "/profiles",
            params={
                "id": f"eq.{profile_id}",
                "user_id": f"eq.{user_id}",
                "select": "id",
            },
        )
        rows = resp.json()
        return len(rows) > 0 if isinstance(rows, list) else False

    # ── User resolution ──────────────────────────────────────────────────

    async def get_user_by_auth_uid(self, auth_uid: str) -> dict | None:
        resp = await self._client.get(
            "/users",
            params={"external_auth_id": f"eq.{auth_uid}", "select": "id,email"},
        )
        rows = resp.json()
        return rows[0] if rows else None

    # ── Documents ────────────────────────────────────────────────────────

    async def get_document(self, document_id: str) -> dict | None:
        resp = await self._client.get(
            "/documents",
            params={"id": f"eq.{document_id}", "select": "*"},
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def get_document_with_owner(self, document_id: str) -> dict | None:
        """Get document and resolve the owning user_id via profile."""
        resp = await self._client.get(
            "/documents",
            params={
                "id": f"eq.{document_id}",
                "select": "*, profiles!inner(user_id)",
            },
        )
        rows = resp.json()
        if not rows:
            return None
        doc = rows[0]
        doc["user_id"] = doc.get("profiles", {}).get("user_id")
        return doc

    async def update_document(self, document_id: str, data: dict) -> None:
        await self._client.patch(
            "/documents",
            params={"id": f"eq.{document_id}"},
            json=data,
        )

    # ── Storage ──────────────────────────────────────────────────────────

    async def download_file(self, bucket: str, path: str) -> bytes:
        resp = await self._storage_client.get(f"/object/{bucket}/{path}")
        if resp.status_code != 200:
            raise RuntimeError(f"Storage download failed: {resp.status_code}")
        return resp.content

    # ── Lab Results ──────────────────────────────────────────────────────

    async def insert_lab_results(self, results: list[dict]) -> None:
        if not results:
            return
        await self._client.post(
            "/lab_results",
            json=results,
            headers={**self._headers, "Prefer": "resolution=ignore-duplicates,return=minimal"},
        )

    # ── Vital Signs ──────────────────────────────────────────────────────

    async def insert_vital_signs(self, signs: list[dict]) -> None:
        if not signs:
            return
        await self._client.post(
            "/vital_signs",
            json=signs,
            headers={**self._headers, "Prefer": "resolution=ignore-duplicates,return=minimal"},
        )

    # ── Medications ──────────────────────────────────────────────────────

    async def insert_medications(self, meds: list[dict]) -> None:
        if not meds:
            return
        await self._client.post(
            "/medications",
            json=meds,
            headers={**self._headers, "Prefer": "resolution=ignore-duplicates,return=minimal"},
        )

    # ── Extraction Sources ───────────────────────────────────────────────

    async def insert_extraction_sources(self, sources: list[dict]) -> None:
        if not sources:
            return
        await self._client.post("/extraction_sources", json=sources)

    # ── Processing Jobs ──────────────────────────────────────────────────

    async def create_processing_job(self, data: dict) -> dict:
        resp = await self._client.post("/processing_jobs", json=data)
        rows = resp.json()
        return rows[0] if rows else data

    async def claim_processing_job(self, job_id: str) -> dict | None:
        """Atomically claim a pending job. Returns the job if claimed, None if already taken."""
        resp = await self._client.patch(
            "/processing_jobs",
            params={
                "id": f"eq.{job_id}",
                "status": "eq.pending",
            },
            json={"status": "processing"},
            headers={**self._headers, "Prefer": "return=representation"},
        )
        rows = resp.json()
        if isinstance(rows, list) and len(rows) > 0:
            return rows[0]
        return None

    async def get_processing_job(self, job_id: str) -> dict | None:
        resp = await self._client.get(
            "/processing_jobs",
            params={"id": f"eq.{job_id}", "select": "*"},
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def update_processing_job(self, job_id: str, data: dict) -> None:
        await self._client.patch(
            "/processing_jobs",
            params={"id": f"eq.{job_id}"},
            json=data,
        )

    # ── AI Credits ───────────────────────────────────────────────────────

    async def deduct_credits(
        self,
        user_id: str,
        credits: int,
        operation: str,
        reference_type: str | None = None,
        reference_id: str | None = None,
    ) -> bool:
        """Call deduct_ai_credits RPC function."""
        resp = await self._client.post(
            "/rpc/deduct_ai_credits",
            json={
                "user_uuid": user_id,
                "credits_amount": credits,
                "operation_type": operation,
                "ref_type": reference_type,
                "ref_id": reference_id,
            },
        )
        return resp.json() is True

    # ── Notifications ────────────────────────────────────────────────────

    async def create_notification(
        self,
        user_id: str,
        notification_type: str,
        title: str,
        message: str,
        reference_type: str | None = None,
        reference_id: str | None = None,
    ) -> None:
        await self._client.post(
            "/notifications",
            json={
                "user_id": user_id,
                "type": notification_type,
                "title": title,
                "message": message,
                "reference_type": reference_type,
                "reference_id": reference_id,
            },
        )

    # ── Transactional Save ─────────────────────────────────────────────

    async def save_extraction_results(
        self,
        document_id: str,
        profile_id: str,
        extraction_data: dict,
        extraction_flow: str = "flow_a",
        llm_provider: str = "glm",
    ) -> bool:
        """Save all extraction results atomically via RPC."""
        resp = await self._client.post(
            "/rpc/save_extraction_results",
            json={
                "p_document_id": document_id,
                "p_profile_id": profile_id,
                "p_extraction_data": extraction_data,
                "p_extraction_flow": extraction_flow,
                "p_llm_provider": llm_provider,
            },
        )
        return resp.status_code == 200 and resp.json() is True

    # ── Embeddings ───────────────────────────────────────────────────────

    async def insert_embeddings(self, embeddings: list[dict]) -> int:
        """Insert embeddings into document_embeddings table. Returns count inserted.

        PostgREST cannot auto-cast JSON arrays to pgvector ``vector`` columns,
        so we serialise each embedding as a string ``"[0.1, 0.2, ...]"``.
        """
        if not embeddings:
            return 0

        # Convert embedding list[float] → string for pgvector compatibility
        rows = []
        for emb in embeddings:
            row = dict(emb)
            if isinstance(row.get("embedding"), list):
                row["embedding"] = "[" + ",".join(str(v) for v in row["embedding"]) + "]"
            rows.append(row)

        resp = await self._client.post(
            "/document_embeddings",
            json=rows,
            headers={**self._headers, "Prefer": "resolution=ignore-duplicates,return=minimal"},
        )
        if resp.status_code not in (200, 201):
            error_text = resp.text[:500]
            logger.error("insert_embeddings_failed", status=resp.status_code, error=error_text)
            raise RuntimeError(f"Failed to insert embeddings: {resp.status_code} — {error_text}")
        logger.info("insert_embeddings_ok", count=len(rows))
        return len(rows)

    async def match_embeddings(
        self, query_embedding: list[float], profile_id: str, threshold: float = 0.7, count: int = 10
    ) -> list[dict]:
        # Serialize vector as string for pgvector RPC compatibility
        vec_str = "[" + ",".join(str(v) for v in query_embedding) + "]"
        resp = await self._client.post(
            "/rpc/match_document_embeddings",
            json={
                "query_embedding": vec_str,
                "p_profile_id": profile_id,
                "threshold": threshold,
                "match_count": count,
            },
        )
        if resp.status_code != 200:
            logger.warning("match_embeddings_failed", status=resp.status_code, body=resp.text[:300])
            return []
        return resp.json()

    # ── Conversations & Messages ─────────────────────────────────────────

    async def create_conversation(self, user_id: str, profile_id: str, title: str) -> dict:
        resp = await self._client.post(
            "/conversations",
            json={"user_id": user_id, "profile_id": profile_id, "title": title},
        )
        rows = resp.json()
        return rows[0]

    async def get_conversation(self, conversation_id: str) -> dict | None:
        resp = await self._client.get(
            "/conversations",
            params={"id": f"eq.{conversation_id}", "select": "*"},
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def get_conversations(self, profile_id: str, user_id: str) -> list[dict]:
        resp = await self._client.get(
            "/conversations",
            params={
                "profile_id": f"eq.{profile_id}",
                "user_id": f"eq.{user_id}",
                "select": "*",
                "order": "updated_at.desc",
            },
        )
        return resp.json() if resp.status_code == 200 else []

    async def get_messages(self, conversation_id: str, limit: int = 50) -> list[dict]:
        resp = await self._client.get(
            "/chat_messages",
            params={
                "conversation_id": f"eq.{conversation_id}",
                "select": "*",
                "order": "created_at.asc",
                "limit": str(limit),
            },
        )
        return resp.json() if resp.status_code == 200 else []

    async def insert_message(self, data: dict) -> dict:
        resp = await self._client.post("/chat_messages", json=data)
        rows = resp.json()
        return rows[0]

    async def update_conversation(self, conversation_id: str, data: dict) -> None:
        await self._client.patch(
            "/conversations",
            params={"id": f"eq.{conversation_id}"},
            json=data,
        )

    # ── Terminology Cache ────────────────────────────────────────────────

    async def get_cached_term(self, original_term: str, category: str) -> dict | None:
        resp = await self._client.get(
            "/terminology_cache",
            params={
                "original_term": f"eq.{original_term}",
                "category": f"eq.{category}",
                "select": "*",
            },
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def cache_term(self, data: dict) -> None:
        await self._client.post(
            "/terminology_cache",
            json=data,
            headers={**self._headers, "Prefer": "resolution=ignore-duplicates,return=minimal"},
        )

    # ── Context reference fetching ─────────────────────────────────────

    async def fetch_record_text(self, record_type: str, record_id: str, profile_id: str) -> str | None:
        """Fetch a summary text for a referenced health record."""
        table_map = {
            "document": ("documents", "id,title,ai_summary,hospital_name,doctor_name"),
            "medication": ("medications", "id,name,dosage_amount,dosage_unit,frequency_count,frequency_unit,notes"),
            "imaging": ("imaging_studies", "id,title,modality,body_part,ai_summary"),
            "lab_result": ("lab_results", "id,test_name,value,unit,reference_range,flag"),
            "case_study": ("case_studies", "id,title,description"),
        }
        mapping = table_map.get(record_type)
        if not mapping:
            return None

        table_name, select_cols = mapping
        resp = await self._client.get(
            f"/{table_name}",
            params={
                "id": f"eq.{record_id}",
                "profile_id": f"eq.{profile_id}",
                "select": select_cols,
            },
        )
        rows = resp.json()
        if not rows:
            return None

        row = rows[0]
        # Build a text summary from the record
        parts = []
        for key, val in row.items():
            if key == "id" or val is None:
                continue
            parts.append(f"{key}: {val}")
        return "\n".join(parts) if parts else None

    # ── PostgreSQL NOTIFY (for worker) ───────────────────────────────────

    async def notify_new_job(self, job_id: str) -> None:
        """Send NOTIFY via RPC (requires a simple wrapper function in DB)."""
        # Uses raw SQL via PostgREST RPC or direct asyncpg in worker
        pass


# Singleton
_client: SupabaseClient | None = None


def get_supabase_client() -> SupabaseClient:
    global _client
    if _client is None:
        _client = SupabaseClient()
    return _client
