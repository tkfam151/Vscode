#!/usr/bin/env bash
# Load test for supabase/schema.sql on a throwaway Supabase Postgres (needs Docker).
# Seeds a school of 50 teachers, 2000 students and 50 classes, then runs the
# requests an open ClassCode page makes (file saves, poll checks, attendance,
# and the teacher's watch, progress and gradebook pages) all at once, as real
# signed-in users, so every Row Level Security rule and trigger runs.
#
#   tools/load-test/run.sh [seconds] [connections]
#
# This measures the database only, on this computer. A hosted Supabase project
# has its own CPU, connection and Realtime limits; see OPERATIONS.md.
set -euo pipefail
cd "$(dirname "$0")/../.."
SECS=${1:-30}
CONNS=${2:-40}
IMAGE=supabase/postgres:17.12.0.000
NAME=cc-load-test
docker rm -f $NAME >/dev/null 2>&1 || true
docker run -d --name $NAME -e POSTGRES_PASSWORD=pw "$IMAGE" >/dev/null
trap 'docker rm -f $NAME >/dev/null 2>&1 || true' EXIT
psql() { docker exec -i $NAME psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 -q "$@"; }
for i in $(seq 1 90); do
  if docker logs $NAME 2>&1 | grep -q "PostgreSQL init process complete" && psql -tAc "select to_regclass('auth.users')" 2>/dev/null | grep -q users; then break; fi
  sleep 2
done
psql -c "create table if not exists realtime.messages (id bigserial primary key, topic text, extension text, payload jsonb, event text, private boolean, inserted_at timestamptz default now()); alter table realtime.messages enable row level security; create or replace function realtime.topic() returns text language sql stable as \$\$ select current_setting('realtime.topic', true) \$\$;"
psql < supabase/schema.sql
psql < tools/load-test/seed.sql
docker exec $NAME mkdir -p /tmp/load
for f in tools/load-test/*.sql; do docker cp "$f" $NAME:/tmp/load/; done
# the mix: mostly file saves (students typing), then poll checks, attendance and teacher pages
docker exec $NAME pgbench -U supabase_admin -d postgres -n -T "$SECS" -c "$CONNS" -j 4 -P 10 \
  -f /tmp/load/save.sql@60 -f /tmp/load/poll.sql@10 -f /tmp/load/present.sql@1 \
  -f /tmp/load/class_snapshot.sql@2 -f /tmp/load/class_progress.sql@1 -f /tmp/load/class_gradebook.sql@1
