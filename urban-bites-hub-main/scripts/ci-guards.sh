#!/usr/bin/env bash
set -euo pipefail

echo "== CI guard: checking for tracked env files =="
if git ls-files -- '*.env' '*.env.*' | grep -q .; then
  echo "ERROR: .env files must not be committed." >&2
  exit 1
fi

echo "== CI guard: scanning for SUPABASE_SERVICE_ROLE_KEY in client code =="
if rg --fixed-strings "SUPABASE_SERVICE_ROLE_KEY" src public || true; then
  if rg --fixed-strings --quiet "SUPABASE_SERVICE_ROLE_KEY" src public; then
    echo "ERROR: service role key reference found in client-facing code (src/ or public/)." >&2
    exit 1
  fi
fi

echo "CI guards passed."
