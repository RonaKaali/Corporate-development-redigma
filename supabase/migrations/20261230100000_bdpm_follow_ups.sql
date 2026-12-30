-- Tindak lanjut rapat (tugas bernama dan bertenggat) serta menghentikan proyek atas usul stop.
-- Hanya menambah satu tabel dan dua fungsi baru di skema bdpm / bdpm_private.
-- Tabel lama, isinya, dan skema lain tidak diubah. Aman dijalankan ulang (idempotent).
-- Dijalankan manual setelah disetujui.

create table if not exists bdpm.follow_ups (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid references bdpm.ideas(id) on delete cascade,
  meeting_on date not null,
  title text not null check (pg_catalog.length(pg_catalog.btrim(title)) between 1 and 500),
  owner_id uuid not null references bdpm.members(user_id),
  due_on date not null,
  status text not null default 'terbuka' check (status in ('terbuka','selesai','batal')),
  done_on date,
  created_by uuid not null references bdpm.members(user_id),
  created_at timestamptz not null default pg_catalog.now()
);

create index if not exists follow_ups_idea_id_idx on bdpm.follow_ups (idea_id);
create index if not exists follow_ups_owner_status_idx on bdpm.follow_ups (owner_id, status);

-- Yang ditugasi hanya boleh menandai selesai / membuka lagi.
-- Mengubah isi, orang, tenggat, atau membatalkan hanya pembuat tugas dan atasan.
create or replace function bdpm_private.guard_follow_up()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if tg_op = 'UPDATE' and old.created_by is distinct from auth.uid() and not bdpm_private.has_role('atasan') then
    if new.title is distinct from old.title or new.owner_id is distinct from old.owner_id
       or new.due_on is distinct from old.due_on
       or ('batal' in (new.status, old.status) and new.status is distinct from old.status) then
      raise exception using errcode = '42501', message = 'hanya pembuat tugas atau atasan yang boleh mengubah isi tugas';
    end if;
  end if;
  if new.status <> 'selesai' then
    new.done_on := null;
  elsif tg_op = 'INSERT' or old.status <> 'selesai' then
    new.done_on := (pg_catalog.now() at time zone 'Asia/Jakarta')::date;
  else
    new.done_on := old.done_on;
  end if;
  return new;
end;
$$;

revoke all on function bdpm_private.guard_follow_up() from public;

create or replace trigger follow_ups_guard_trg
  before insert or update on bdpm.follow_ups
  for each row
  execute function bdpm_private.guard_follow_up();

alter table bdpm.follow_ups enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'bdpm' and tablename = 'follow_ups' and policyname = 'follow_ups_select') then
    create policy follow_ups_select on bdpm.follow_ups for select to authenticated using (bdpm_private.can_read());
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'bdpm' and tablename = 'follow_ups' and policyname = 'follow_ups_insert') then
    create policy follow_ups_insert on bdpm.follow_ups for insert to authenticated
      with check (
        created_by = (select auth.uid())
        and (bdpm_private.has_role('bd') or bdpm_private.has_role('pm') or bdpm_private.has_role('atasan'))
      );
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'bdpm' and tablename = 'follow_ups' and policyname = 'follow_ups_update') then
    create policy follow_ups_update on bdpm.follow_ups for update to authenticated
      using (bdpm_private.can_read() and (owner_id = (select auth.uid()) or created_by = (select auth.uid()) or bdpm_private.has_role('atasan')))
      with check (bdpm_private.can_read());
  end if;

  revoke all on bdpm.follow_ups from public, anon, authenticated;
  grant select on bdpm.follow_ups to authenticated;
  grant insert (idea_id, meeting_on, title, owner_id, due_on, created_by) on bdpm.follow_ups to authenticated;
  grant update (title, owner_id, due_on, status) on bdpm.follow_ups to authenticated;
end $$;

-- Atasan menyetujui usul stop: proyek berhenti dari tahap mana pun, tercatat di riwayat tahap.
create or replace function bdpm.stop_idea(p_idea_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_idea record;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_template text;
begin
  if auth.uid() is null or not bdpm_private.has_role('atasan') then
    raise exception using errcode = '42501', message = 'hanya atasan yang boleh menghentikan proyek';
  end if;
  if v_reason is null then
    raise exception using errcode = 'BD400', message = 'reason required';
  end if;
  select i.*, p.name as proposer_name, p.contact as proposer_contact into v_idea
  from bdpm.ideas i join bdpm.proposers p on p.id = i.proposer_id
  where i.id = p_idea_id
  for update of i;
  if not found then
    raise exception using errcode = 'P0002', message = 'proyek tidak ditemukan';
  end if;
  if v_idea.status <> 'aktif' then
    raise exception using errcode = 'BD409', message = 'proyek sudah tidak aktif', detail = v_idea.current_stage;
  end if;

  perform set_config('bdpm.transition', 'on', true);
  update bdpm.ideas set current_stage = 'tidak_dilanjutkan', status = 'tidak_dilanjutkan' where id = p_idea_id;
  perform set_config('bdpm.transition', 'off', true);

  insert into bdpm.stage_transitions (idea_id, from_stage, to_stage, decision, decider_id, decider_role, reason, criteria_snapshot)
  values (p_idea_id, v_idea.current_stage, 'tidak_dilanjutkan', 'no_go', auth.uid(), 'atasan', v_reason,
          jsonb_build_object('result', null, 'configVersion', 1));

  select value->>'template' into v_template from bdpm.config_feedback where key = 'default';
  insert into bdpm.rejection_notices (idea_id, recipient_name, recipient_contact, body)
  values (p_idea_id, v_idea.proposer_name, v_idea.proposer_contact,
          replace(replace(coalesce(v_template, ''), '{alasan}', v_reason), '{syarat}', '-'));
end;
$$;

revoke all on function bdpm.stop_idea(uuid, text) from public, anon;
grant execute on function bdpm.stop_idea(uuid, text) to authenticated;

notify pgrst, 'reload schema';
