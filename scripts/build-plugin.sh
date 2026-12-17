#!/usr/bin/env bash
# Copies the app and the check-in templates into the skill, so the skill works on its own,
# then builds dist/life-planner-setup.zip for uploading on claude.ai (Plugins > Add > Upload plugin).
set -euo pipefail
cd "$(dirname "$0")/.."
skill=skills/life-planner-setup
rm -rf "$skill/assets" && mkdir -p "$skill/assets/app" "$skill/assets/prompts"
cp app/index.html app/app.js app/styles.css app/tokens.css "$skill/assets/app/"
cp prompts/*.md "$skill/assets/prompts/"
cp docs/data-model.md "$skill/assets/data-model.md"
if [ "${1:-}" = "--zip" ]; then
  rm -rf dist && mkdir -p dist
  (cd skills && zip -qr ../dist/life-planner-setup.zip life-planner-setup)
  echo "built dist/life-planner-setup.zip"
fi
echo "skill assets up to date"
