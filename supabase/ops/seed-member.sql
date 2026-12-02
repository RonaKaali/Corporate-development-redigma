-- Script: supabase/ops/seed-member.sql
-- Description: Seeds/upserts a member into bdpm.members and assigns roles in bdpm.member_roles.
-- Execution Policy: Must ONLY be run manually by DevOps on live DB after ACC approval.
-- WARNING: NEVER run this script via `supabase db push` or automated migration tools.
--
-- Fails (exit 3 under ON_ERROR_STOP) on missing email/name, unknown auth user, or bad role.
-- Usage:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v email=someone@x.com -v name='Riski Setiadi' [-v roles=bd,pm,atasan] -f supabase/ops/seed-member.sql

\set ON_ERROR_STOP on

\if :{?email}
\else
  \echo 'Error: Missing required variable "email".'
  \echo 'Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v email=someone@x.com -v name="Riski Setiadi" [-v roles=bd,pm,atasan] -f supabase/ops/seed-member.sql'
  DO $$ BEGIN RAISE EXCEPTION 'Missing required psql variable: email'; END $$;
\endif

\if :{?name}
\else
  \echo 'Error: Missing required variable "name".'
  \echo 'Usage: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v email=someone@x.com -v name="Riski Setiadi" [-v roles=bd,pm,atasan] -f supabase/ops/seed-member.sql'
  DO $$ BEGIN RAISE EXCEPTION 'Missing required psql variable: name'; END $$;
\endif

\if :{?roles}
\else
  \set roles 'bd,pm,atasan'
\endif

BEGIN;

SELECT set_config('bdpm_seed.email', :'email', true);
SELECT set_config('bdpm_seed.name', :'name', true);
SELECT set_config('bdpm_seed.roles', :'roles', true);

DO $$
DECLARE
  v_email text := trim(current_setting('bdpm_seed.email'));
  v_name text := trim(current_setting('bdpm_seed.name'));
  v_roles_raw text := current_setting('bdpm_seed.roles');
  v_roles_array text[];
  v_role text;
  v_user_id uuid;
  v_members_upserted int := 0;
  v_roles_inserted int := 0;
BEGIN
  IF v_email = '' THEN
    RAISE EXCEPTION 'Variable email cannot be empty';
  END IF;

  IF v_name = '' THEN
    RAISE EXCEPTION 'Variable name cannot be empty';
  END IF;

  -- Parse comma-separated roles into an array
  SELECT array_agg(trim(r))
  INTO v_roles_array
  FROM unnest(string_to_array(v_roles_raw, ',')) AS r
  WHERE trim(r) <> '';

  IF v_roles_array IS NULL OR array_length(v_roles_array, 1) = 0 THEN
    RAISE EXCEPTION 'At least one role must be provided';
  END IF;

  -- Validate each role
  FOREACH v_role IN ARRAY v_roles_array LOOP
    IF v_role NOT IN ('bd', 'pm', 'atasan') THEN
      RAISE EXCEPTION 'Invalid role "%". Each role must be one of: bd, pm, atasan', v_role;
    END IF;
  END LOOP;

  -- Look up auth user ID
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE lower(email) = lower(v_email);

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'no auth user with that email';
  END IF;

  -- Upsert into bdpm.members
  INSERT INTO bdpm.members (user_id, email, display_name)
  VALUES (v_user_id, v_email, v_name)
  ON CONFLICT (user_id) DO UPDATE
    SET email = EXCLUDED.email,
        display_name = EXCLUDED.display_name;

  GET DIAGNOSTICS v_members_upserted = ROW_COUNT;

  -- Insert member roles idempotently
  FOREACH v_role IN ARRAY v_roles_array LOOP
    INSERT INTO bdpm.member_roles (user_id, role)
    VALUES (v_user_id, v_role)
    ON CONFLICT DO NOTHING;

    IF FOUND THEN
      v_roles_inserted := v_roles_inserted + 1;
    END IF;
  END LOOP;

  RAISE NOTICE 'Member seeding completed successfully: user_id=%, members_affected=%, new_roles_inserted=% (total requested roles=%).',
    v_user_id, v_members_upserted, v_roles_inserted, array_length(v_roles_array, 1);
END $$;

COMMIT;
