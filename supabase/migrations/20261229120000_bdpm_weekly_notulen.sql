-- Arsip notulen rapat weekly yang bisa dibuka seluruh anggota tim.
-- Hanya menambah satu tabel baru di skema bdpm; tabel lama dan skema lain tidak disentuh.
-- Aman dijalankan ulang (idempotent). Dijalankan manual setelah disetujui.

create table if not exists bdpm.weekly_notulen (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  meeting_on date not null,
  markdown text not null check (pg_catalog.length(markdown) between 1 and 2000000),
  created_by uuid not null references bdpm.members(user_id),
  created_at timestamptz not null default pg_catalog.now()
);

create index if not exists weekly_notulen_meeting_on_idx on bdpm.weekly_notulen (meeting_on desc);

alter table bdpm.weekly_notulen enable row level security;

drop policy if exists weekly_notulen_select on bdpm.weekly_notulen;
create policy weekly_notulen_select on bdpm.weekly_notulen for select to authenticated using (bdpm_private.can_read());

drop policy if exists weekly_notulen_insert on bdpm.weekly_notulen;
create policy weekly_notulen_insert on bdpm.weekly_notulen for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (bdpm_private.has_role('bd') or bdpm_private.has_role('pm') or bdpm_private.has_role('atasan'))
  );

drop policy if exists weekly_notulen_delete on bdpm.weekly_notulen;
create policy weekly_notulen_delete on bdpm.weekly_notulen for delete to authenticated
  using ((created_by = (select auth.uid()) and bdpm_private.can_read()) or bdpm_private.has_role('atasan'));

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on bdpm.weekly_notulen from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on bdpm.weekly_notulen from authenticated;
    grant select, insert, delete on bdpm.weekly_notulen to authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';
