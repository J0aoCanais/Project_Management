#!/usr/bin/env bash
# Arranque no Render (plano gratuito, sem "pre-deploy"): migrações, dados de demonstração e servidor.
set -Eeuo pipefail

# No Render há uma só base de dados e um só utilizador: as migrações usam o mesmo URL.
export MIGRATION_DATABASE_URL="${MIGRATION_DATABASE_URL:-$DATABASE_URL}"

RUN_MIGRATIONS=1 flask db upgrade
flask seed-demo

exec gunicorn -w 2 -b "0.0.0.0:${PORT:-8000}" "app:create_app()"
