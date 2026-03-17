#!/bin/bash
# Seed LiteLLM prompts from JSON files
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

echo "Done."
