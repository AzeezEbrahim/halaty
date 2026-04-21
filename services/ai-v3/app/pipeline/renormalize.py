"""Re-normalize lab results after manual user edits.

When a user edits a raw value, normalization output fields are cleared.
This module re-applies the deterministic unit conversion by:

1. Reading the lab result's `canonical_name` (set by Layer 4, never cleared)
2. Looking up the canonical concept in `canonical_concepts` to get the
   target `canonical_unit` and any DB-driven conversion factors
3. Running `convert_value()` with the new raw values
4. Saving normalized values + converting reference ranges

This is robust against `canonical_unit` being null on the lab result
(e.g. from a previous buggy clear) because we always recover it from
the canonical_concepts table.
"""

import asyncio

import structlog

from app.services.supabase_client import SupabaseClient
from app.utils.unit_converter import convert_value

logger = structlog.get_logger()


async def renormalize_lab_result(lab_result_id: str, db: SupabaseClient) -> bool:
    """Re-normalize a single lab result using its canonical concept.

    Returns True if normalization was applied, False otherwise.
    """
    # 1. Fetch lab result
    rows = await db.query("lab_results", {
        "select": "id,test_name,value,unit,reference_min,reference_max,"
                  "canonical_name,canonical_unit",
        "id": f"eq.{lab_result_id}",
    })
    if not rows:
        logger.warning("renormalize_not_found", lab_result_id=lab_result_id)
        return False

    lr = rows[0]
    canonical_name = lr.get("canonical_name")
    raw_value = lr.get("value")
    raw_unit = lr.get("unit") or ""

    if not canonical_name or raw_value is None:
        return False

    # 2. Look up canonical concept by canonical_name to get:
    #    - canonical_unit (the target unit to convert to)
    #    - metadata.unit_conversions (DB-driven conversion factors)
    concept = await db.get_canonical_by_alias(canonical_name, "lab_test")
    if not concept:
        logger.info(
            "renormalize_no_concept",
            lab_result_id=lab_result_id,
            canonical_name=canonical_name,
        )
        return False

    canonical_unit = concept.get("canonical_unit")
    if not canonical_unit:
        return False

    db_conversions = (concept.get("metadata") or {}).get("unit_conversions")

    # 3. Convert raw value to canonical unit
    converted, conv_unit = convert_value(
        raw_value, raw_unit, canonical_name,
        db_conversions=db_conversions,
        target_unit=canonical_unit,
    )

    if converted is None:
        logger.info(
            "renormalize_no_conversion",
            lab_result_id=lab_result_id,
            from_unit=raw_unit,
            target_unit=canonical_unit,
        )
        return False

    # If value didn't actually change (same unit), skip the DB write
    if converted == raw_value and (conv_unit or canonical_unit).lower() == raw_unit.lower():
        return False

    # 4. Build update — restore canonical_unit (in case it was previously cleared)
    #    and compute normalized values
    update_data: dict = {
        "normalized_value": round(converted, 6),
        "canonical_unit": conv_unit or canonical_unit,
    }

    raw_ref_min = lr.get("reference_min")
    raw_ref_max = lr.get("reference_max")

    if raw_value != 0:
        factor = converted / raw_value

        # Save raw ref ranges as originals, then overwrite with normalized
        update_data["original_reference_min"] = raw_ref_min
        update_data["original_reference_max"] = raw_ref_max

        if raw_ref_min is not None:
            update_data["reference_min"] = round(raw_ref_min * factor, 6)
        if raw_ref_max is not None:
            update_data["reference_max"] = round(raw_ref_max * factor, 6)

    # 5. Update DB
    await _update_lab_result(db, lab_result_id, update_data)

    logger.info(
        "renormalize_success",
        lab_result_id=lab_result_id,
        raw=f"{raw_value} {raw_unit}",
        normalized=f"{converted} {conv_unit or canonical_unit}",
    )
    return True


async def renormalize_lab_results_batch(
    lab_result_ids: list[str],
    db: SupabaseClient,
) -> int:
    """Re-normalize multiple lab results in parallel. Returns count of updated."""
    tasks = [renormalize_lab_result(lr_id, db) for lr_id in lab_result_ids]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    count = 0
    for i, result in enumerate(results):
        if isinstance(result, Exception):
            logger.error(
                "renormalize_failed",
                lab_result_id=lab_result_ids[i],
                error=str(result),
            )
        elif result:
            count += 1

    return count


async def _update_lab_result(db: SupabaseClient, lab_result_id: str, data: dict) -> None:
    """Update a lab result row via PostgREST PATCH."""
    resp = await db._client.patch(
        "/lab_results",
        params={"id": f"eq.{lab_result_id}"},
        json=data,
    )
    if resp.status_code not in (200, 204):
        error_text = resp.text[:300]
        logger.error(
            "renormalize_update_failed",
            lab_result_id=lab_result_id,
            status=resp.status_code,
            error=error_text,
        )
        raise RuntimeError(f"Failed to update lab result: {resp.status_code}")
