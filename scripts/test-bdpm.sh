#!/usr/bin/env bash
# Test the BD/PM tracker migration and RLS/config rules.
# Local Postgres only. Never touches the live Supabase project.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

MIGRATION="supabase/migrations/20261202130000_bdpm_tracker.sql"
TESTS="supabase/tests/bdpm_tracker.sql"

if [[ -z "${DATABASE_URL:-}" ]]; then
  sudo -u postgres psql -v ON_ERROR_STOP=1 -d postgres <<'SQL'
do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'ubuntu') then
    create role ubuntu login superuser;
  end if;
end
$roles$;
SQL
  if ! sudo -u postgres psql -d postgres -tAc "select 1 from pg_database where datname = 'redigma_bdpm'" | grep -q 1; then
    sudo -u postgres createdb -O ubuntu redigma_bdpm
  fi
  export DATABASE_URL="postgresql:///redigma_bdpm?host=/var/run/postgresql"
fi

# Safety: this script drops schema bdpm and wipes auth.users. Local Postgres only.
# shellcheck source=scripts/db-url-guard.sh
source "$ROOT/scripts/db-url-guard.sh"
require_local_db_url "$DATABASE_URL" || exit 2

echo "DATABASE_URL is local (credentials not printed)"
psql --version
echo "migration: ${MIGRATION}"

psql_cmd() {
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 "$@"
}

echo "=== prepare auth stub and API roles ==="
psql_cmd -v ON_ERROR_STOP=1 <<'SQL'
-- Only ever touch an auth schema this script created (marked bdpm-test-stub).
do $guard$
begin
  if exists (select 1 from pg_catalog.pg_namespace where nspname = 'auth')
     and coalesce(pg_catalog.obj_description((select oid from pg_catalog.pg_namespace where nspname = 'auth'), 'pg_namespace'), '') <> 'bdpm-test-stub' then
    raise exception 'refusing: schema auth exists and is not the bdpm test stub (real Supabase auth?)';
  end if;
end
$guard$;
create schema if not exists auth;
comment on schema auth is 'bdpm-test-stub';
create table if not exists auth.users (
  id uuid primary key,
  email text
);

create or replace function auth.uid() returns uuid
language plpgsql
stable
as $$
declare
  claim text;
begin
  claim := current_setting('request.jwt.claim.sub', true);
  if claim is null or claim = '' then
    return null;
  end if;
  return claim::uuid;
end;
$$;

do $roles$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  else
    alter role service_role bypassrls;
  end if;
end
$roles$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

drop schema if exists bdpm cascade;
drop schema if exists bdpm_private cascade;
truncate table auth.users;
SQL

echo "=== supabase/config.toml must not carry live project API settings ==="
if grep -nE '^\s*(project_id|\[api\])' supabase/config.toml; then
  echo "config.toml must not set project_id or [api] (a config push would overwrite the shared project)" >&2
  exit 1
fi

echo "=== check no ops schema dependency ==="
if grep -nE '\bops(_private)?\.' "$MIGRATION" "$TESTS"; then
  echo "bdpm must not depend on ops.* (standalone app, members only)" >&2
  exit 1
fi

echo "=== apply bdpm migration ==="
psql_cmd -1 -f "$MIGRATION" >/tmp/redigma-bdpm-1.log 2>&1
echo "bdpm applied ($(wc -l < /tmp/redigma-bdpm-1.log) log lines)"

echo "=== migration has no member seed and does not read auth.users ==="
if grep -nE "TODO_RISKI_EMAIL|from auth\.users|member seed" "$MIGRATION"; then
  echo "member seed belongs in supabase/ops/seed-member.sql, not in the migration" >&2
  exit 1
fi

MEMBER_COUNT="$(psql_cmd -tAc "select count(*) from bdpm.members;")"
if [[ "$MEMBER_COUNT" -ne 0 ]]; then
  echo "Expected 0 members after migration, got $MEMBER_COUNT" >&2
  exit 1
fi

echo "=== ops seed script (supabase/ops/seed-member.sql) ==="
SEED="supabase/ops/seed-member.sql"
expect_seed_fail() {
  local label="$1"; shift
  if psql "$DATABASE_URL" -q "$@" -f "$SEED" >/dev/null 2>&1; then
    echo "seed should fail: $label" >&2
    exit 1
  fi
}
expect_seed_fail "missing email" -v name='Riski Setiadi'
expect_seed_fail "missing name" -v email=seed@example.com
expect_seed_fail "unknown auth user" -v email=seed@example.com -v name='Riski Setiadi'

psql_cmd -qc "insert into auth.users (id, email) values ('99999999-9999-9999-9999-999999999999', 'Seed@Example.com') on conflict (id) do nothing;"
expect_seed_fail "bad role" -v email=seed@example.com -v name='Riski Setiadi' -v roles=bd,boss
if [[ "$(psql_cmd -tAc "select count(*) from bdpm.members;")" -ne 0 ]]; then
  echo "failed seed must not leave a member row" >&2
  exit 1
fi

psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -v email=seed@example.com -v name='Riski Setiadi' -f "$SEED" >/dev/null
psql "$DATABASE_URL" -q -v ON_ERROR_STOP=1 -v email=seed@example.com -v name='Riski Setiadi' -f "$SEED" >/dev/null

SEED_MEMBERS="$(psql_cmd -tAc "select count(*) from bdpm.members;")"
SEED_ROLES="$(psql_cmd -tAc "select count(*) from bdpm.member_roles;")"
if [[ "$SEED_MEMBERS" -ne 1 ]] || [[ "$SEED_ROLES" -ne 3 ]]; then
  echo "Seed verification failed: members=$SEED_MEMBERS (expected 1), roles=$SEED_ROLES (expected 3)" >&2
  exit 1
fi

echo "=== clean seed for clean test run ==="
psql_cmd -v ON_ERROR_STOP=1 <<'SQL'
delete from bdpm.member_roles;
delete from bdpm.members;
delete from auth.users;
SQL

echo "=== no service_role grants in the migration ==="
if grep -inE 'grant[^;]*service_role' "$MIGRATION"; then
  echo "bdpm grants nothing to service_role (session client only)" >&2
  exit 1
fi

echo "=== migration is re-runnable (apply a second time) ==="
psql_cmd -1 -f "$MIGRATION" >/tmp/redigma-bdpm-2.log 2>&1 || { tail -5 /tmp/redigma-bdpm-2.log >&2; echo "second apply failed" >&2; exit 1; }
EDGES="$(psql_cmd -tAc "select count(*) from bdpm_private.stage_edges;")"
CRITERIA="$(psql_cmd -tAc "select count(*) from bdpm.config_criteria;")"
if [[ "$EDGES" -ne 19 ]] || [[ "$CRITERIA" -ne 4 ]]; then
  echo "second apply changed seed rows: edges=$EDGES criteria=$CRITERIA" >&2
  exit 1
fi

echo "=== grants fail loudly when a Supabase role is missing ==="
if psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -c "alter role anon rename to anon_missing_test" -f "$MIGRATION" >/tmp/redigma-bdpm-3.log 2>&1; then
  echo "migration must fail when role anon is missing" >&2
  exit 1
fi
if ! grep -q "required role anon is missing" /tmp/redigma-bdpm-3.log; then
  tail -3 /tmp/redigma-bdpm-3.log >&2
  echo "expected 'required role anon is missing'" >&2
  exit 1
fi

echo "=== run behavior tests ==="
psql_cmd -1 -f "$TESTS"

echo "bdpm tracker tests passed"
