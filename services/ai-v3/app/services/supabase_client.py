"""Supabase REST client — all DB operations via PostgREST API.

v3: adds canonical_concepts CRUD + vector search methods.
"""

from datetime import datetime, timezone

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

    # -- Profile ownership -------------------------------------------------

    async def verify_profile_ownership(self, user_id: str, profile_id: str) -> bool:
        resp = await self._client.get(
            "/profiles",
            params={"id": f"eq.{profile_id}", "user_id": f"eq.{user_id}", "select": "id"},
        )
        rows = resp.json()
        return len(rows) > 0 if isinstance(rows, list) else False

    # -- User resolution ---------------------------------------------------

    async def get_user_by_auth_uid(self, auth_uid: str) -> dict | None:
        resp = await self._client.get(
            "/users",
            params={"external_auth_id": f"eq.{auth_uid}", "select": "id,email"},
        )
        rows = resp.json()
        return rows[0] if rows else None

    # -- Documents ---------------------------------------------------------

    async def get_document(self, document_id: str) -> dict | None:
        resp = await self._client.get(
            "/documents",
            params={"id": f"eq.{document_id}", "select": "*"},
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def get_document_with_owner(self, document_id: str) -> dict | None:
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
        resp = await self._client.patch(
            "/documents",
            params={"id": f"eq.{document_id}"},
            json=data,
        )
        if resp.status_code not in (200, 204):
            error_text = resp.text[:300]
            logger.error("update_document_failed", document_id=document_id, status=resp.status_code, error=error_text)
            raise RuntimeError(f"Failed to update document {document_id}: {resp.status_code} — {error_text}")

    # -- Storage -----------------------------------------------------------

    async def download_file(self, bucket: str, path: str) -> bytes:
        resp = await self._storage_client.get(f"/object/{bucket}/{path}")
        if resp.status_code != 200:
            raise RuntimeError(f"Storage download failed: {resp.status_code}")
        return resp.content

    # -- Lab Results -------------------------------------------------------

    async def insert_lab_results(self, results: list[dict]) -> list[dict]:
        if not results:
            return []
        resp = await self._client.post(
            "/lab_results",
            json=results,
            headers={**self._headers, "Prefer": "return=representation"},
        )
        if resp.status_code not in (200, 201):
            error_text = resp.text[:300]
            logger.error("insert_lab_results_failed", status=resp.status_code, error=error_text)
            raise RuntimeError(f"Failed to insert lab results: {resp.status_code} — {error_text}")
        return resp.json()

    # -- Vital Signs -------------------------------------------------------

    async def insert_vital_signs(self, signs: list[dict]) -> list[dict]:
        if not signs:
            return []
        resp = await self._client.post(
            "/vital_signs",
            json=signs,
            headers={**self._headers, "Prefer": "return=representation"},
        )
        if resp.status_code not in (200, 201):
            error_text = resp.text[:300]
            logger.error("insert_vital_signs_failed", status=resp.status_code, error=error_text)
            raise RuntimeError(f"Failed to insert vital signs: {resp.status_code} — {error_text}")
        return resp.json()

    # -- Medications -------------------------------------------------------

    async def insert_medications(self, meds: list[dict]) -> list[dict]:
        if not meds:
            return []
        resp = await self._client.post(
            "/medications",
            json=meds,
            headers={**self._headers, "Prefer": "return=representation"},
        )
        if resp.status_code not in (200, 201):
            error_text = resp.text[:300]
            logger.error("insert_medications_failed", status=resp.status_code, error=error_text)
            raise RuntimeError(f"Failed to insert medications: {resp.status_code} — {error_text}")
        return resp.json()

    # -- Diagnoses ---------------------------------------------------------

    async def insert_diagnoses(self, diagnoses: list[dict]) -> list[dict]:
        if not diagnoses:
            return []
        resp = await self._client.post(
            "/diagnoses",
            json=diagnoses,
            headers={**self._headers, "Prefer": "return=representation"},
        )
        if resp.status_code not in (200, 201):
            error_text = resp.text[:300]
            logger.error("insert_diagnoses_failed", status=resp.status_code, error=error_text)
            raise RuntimeError(f"Failed to insert diagnoses: {resp.status_code} — {error_text}")
        return resp.json()

    # -- Extraction Sources ------------------------------------------------

    async def insert_extraction_sources(self, sources: list[dict]) -> None:
        if not sources:
            return
        resp = await self._client.post("/extraction_sources", json=sources)
        if resp.status_code not in (200, 201):
            error_text = resp.text[:300]
            logger.error("insert_extraction_sources_failed", status=resp.status_code, error=error_text)
            raise RuntimeError(f"Failed to insert extraction sources: {resp.status_code} — {error_text}")

    # -- Processing Jobs ---------------------------------------------------

    async def create_processing_job(self, data: dict) -> dict:
        resp = await self._client.post("/processing_jobs", json=data)
        rows = resp.json()
        return rows[0] if rows else data

    async def claim_processing_job(self, job_id: str) -> dict | None:
        resp = await self._client.patch(
            "/processing_jobs",
            params={"id": f"eq.{job_id}", "status": "eq.pending"},
            json={
                "status": "processing",
                "started_at": datetime.now(timezone.utc).isoformat(),
            },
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

    async def get_latest_processing_job(self, document_id: str) -> dict | None:
        resp = await self._client.get(
            "/processing_jobs",
            params={
                "document_id": f"eq.{document_id}",
                "select": "*",
                "order": "created_at.desc",
                "limit": "1",
            },
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def get_latest_completed_job(self, document_id: str) -> dict | None:
        """Get the most recent completed job for a document (for layer data reuse)."""
        resp = await self._client.get(
            "/processing_jobs",
            params={
                "document_id": f"eq.{document_id}",
                "status": "eq.completed",
                "select": "*",
                "order": "created_at.desc",
                "limit": "1",
            },
        )
        rows = resp.json()
        return rows[0] if rows else None

    # -- AI Credits --------------------------------------------------------

    async def deduct_credits(
        self,
        user_id: str,
        credits: int,
        operation: str,
        reference_type: str | None = None,
        reference_id: str | None = None,
    ) -> bool:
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

    async def refund_credits(
        self,
        user_id: str,
        credits: int,
        operation: str,
        reference_type: str | None = None,
        reference_id: str | None = None,
    ) -> bool:
        resp = await self._client.post(
            "/rpc/refund_ai_credits",
            json={
                "user_uuid": user_id,
                "credits_amount": credits,
                "operation_type": operation,
                "ref_type": reference_type,
                "ref_id": reference_id,
            },
        )
        return resp.json() is True

    # -- Notifications -----------------------------------------------------

    async def create_notification(
        self,
        user_id: str,
        notification_type: str,
        title: str,
        message: str,
        reference_type: str | None = None,
        reference_id: str | None = None,
        priority: str = "normal",
    ) -> None:
        resp = await self._client.post(
            "/notifications",
            json={
                "user_id": user_id,
                "type": notification_type,
                "priority": priority,
                "title": title,
                "message": message,
                "reference_type": reference_type,
                "reference_id": reference_id,
            },
        )
        if resp.status_code not in (200, 201):
            logger.warning(
                "create_notification_failed",
                user_id=user_id,
                notification_type=notification_type,
                status=resp.status_code,
                error=resp.text[:300],
            )

    # -- Transactional Save ------------------------------------------------

    async def save_extraction_results(
        self,
        document_id: str,
        profile_id: str,
        extraction_data: dict,
        llm_provider: str = "gemini",
    ) -> dict | bool:
        """Save all extraction results atomically via RPC."""
        resp = await self._client.post(
            "/rpc/save_extraction_results",
            json={
                "p_document_id": document_id,
                "p_profile_id": profile_id,
                "p_extraction_data": extraction_data,
                "p_llm_provider": llm_provider,
            },
        )
        if resp.status_code != 200:
            logger.error("save_extraction_failed", status=resp.status_code, body=resp.text[:300])
            return False
        return resp.json()

    # -- Embeddings --------------------------------------------------------

    async def insert_embeddings(self, embeddings: list[dict]) -> int:
        if not embeddings:
            return 0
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

    # -- Conversations & Messages ------------------------------------------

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

    # -- Generic Query -----------------------------------------------------

    async def query(self, table: str, params: dict[str, str]) -> list[dict]:
        """Generic GET query on any table. Params use PostgREST filter syntax."""
        resp = await self._client.get(
            f"/{table}",
            params={**params, "select": params.get("select", "*")},
        )
        rows = resp.json()
        return rows if isinstance(rows, list) else []

    # -- Context Reference Fetching ----------------------------------------

    async def fetch_record_text(self, record_type: str, record_id: str, profile_id: str) -> str | None:
        """Fetch a summary text for a referenced health record (@ mention)."""
        table_map = {
            "document": ("documents", "id,title,ai_summary,hospital_name,doctor_name"),
            "medication": ("medications", "id,name,dosage_amount,dosage_unit,frequency_count,frequency_unit,notes"),
            "imaging": ("imaging_studies", "id,title,modality,body_part,ai_summary"),
            "lab_result": ("lab_results", "id,test_name,value,unit,reference_range,flag"),
            "case_study": ("case_studies", "id,title,description"),
            "voice_note": ("voice_notes", "id,title,transcript,duration_seconds"),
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
        parts = []
        for key, val in row.items():
            if key == "id" or val is None:
                continue
            parts.append(f"{key}: {val}")
        return "\n".join(parts) if parts else None

    # -- Terminology Cache -------------------------------------------------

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

    # =====================================================================
    # v3 NEW: Canonical Concepts
    # =====================================================================

    async def get_canonical_by_alias(
        self, term: str, concept_type: str, user_id: str | None = None
    ) -> dict | None:
        """Exact alias lookup in canonical_concepts (case-insensitive)."""
        term_lower = term.lower().strip()
        # PostgREST cs.{} treats commas as array delimiters — quote if needed
        alias_val = f'"{term_lower}"' if "," in term_lower else term_lower
        # Search global concepts first, then user-specific
        resp = await self._client.get(
            "/canonical_concepts",
            params={
                "concept_type": f"eq.{concept_type}",
                "aliases": f"cs.{{{alias_val}}}",
                "select": "*",
                "order": "user_id.nullsfirst",
                "limit": "1",
            },
        )
        rows = resp.json()
        if rows:
            return rows[0]

        # Also check canonical_name exact match
        resp = await self._client.get(
            "/canonical_concepts",
            params={
                "concept_type": f"eq.{concept_type}",
                "canonical_name": f"ilike.{term}",
                "select": "*",
                "limit": "1",
            },
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def get_canonical_by_alias_all(
        self, term: str, concept_type: str, user_id: str | None = None
    ) -> list[dict]:
        """Return ALL concepts matching alias (for dimension guard filtering)."""
        term_lower = term.lower().strip()
        # PostgREST cs.{} treats commas as array delimiters — quote if needed
        alias_val = f'"{term_lower}"' if "," in term_lower else term_lower
        params: dict[str, str] = {
            "concept_type": f"eq.{concept_type}",
            "aliases": f"cs.{{{alias_val}}}",
            "select": "*",
            "order": "user_id.nullsfirst",
        }
        if user_id:
            params["or"] = f"(user_id.is.null,user_id.eq.{user_id})"
        else:
            params["user_id"] = "is.null"
        resp = await self._client.get("/canonical_concepts", params=params)
        return resp.json() or []

    async def match_canonical_concepts(
        self,
        query_embedding: list[float],
        concept_type: str,
        user_id: str | None = None,
        threshold: float = 0.65,
        count: int = 5,
    ) -> list[dict]:
        """Vector similarity search on canonical_concepts."""
        vec_str = "[" + ",".join(str(v) for v in query_embedding) + "]"
        resp = await self._client.post(
            "/rpc/match_canonical_concepts",
            json={
                "query_embedding": vec_str,
                "p_concept_type": concept_type,
                "p_user_id": user_id,
                "threshold": threshold,
                "match_count": count,
            },
        )
        if resp.status_code != 200:
            logger.warning("match_canonical_failed", status=resp.status_code, body=resp.text[:300])
            return []
        return resp.json()

    async def insert_canonical_concept(self, data: dict) -> dict | None:
        """Insert a new canonical concept (user-specific or global)."""
        if isinstance(data.get("embedding"), list):
            data["embedding"] = "[" + ",".join(str(v) for v in data["embedding"]) + "]"
        resp = await self._client.post(
            "/canonical_concepts",
            json=data,
            headers={**self._headers, "Prefer": "return=representation,resolution=ignore-duplicates"},
        )
        if resp.status_code not in (200, 201):
            logger.warning("insert_canonical_failed", status=resp.status_code, error=resp.text[:300])
            return None
        rows = resp.json()
        return rows[0] if rows else None

    async def update_canonical_concept(self, concept_id: str, data: dict) -> None:
        """Update an existing canonical concept (e.g. add alias)."""
        await self._client.patch(
            "/canonical_concepts",
            params={"id": f"eq.{concept_id}"},
            json=data,
        )

    async def update_concept_metadata(self, concept_id: str, metadata_patch: dict) -> None:
        """Merge keys into a concept's metadata jsonb (fetch-then-update).

        Used to write back LLM-discovered conversions/ranges to the DB.
        """
        try:
            resp = await self._client.get(
                "/canonical_concepts",
                params={"id": f"eq.{concept_id}", "select": "metadata"},
            )
            rows = resp.json()
            if not rows:
                return

            current: dict = rows[0].get("metadata") or {}
            # Deep merge: for nested dicts like unit_conversions, merge keys
            for key, val in metadata_patch.items():
                if isinstance(val, dict) and isinstance(current.get(key), dict):
                    current[key] = {**current[key], **val}
                else:
                    current[key] = val

            await self.update_canonical_concept(concept_id, {"metadata": current})
            logger.debug("concept_metadata_updated", concept_id=concept_id, keys=list(metadata_patch.keys()))
        except Exception as e:
            logger.debug("concept_metadata_update_failed", concept_id=concept_id, error=str(e))

    # -- Voice Notes ---------------------------------------------------

    async def get_voice_note(self, voice_note_id: str) -> dict | None:
        resp = await self._client.get(
            "/voice_notes",
            params={"id": f"eq.{voice_note_id}", "select": "*"},
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def update_voice_note(self, voice_note_id: str, data: dict) -> None:
        resp = await self._client.patch(
            "/voice_notes",
            params={"id": f"eq.{voice_note_id}"},
            json=data,
        )
        if resp.status_code not in (200, 204):
            error_text = resp.text[:300]
            logger.error("update_voice_note_failed", voice_note_id=voice_note_id, status=resp.status_code, error=error_text)
            raise RuntimeError(f"Failed to update voice note {voice_note_id}: {resp.status_code} — {error_text}")

    # -- Standalone Health Data (for embedding) --------------------------

    async def get_standalone_medications(self, profile_id: str) -> list[dict]:
        """Get medications that were NOT extracted from a document (user-added)."""
        resp = await self._client.get(
            "/medications",
            params={
                "profile_id": f"eq.{profile_id}",
                "source_document_id": "is.null",
                "select": "id,name,dosage_amount,dosage_unit,frequency_count,frequency_unit,start_date,is_active,prescribed_by,instructions",
            },
        )
        return resp.json() if resp.status_code == 200 else []

    async def get_profile_health_data(self, profile_id: str) -> dict | None:
        """Get profile health metadata for embedding."""
        resp = await self._client.get(
            "/profiles",
            params={
                "id": f"eq.{profile_id}",
                "select": "first_name,blood_type,allergies,chronic_conditions,family_chronic_diseases,is_smoker,is_nicotine_user,height_cm,weight_kg,important_notes",
            },
        )
        rows = resp.json()
        return rows[0] if rows else None

    async def delete_embeddings_by_metadata(self, profile_id: str, chunk_type: str, source_id: str | None = None) -> None:
        """Delete embeddings matching metadata criteria (for re-embedding)."""
        # Use RPC or direct query to delete by jsonb metadata match
        params: dict[str, str] = {"profile_id": f"eq.{profile_id}"}
        if source_id:
            params["metadata->>source_id"] = f"eq.{source_id}"
        params["metadata->>chunk_type"] = f"eq.{chunk_type}"
        resp = await self._client.delete(
            "/document_embeddings",
            params=params,
        )
        if resp.status_code not in (200, 204):
            logger.warning("delete_embeddings_failed", status=resp.status_code, body=resp.text[:300])


# Singleton
_client: SupabaseClient | None = None


def get_supabase_client() -> SupabaseClient:
    global _client
    if _client is None:
        _client = SupabaseClient()
    return _client
