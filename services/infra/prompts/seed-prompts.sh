#!/bin/bash
# Seed LiteLLM prompts from JSON files + fix dotprompt_content
# Run: bash services/infra/prompts/seed-prompts.sh

LITELLM_URL="${LITELLM_URL:-http://localhost:4000}"
LITELLM_KEY="${LITELLM_API_KEY:-sk-halaty-local-dev}"
DIR="$(cd "$(dirname "$0")" && pwd)"

echo "Seeding prompts to $LITELLM_URL..."

for file in "$DIR"/*.json; do
  [ -f "$file" ] || continue
  name=$(basename "$file" .json)
  echo "  → $name"

  response=$(curl -s -X POST "$LITELLM_URL/prompts" \
    -H "Authorization: Bearer $LITELLM_KEY" \
    -H "Content-Type: application/json" \
    -d @"$file")

  prompt_id=$(echo "$response" | python3 -c "import sys,json; print(json.load(sys.stdin).get('prompt_id','ERROR'))" 2>/dev/null)
  echo "    Created: $prompt_id"
done

# Fix dotprompt_content in LiteLLM DB (workaround for dotprompt resolution bug)
echo ""
echo "Fixing dotprompt_content in LiteLLM database..."
docker exec supabase_db_halaty psql -U postgres -d litellm -c "
  UPDATE \"LiteLLM_PromptTable\"
  SET litellm_params = jsonb_set(
    litellm_params,
    '{dotprompt_content}',
    COALESCE(
      litellm_params->'prompt_data'->litellm_params->>'prompt_id'->'content',
      '\"\"'::jsonb
    )
  )
  WHERE litellm_params->>'prompt_integration' = 'dotprompt'
    AND (litellm_params->>'dotprompt_content' IS NULL OR litellm_params->>'dotprompt_content' = '');
" 2>/dev/null && echo "  Done." || echo "  Skipped (DB not available)."

echo ""
echo "Note: System prompt is loaded from .md file at runtime."
echo "Edit services/infra/prompts/health-assistant.md to change the prompt."
echo "The LiteLLM dashboard version is for reference only."
