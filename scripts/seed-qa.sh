#!/usr/bin/env bash
set -euo pipefail

# Idempotent QA seed runner for local/QA PostgreSQL.
# Refuses to run if DATABASE_URL points to production.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SQL_FILE="${SCRIPT_DIR}/seed-qa.sql"
DB_URL="${DATABASE_URL:-postgresql://mr_training_app:mr_training_dev@127.0.0.1:5436/mr_training?sslmode=disable}"

if [[ "${DB_URL}" == *"prod"* || "${APP_ENV:-}" == "production" ]]; then
  echo "ERROR: Refusing to run QA seed against a production database." >&2
  exit 1
fi

if ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: psql is required to apply ${SQL_FILE}." >&2
  echo "Install PostgreSQL client or run the SQL file via Supabase SQL Editor." >&2
  exit 1
fi

echo "Applying idempotent QA seed to PostgreSQL..."
psql "${DB_URL}" -v ON_ERROR_STOP=1 -f "${SQL_FILE}"
echo "QA seed applied successfully."
