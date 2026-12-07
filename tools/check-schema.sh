#!/usr/bin/env bash
# Applies supabase/schema.sql twice to a throwaway Supabase Postgres (it must be
# safe to re-run) and checks every table has Row Level Security turned on.
# Used by CI; needs Docker.
set -euo pipefail
IMAGE=supabase/postgres:17.12.0.000
docker rm -f cc-schema-check >/dev/null 2>&1 || true
docker run -d --name cc-schema-check -e POSTGRES_PASSWORD=pw "$IMAGE" >/dev/null
trap 'docker rm -f cc-schema-check >/dev/null 2>&1 || true' EXIT
psql() { docker exec -i cc-schema-check psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
for i in $(seq 1 90); do
  if docker logs cc-schema-check 2>&1 | grep -q "PostgreSQL init process complete" && psql -tAc "select to_regclass('auth.users')" 2>/dev/null | grep -q users; then break; fi
  sleep 2
done
# Supabase Realtime normally creates this table; a stand-in is enough for the schema's policies.
psql -c "create table if not exists realtime.messages (id bigserial primary key, topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now()); alter table realtime.messages enable row level security; create or replace function realtime.topic() returns text language sql stable as \$\$ select current_setting('realtime.topic', true) \$\$;"
psql < supabase/schema.sql
psql < supabase/schema.sql
missing=$(psql -tAc "select string_agg(c.relname, ', ') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity")
if [ -n "$missing" ]; then echo "Tables without Row Level Security: $missing"; exit 1; fi
echo "schema.sql applies twice, and every table has Row Level Security on."
