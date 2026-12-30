-- =====================================================================
-- SETUP SUPABASE KANTOR — Dashboard Corporate Development (schema bdpm)
-- Project: ktcaomyimlntsiipsxik (Supabase kantor / Redigma Super App)
--
-- Cara pakai: Supabase Dashboard → SQL Editor → New query → tempel SELURUH
-- isi file ini → Run. Aman dijalankan ulang (idempotent).
--
-- Hanya MEMBUAT schema baru `bdpm` dan `bdpm_private` beserta isinya.
-- Tidak mengubah schema lain (public, cortex, dsb) dan tidak mengubah tabel auth.
-- Setelah ini:
--   1. Settings → API (Data API) → Exposed schemas → TAMBAHKAN `bdpm`
--      (jangan hapus schema lain yang sudah ada di daftar itu!).
--   2. Jalankan supabase/setup/02_daftar_member.sql untuk mendaftarkan anggota tim.
-- =====================================================================

-- BD/PM Tracker phase 1 (job redigma-bdpm-tracker-rev1). New schemas only, no change to other schemas.
-- Apply to jccxekakcysnuwfybdle only after Zahid ACC. Never with service_role from the app.

create schema if not exists bdpm;
create schema if not exists bdpm_private;

comment on schema bdpm is 'BD/PM tracker exposed via Data API.';
comment on schema bdpm_private is 'Security-definer helpers for bdpm. Not exposed in the Data API.';

revoke all on schema bdpm_private from public;

create or replace function bdpm_private.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at = pg_catalog.now();
  return new;
end;
$$;

create table if not exists bdpm.members (
  user_id uuid primary key,
  email text not null check (pg_catalog.length(email) between 3 and 200),
  display_name text not null,
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.member_roles (
  user_id uuid not null references bdpm.members(user_id) on delete cascade,
  role text not null check (role in ('bd','pm','atasan')),
  primary key (user_id, role)
);

create table if not exists bdpm.proposers (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  name text not null check (pg_catalog.length(name) between 1 and 200),
  contact text not null check (pg_catalog.length(contact) between 1 and 200),
  organization text,
  notes text,
  created_by uuid not null,
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.ideas (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  title text not null check (pg_catalog.length(title) between 1 and 200),
  summary text not null default '',
  proposer_id uuid not null references bdpm.proposers(id),
  bd_id uuid not null references bdpm.members(user_id),
  pm_id uuid references bdpm.members(user_id),
  atasan_id uuid not null references bdpm.members(user_id),
  current_stage text not null default 'wawancara' check (current_stage in ('wawancara','saring','validasi_scqa','keputusan','dokumen_kejelasan','perencanaan','pelaksanaan','pemantauan','penutupan','selesai','tidak_dilanjutkan')),
  status text not null default 'aktif' check (status in ('aktif','tidak_dilanjutkan','selesai')),
  created_at timestamptz not null default pg_catalog.now(),
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.interviews (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  held_on date not null,
  interviewer_id uuid not null references bdpm.members(user_id),
  notes text not null default '',
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.scqa (
  idea_id uuid primary key references bdpm.ideas(id) on delete cascade,
  situation text,
  complication text,
  question text,
  answer text,
  updated_at timestamptz not null default pg_catalog.now(),
  updated_by uuid not null
);

create table if not exists bdpm.program_docs (
  idea_id uuid primary key references bdpm.ideas(id) on delete cascade,
  problem text,
  goal text,
  target_metrics text,
  scope_in text,
  scope_out text,
  cost_estimate_rp bigint check (cost_estimate_rp >= 0),
  benefit_estimate text,
  big_plan_flow text,
  big_plan_milestones text,
  big_plan_budget_rp bigint check (big_plan_budget_rp >= 0),
  updated_at timestamptz not null default pg_catalog.now(),
  updated_by uuid not null
);

create table if not exists bdpm.stage_transitions (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete restrict,
  from_stage text not null,
  to_stage text not null,
  decision text not null check (decision in ('go','no_go','escalate','return','close')),
  decider_id uuid not null,
  decider_role text not null check (decider_role in ('bd','pm','atasan')),
  reason text,
  criteria_snapshot jsonb not null default '{}',
  created_at timestamptz not null default pg_catalog.clock_timestamp()
);

create table if not exists bdpm.sprints (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  goal text not null default '',
  check (ends_on >= starts_on),
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.backlog_items (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  title text not null,
  description text,
  sprint_id uuid references bdpm.sprints(id) on delete set null,
  position integer not null default 0,
  status text not null default 'backlog' check (status in ('backlog','sprint','selesai')),
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.tasks (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  backlog_item_id uuid references bdpm.backlog_items(id) on delete set null,
  title text not null,
  pic_user_id uuid references bdpm.members(user_id),
  due_on date,
  status text not null default 'belum' check (status in ('belum','jalan','selesai')),
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.risks (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  description text not null,
  impact text not null check (impact in ('rendah','sedang','tinggi')),
  mitigation text not null default '',
  status text not null default 'baru' check (status in ('terbuka','baru','tertutup')),
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.weekly_reports (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  week_start date not null,
  done text not null default '',
  next text not null default '',
  blockers text not null default '',
  demoable text not null default '',
  author_id uuid not null,
  created_at timestamptz not null default pg_catalog.now(),
  unique (idea_id, week_start),
  check (extract(isodow from week_start) = 1)
);

create table if not exists bdpm.cost_entries (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  kind text not null check (kind in ('rencana','realisasi')),
  amount_rp bigint not null check (amount_rp >= 0),
  period date not null,
  note text,
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.scope_changes (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  proposal text not null,
  reason text not null,
  schedule_impact_days integer not null default 0,
  cost_impact_rp bigint not null default 0,
  status text not null default 'diajukan' check (status in ('diajukan','disetujui','ditolak')),
  proposed_by uuid not null,
  decided_by uuid,
  decision_note text,
  decided_at timestamptz,
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.escalations (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete cascade,
  question text not null,
  requested_by uuid not null,
  assignee_id uuid not null,
  status text not null default 'terbuka' check (status in ('terbuka','diputus')),
  decision text,
  decided_at timestamptz,
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.rag_states (
  idea_id uuid primary key references bdpm.ideas(id) on delete cascade,
  override_color text check (override_color is null or override_color in ('hijau','kuning','merah')),
  override_reason text,
  check (override_color is null or (override_reason is not null and pg_catalog.length(pg_catalog.btrim(override_reason)) > 0)),
  updated_by uuid not null,
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.closings (
  idea_id uuid primary key references bdpm.ideas(id) on delete cascade,
  handover_notes text,
  final_test_result text,
  target_vs_actual text,
  lessons text,
  mentoring_plan text,
  mentoring_pic_id uuid references bdpm.members(user_id),
  prepared_by uuid,
  signed_off_by uuid,
  signed_off_at timestamptz,
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.rejection_notices (
  id uuid primary key default pg_catalog.gen_random_uuid(),
  idea_id uuid not null references bdpm.ideas(id) on delete restrict,
  recipient_name text not null,
  recipient_contact text not null,
  body text not null,
  channel text not null default 'dicatat' check (channel = 'dicatat'),
  created_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.config_criteria (
  key text primary key check (key in ('scqa_complete','t3_go','t4_go','closing_signed')),
  value jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.config_rag (
  key text primary key check (pg_catalog.length(key) between 1 and 60),
  value jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.config_approval (
  key text primary key check (pg_catalog.length(key) between 1 and 60),
  value jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.config_closing (
  key text primary key check (pg_catalog.length(key) between 1 and 60),
  value jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.config_feedback (
  key text primary key check (pg_catalog.length(key) between 1 and 60),
  value jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default pg_catalog.now()
);

create table if not exists bdpm.config_kpi (
  key text primary key check (pg_catalog.length(key) between 1 and 60),
  value jsonb not null,
  version integer not null default 1,
  updated_at timestamptz not null default pg_catalog.now()
);

create or replace view bdpm.monthly_cost
with (security_invoker = true)
as
select
  pg_catalog.to_char(period, 'YYYY-MM') as month,
  coalesce(sum(amount_rp) filter (where kind = 'rencana'), 0)::bigint as planned_rp,
  coalesce(sum(amount_rp) filter (where kind = 'realisasi'), 0)::bigint as actual_rp
from bdpm.cost_entries
group by 1;

create or replace function bdpm_private.is_member()
returns boolean
language plpgsql
stable
security definer
set search_path = bdpm, pg_catalog
as $$
begin
  return exists (
    select 1
    from bdpm.members
    where user_id = auth.uid()
  );
end;
$$;

create or replace function bdpm_private.has_role(p_role text)
returns boolean
language plpgsql
stable
security definer
set search_path = bdpm, pg_catalog
as $$
begin
  return exists (
    select 1
    from bdpm.member_roles
    where user_id = auth.uid() and role = p_role
  );
end;
$$;

create or replace function bdpm_private.can_read()
returns boolean
language plpgsql
stable
security definer
set search_path = bdpm, pg_catalog
as $$
begin
  return bdpm_private.is_member();
end;
$$;

create or replace function bdpm_private.is_assigned(p_idea uuid, p_role text)
returns boolean
language plpgsql
stable
security definer
set search_path = bdpm, pg_catalog
as $$
begin
  if not bdpm_private.has_role(p_role) then
    return false;
  end if;
  return exists (
    select 1
    from bdpm.ideas
    where id = p_idea
      and (
        (p_role = 'bd' and bd_id = auth.uid()) or
        (p_role = 'pm' and pm_id = auth.uid()) or
        (p_role = 'atasan' and atasan_id = auth.uid())
      )
  );
end;
$$;

create or replace function bdpm_private.idea_stage_in(p_idea uuid, p_stages text[])
returns boolean
language plpgsql
stable
security definer
set search_path = bdpm, pg_catalog
as $$
begin
  return exists (
    select 1
    from bdpm.ideas
    where id = p_idea
      and current_stage = any(p_stages)
  );
end;
$$;

create or replace function bdpm_private.guard_closing()
returns trigger
language plpgsql
security definer
set search_path = bdpm, pg_catalog
as $$
begin
  if tg_op = 'UPDATE' and old.signed_off_by is not null then
    if (new.handover_notes is distinct from old.handover_notes) or
       (new.final_test_result is distinct from old.final_test_result) or
       (new.target_vs_actual is distinct from old.target_vs_actual) or
       (new.lessons is distinct from old.lessons) or
       (new.mentoring_plan is distinct from old.mentoring_plan) or
       (new.mentoring_pic_id is distinct from old.mentoring_pic_id) or
       (new.prepared_by is distinct from old.prepared_by) or
       (new.signed_off_by is distinct from old.signed_off_by) or
       (new.signed_off_at is distinct from old.signed_off_at) then
      raise exception 'closing already signed';
    end if;
    return new;
  end if;

  if (tg_op = 'INSERT' and new.signed_off_by is not null) or
     (tg_op = 'UPDATE' and new.signed_off_by is distinct from old.signed_off_by and new.signed_off_by is not null) then
    if new.signed_off_by <> auth.uid() or not bdpm_private.is_assigned(new.idea_id, 'atasan') then
      raise exception 'unauthorized to sign off closing';
    end if;
    new.signed_off_at = pg_catalog.now();
  else
    if tg_op = 'UPDATE' then
      new.signed_off_at = old.signed_off_at;
      new.signed_off_by = old.signed_off_by;
    end if;
  end if;

  return new;
end;
$$;

create index if not exists ideas_current_stage_idx on bdpm.ideas (current_stage);
create index if not exists ideas_status_idx on bdpm.ideas (status);
create index if not exists interviews_idea_id_idx on bdpm.interviews (idea_id);
create index if not exists stage_transitions_idea_id_created_at_idx on bdpm.stage_transitions (idea_id, created_at);
create index if not exists sprints_idea_id_idx on bdpm.sprints (idea_id);
create index if not exists backlog_items_idea_id_idx on bdpm.backlog_items (idea_id);
create index if not exists tasks_idea_id_idx on bdpm.tasks (idea_id);
create index if not exists risks_idea_id_idx on bdpm.risks (idea_id);
create index if not exists weekly_reports_idea_id_idx on bdpm.weekly_reports (idea_id);
create index if not exists cost_entries_idea_id_idx on bdpm.cost_entries (idea_id);
create index if not exists scope_changes_idea_id_idx on bdpm.scope_changes (idea_id);
create index if not exists escalations_idea_id_idx on bdpm.escalations (idea_id);
create index if not exists rejection_notices_idea_id_idx on bdpm.rejection_notices (idea_id);

drop trigger if exists ideas_updated_at_trg on bdpm.ideas;
create trigger ideas_updated_at_trg
  before update on bdpm.ideas
  for each row
  execute function bdpm_private.set_updated_at();

drop trigger if exists scqa_updated_at_trg on bdpm.scqa;
create trigger scqa_updated_at_trg
  before update on bdpm.scqa
  for each row
  execute function bdpm_private.set_updated_at();

drop trigger if exists program_docs_updated_at_trg on bdpm.program_docs;
create trigger program_docs_updated_at_trg
  before update on bdpm.program_docs
  for each row
  execute function bdpm_private.set_updated_at();

drop trigger if exists rag_states_updated_at_trg on bdpm.rag_states;
create trigger rag_states_updated_at_trg
  before update on bdpm.rag_states
  for each row
  execute function bdpm_private.set_updated_at();

drop trigger if exists closings_updated_at_trg on bdpm.closings;
create trigger closings_updated_at_trg
  before update on bdpm.closings
  for each row
  execute function bdpm_private.set_updated_at();

drop trigger if exists closings_guard_trg on bdpm.closings;
create trigger closings_guard_trg
  before insert or update on bdpm.closings
  for each row
  execute function bdpm_private.guard_closing();

alter table bdpm.members enable row level security;
alter table bdpm.member_roles enable row level security;
alter table bdpm.proposers enable row level security;
alter table bdpm.ideas enable row level security;
alter table bdpm.interviews enable row level security;
alter table bdpm.scqa enable row level security;
alter table bdpm.program_docs enable row level security;
alter table bdpm.stage_transitions enable row level security;
alter table bdpm.sprints enable row level security;
alter table bdpm.backlog_items enable row level security;
alter table bdpm.tasks enable row level security;
alter table bdpm.risks enable row level security;
alter table bdpm.weekly_reports enable row level security;
alter table bdpm.cost_entries enable row level security;
alter table bdpm.scope_changes enable row level security;
alter table bdpm.escalations enable row level security;
alter table bdpm.rag_states enable row level security;
alter table bdpm.closings enable row level security;
alter table bdpm.rejection_notices enable row level security;
alter table bdpm.config_criteria enable row level security;
alter table bdpm.config_rag enable row level security;
alter table bdpm.config_approval enable row level security;
alter table bdpm.config_closing enable row level security;
alter table bdpm.config_feedback enable row level security;
alter table bdpm.config_kpi enable row level security;

drop policy if exists members_select on bdpm.members;
create policy members_select on bdpm.members for select to authenticated using (bdpm_private.can_read());
drop policy if exists member_roles_select on bdpm.member_roles;
create policy member_roles_select on bdpm.member_roles for select to authenticated using (bdpm_private.can_read());

drop policy if exists proposers_select on bdpm.proposers;
create policy proposers_select on bdpm.proposers for select to authenticated using (bdpm_private.can_read());
drop policy if exists proposers_insert on bdpm.proposers;
create policy proposers_insert on bdpm.proposers for insert to authenticated with check (bdpm_private.has_role('bd') and created_by = (select auth.uid()));
drop policy if exists proposers_update on bdpm.proposers;
create policy proposers_update on bdpm.proposers for update to authenticated using (bdpm_private.has_role('bd')) with check (bdpm_private.has_role('bd'));

drop policy if exists ideas_select on bdpm.ideas;
create policy ideas_select on bdpm.ideas for select to authenticated using (bdpm_private.can_read());
drop policy if exists ideas_insert on bdpm.ideas;
create policy ideas_insert on bdpm.ideas for insert to authenticated with check (bdpm_private.has_role('bd') and bd_id = (select auth.uid()) and current_stage = 'wawancara' and status = 'aktif');
drop policy if exists ideas_update on bdpm.ideas;
create policy ideas_update on bdpm.ideas for update to authenticated using (bdpm_private.is_assigned(id, 'bd') or bdpm_private.is_assigned(id, 'atasan')) with check ((bdpm_private.is_assigned(id, 'bd') or bdpm_private.is_assigned(id, 'atasan')) and status = 'aktif');

drop policy if exists interviews_select on bdpm.interviews;
create policy interviews_select on bdpm.interviews for select to authenticated using (bdpm_private.can_read());
drop policy if exists interviews_insert on bdpm.interviews;
create policy interviews_insert on bdpm.interviews for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'bd') and bdpm_private.idea_stage_in(idea_id, array['wawancara','saring']));
drop policy if exists interviews_update on bdpm.interviews;
create policy interviews_update on bdpm.interviews for update to authenticated using (bdpm_private.is_assigned(idea_id, 'bd') and bdpm_private.idea_stage_in(idea_id, array['wawancara','saring'])) with check (bdpm_private.is_assigned(idea_id, 'bd') and bdpm_private.idea_stage_in(idea_id, array['wawancara','saring']));

drop policy if exists scqa_select on bdpm.scqa;
create policy scqa_select on bdpm.scqa for select to authenticated using (bdpm_private.can_read());
drop policy if exists scqa_insert on bdpm.scqa;
create policy scqa_insert on bdpm.scqa for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'bd') and bdpm_private.idea_stage_in(idea_id, array['validasi_scqa','keputusan']) and updated_by = (select auth.uid()));
drop policy if exists scqa_update on bdpm.scqa;
create policy scqa_update on bdpm.scqa for update to authenticated using (bdpm_private.is_assigned(idea_id, 'bd') and bdpm_private.idea_stage_in(idea_id, array['validasi_scqa','keputusan'])) with check (bdpm_private.is_assigned(idea_id, 'bd') and bdpm_private.idea_stage_in(idea_id, array['validasi_scqa','keputusan']) and updated_by = (select auth.uid()));

drop policy if exists program_docs_select on bdpm.program_docs;
create policy program_docs_select on bdpm.program_docs for select to authenticated using (bdpm_private.can_read());
drop policy if exists program_docs_insert on bdpm.program_docs;
create policy program_docs_insert on bdpm.program_docs for insert to authenticated with check ((bdpm_private.is_assigned(idea_id, 'bd') or bdpm_private.is_assigned(idea_id, 'pm')) and bdpm_private.idea_stage_in(idea_id, array['validasi_scqa','keputusan','dokumen_kejelasan']) and updated_by = (select auth.uid()));
drop policy if exists program_docs_update on bdpm.program_docs;
create policy program_docs_update on bdpm.program_docs for update to authenticated using ((bdpm_private.is_assigned(idea_id, 'bd') or bdpm_private.is_assigned(idea_id, 'pm')) and bdpm_private.idea_stage_in(idea_id, array['validasi_scqa','keputusan','dokumen_kejelasan'])) with check ((bdpm_private.is_assigned(idea_id, 'bd') or bdpm_private.is_assigned(idea_id, 'pm')) and bdpm_private.idea_stage_in(idea_id, array['validasi_scqa','keputusan','dokumen_kejelasan']) and updated_by = (select auth.uid()));

drop policy if exists sprints_select on bdpm.sprints;
create policy sprints_select on bdpm.sprints for select to authenticated using (bdpm_private.can_read());
drop policy if exists sprints_insert on bdpm.sprints;
create policy sprints_insert on bdpm.sprints for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists sprints_update on bdpm.sprints;
create policy sprints_update on bdpm.sprints for update to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists sprints_delete on bdpm.sprints;
create policy sprints_delete on bdpm.sprints for delete to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));

drop policy if exists backlog_items_select on bdpm.backlog_items;
create policy backlog_items_select on bdpm.backlog_items for select to authenticated using (bdpm_private.can_read());
drop policy if exists backlog_items_insert on bdpm.backlog_items;
create policy backlog_items_insert on bdpm.backlog_items for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists backlog_items_update on bdpm.backlog_items;
create policy backlog_items_update on bdpm.backlog_items for update to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists backlog_items_delete on bdpm.backlog_items;
create policy backlog_items_delete on bdpm.backlog_items for delete to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));

drop policy if exists tasks_select on bdpm.tasks;
create policy tasks_select on bdpm.tasks for select to authenticated using (bdpm_private.can_read());
drop policy if exists tasks_insert on bdpm.tasks;
create policy tasks_insert on bdpm.tasks for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists tasks_update on bdpm.tasks;
create policy tasks_update on bdpm.tasks for update to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists tasks_delete on bdpm.tasks;
create policy tasks_delete on bdpm.tasks for delete to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));

drop policy if exists risks_select on bdpm.risks;
create policy risks_select on bdpm.risks for select to authenticated using (bdpm_private.can_read());
drop policy if exists risks_insert on bdpm.risks;
create policy risks_insert on bdpm.risks for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists risks_update on bdpm.risks;
create policy risks_update on bdpm.risks for update to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists risks_delete on bdpm.risks;
create policy risks_delete on bdpm.risks for delete to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));

drop policy if exists cost_entries_select on bdpm.cost_entries;
create policy cost_entries_select on bdpm.cost_entries for select to authenticated using (bdpm_private.can_read());
drop policy if exists cost_entries_insert on bdpm.cost_entries;
create policy cost_entries_insert on bdpm.cost_entries for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists cost_entries_update on bdpm.cost_entries;
create policy cost_entries_update on bdpm.cost_entries for update to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));
drop policy if exists cost_entries_delete on bdpm.cost_entries;
create policy cost_entries_delete on bdpm.cost_entries for delete to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));

drop policy if exists weekly_reports_select on bdpm.weekly_reports;
create policy weekly_reports_select on bdpm.weekly_reports for select to authenticated using (bdpm_private.can_read());
drop policy if exists weekly_reports_insert on bdpm.weekly_reports;
create policy weekly_reports_insert on bdpm.weekly_reports for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']) and author_id = (select auth.uid()));
drop policy if exists weekly_reports_update on bdpm.weekly_reports;
create policy weekly_reports_update on bdpm.weekly_reports for update to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']) and author_id = (select auth.uid()));

drop policy if exists rag_states_select on bdpm.rag_states;
create policy rag_states_select on bdpm.rag_states for select to authenticated using (bdpm_private.can_read());
drop policy if exists rag_states_insert on bdpm.rag_states;
create policy rag_states_insert on bdpm.rag_states for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']) and updated_by = (select auth.uid()));
drop policy if exists rag_states_update on bdpm.rag_states;
create policy rag_states_update on bdpm.rag_states for update to authenticated using (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']) and updated_by = (select auth.uid()));

drop policy if exists scope_changes_select on bdpm.scope_changes;
create policy scope_changes_select on bdpm.scope_changes for select to authenticated using (bdpm_private.can_read());
drop policy if exists scope_changes_insert on bdpm.scope_changes;
create policy scope_changes_insert on bdpm.scope_changes for insert to authenticated with check (bdpm_private.is_assigned(idea_id, 'pm') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']) and proposed_by = (select auth.uid()) and status = 'diajukan' and status = 'diajukan' and decided_by is null and decided_at is null);
drop policy if exists scope_changes_update on bdpm.scope_changes;
create policy scope_changes_update on bdpm.scope_changes for update to authenticated using (status = 'diajukan' and bdpm_private.is_assigned(idea_id, 'atasan') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (bdpm_private.is_assigned(idea_id, 'atasan') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']) and decided_by = (select auth.uid()));

drop policy if exists escalations_select on bdpm.escalations;
create policy escalations_select on bdpm.escalations for select to authenticated using (bdpm_private.can_read());
-- Escalations are created only by bdpm.apply_transition (decision escalate), so the stage_transitions audit row is never skipped.
drop policy if exists escalations_insert on bdpm.escalations;
drop policy if exists escalations_update on bdpm.escalations;
create policy escalations_update on bdpm.escalations for update to authenticated using (status = 'terbuka' and assignee_id = (select auth.uid()) and bdpm_private.has_role('atasan') and bdpm_private.is_assigned(idea_id, 'atasan') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan'])) with check (assignee_id = (select auth.uid()) and bdpm_private.has_role('atasan') and bdpm_private.is_assigned(idea_id, 'atasan') and bdpm_private.idea_stage_in(idea_id, array['perencanaan','pelaksanaan','pemantauan','penutupan']));

drop policy if exists closings_select on bdpm.closings;
create policy closings_select on bdpm.closings for select to authenticated using (bdpm_private.can_read());
drop policy if exists closings_insert on bdpm.closings;
create policy closings_insert on bdpm.closings for insert to authenticated with check ((bdpm_private.is_assigned(idea_id, 'pm') or bdpm_private.is_assigned(idea_id, 'atasan')) and bdpm_private.idea_stage_in(idea_id, array['penutupan']));
drop policy if exists closings_update on bdpm.closings;
create policy closings_update on bdpm.closings for update to authenticated using ((bdpm_private.is_assigned(idea_id, 'pm') or bdpm_private.is_assigned(idea_id, 'atasan')) and bdpm_private.idea_stage_in(idea_id, array['penutupan'])) with check ((bdpm_private.is_assigned(idea_id, 'pm') or bdpm_private.is_assigned(idea_id, 'atasan')) and bdpm_private.idea_stage_in(idea_id, array['penutupan']));

drop policy if exists stage_transitions_select on bdpm.stage_transitions;
create policy stage_transitions_select on bdpm.stage_transitions for select to authenticated using (bdpm_private.can_read());
drop policy if exists rejection_notices_select on bdpm.rejection_notices;
create policy rejection_notices_select on bdpm.rejection_notices for select to authenticated using (bdpm_private.can_read());

drop policy if exists config_criteria_select on bdpm.config_criteria;
create policy config_criteria_select on bdpm.config_criteria for select to authenticated using (bdpm_private.can_read());
drop policy if exists config_rag_select on bdpm.config_rag;
create policy config_rag_select on bdpm.config_rag for select to authenticated using (bdpm_private.can_read());
drop policy if exists config_approval_select on bdpm.config_approval;
create policy config_approval_select on bdpm.config_approval for select to authenticated using (bdpm_private.can_read());
drop policy if exists config_closing_select on bdpm.config_closing;
create policy config_closing_select on bdpm.config_closing for select to authenticated using (bdpm_private.can_read());
drop policy if exists config_feedback_select on bdpm.config_feedback;
create policy config_feedback_select on bdpm.config_feedback for select to authenticated using (bdpm_private.can_read());
drop policy if exists config_kpi_select on bdpm.config_kpi;
create policy config_kpi_select on bdpm.config_kpi for select to authenticated using (bdpm_private.can_read());

-- Grants. Fail loudly if a Supabase API role is missing (no silent skip).
-- anon and service_role get nothing in bdpm / bdpm_private: the app uses the session client only.
do $$
begin
  if to_regrole('anon') is null then
    raise exception 'required role anon is missing';
  end if;
  if to_regrole('authenticated') is null then
    raise exception 'required role authenticated is missing';
  end if;

  revoke all on schema bdpm, bdpm_private from anon;
  revoke all on all tables in schema bdpm from anon;
  revoke all on all sequences in schema bdpm from anon;
  revoke all on all functions in schema bdpm from anon;
  revoke all on all tables in schema bdpm_private from anon;
  revoke all on all functions in schema bdpm_private from anon;
  if to_regrole('service_role') is not null then
    revoke all on schema bdpm, bdpm_private from service_role;
    revoke all on all tables in schema bdpm from service_role;
    revoke all on all sequences in schema bdpm from service_role;
    revoke all on all functions in schema bdpm from service_role;
    revoke all on all tables in schema bdpm_private from service_role;
    revoke all on all functions in schema bdpm_private from service_role;
  end if;

  grant usage on schema bdpm, bdpm_private to authenticated;
  grant select on all tables in schema bdpm to authenticated;
  grant insert, update on bdpm.proposers, bdpm.ideas, bdpm.interviews, bdpm.scqa, bdpm.program_docs, bdpm.weekly_reports, bdpm.rag_states, bdpm.closings to authenticated;
  grant insert, update, delete on bdpm.sprints, bdpm.backlog_items, bdpm.tasks, bdpm.risks, bdpm.cost_entries to authenticated;
  -- scope_changes / escalations: column grants only, so idea_id and the proposal text can never be rewritten.
  revoke insert, update on bdpm.scope_changes, bdpm.escalations from authenticated;
  grant insert (idea_id, proposal, reason, schedule_impact_days, cost_impact_rp, proposed_by, status) on bdpm.scope_changes to authenticated;
  grant update (status, decided_by, decision_note, decided_at) on bdpm.scope_changes to authenticated;
  grant update (status, decision, decided_at) on bdpm.escalations to authenticated;
  grant execute on function bdpm_private.is_member, bdpm_private.has_role, bdpm_private.can_read, bdpm_private.is_assigned, bdpm_private.idea_stage_in to authenticated;
end $$;

insert into bdpm.config_criteria (key, value, version) values
  ('scqa_complete', '{"fields":["scqa.situation","scqa.complication","scqa.question","scqa.answer"],"guidance":"SCQA lengkap sebelum diajukan ke keputusan.","deciderRole":"bd"}'::jsonb, 1),
  ('t3_go', '{"fields":["scqa.situation","scqa.complication","scqa.question","scqa.answer","program_doc.target_metrics","program_doc.scope_in","program_doc.scope_out","program_doc.cost_estimate_rp","program_doc.benefit_estimate"],"guidance":"T3 lanjut jika SCQA lengkap, target angka ada, lingkup in/out ada, perkiraan biaya dan manfaat ada.","deciderRole":"atasan"}'::jsonb, 1),
  ('t4_go', '{"fields":["program_doc.problem","program_doc.goal","program_doc.target_metrics","program_doc.scope_in","program_doc.scope_out","program_doc.cost_estimate_rp","program_doc.benefit_estimate","program_doc.big_plan_flow","program_doc.big_plan_milestones","program_doc.big_plan_budget_rp","idea.pm_id"],"guidance":"T4 lengkap jika dokumen kejelasan terisi dan PM ditunjuk.","deciderRole":"bd"}'::jsonb, 1),
  ('closing_signed', '{"fields":["closing.handover_notes","closing.final_test_result","closing.target_vs_actual","closing.lessons","closing.mentoring_plan","closing.mentoring_pic_id","closing.prepared_by","closing.signed_off_by"],"guidance":"Checklist penutupan lengkap dan sudah ditandatangani atasan.","deciderRole":"atasan"}'::jsonb, 1)
on conflict (key) do nothing;

insert into bdpm.config_rag (key, value, version) values
  ('default', '{"hijau":{"maxLateDays":7,"maxCostPct":100},"kuning":{"maxLateDays":14,"maxCostPct":110},"openEscalationIsRed":true}'::jsonb, 1)
on conflict (key) do nothing;

insert into bdpm.config_approval (key, value, version) values
  ('default', '{"scopeChange":{"proposerRole":"pm","approverRole":"atasan"},"budgetIncrease":{"proposerRole":"pm","approverRole":"atasan","alwaysNeedsApproval":true}}'::jsonb, 1)
on conflict (key) do nothing;

insert into bdpm.config_closing (key, value, version) values
  ('default', '{"preparerRole":"pm","signerRole":"atasan","defaultMentoringPic":"assigned_pm"}'::jsonb, 1)
on conflict (key) do nothing;

insert into bdpm.config_feedback (key, value, version) values
  ('default', '{"template":"Terima kasih, ide belum dilanjutkan karena {alasan}. Bisa diajukan ulang setelah {syarat}.","requiredFields":["reason"]}'::jsonb, 1)
on conflict (key) do nothing;

insert into bdpm.config_kpi (key, value, version) values
  ('bd', '{"items":[{"key":"ide_masuk","label":"Ide masuk","formula":"count(ideas)"},{"key":"lolos_t1","label":"Lolos T1","formula":"count(transitions from wawancara decision go)"},{"key":"lolos_t3","label":"Lolos T3","formula":"count(transitions from keputusan decision go)"},{"key":"lama_sampai_t4","label":"Lama sampai T4","formula":"avg(days created_at to transition from dokumen_kejelasan go)"}]}'::jsonb, 1),
  ('pm', '{"items":[{"key":"tutup_tepat_waktu","label":"Tutup tepat waktu","formula":"share selesai with lateDays<=0"},{"key":"tutup_sesuai_anggaran","label":"Tutup sesuai anggaran","formula":"share selesai with costPct<=100"},{"key":"jumlah_merah","label":"Jumlah proyek merah","formula":"count(rag effective merah)"},{"key":"ketepatan_laporan","label":"Ketepatan laporan mingguan","formula":"share weeks with weekly_report"}]}'::jsonb, 1)
on conflict (key) do nothing;

create table if not exists bdpm_private.stage_edges (
  from_stage text not null,
  decision text not null,
  to_stage text not null,
  role text not null,
  gate text null,
  checks_criteria boolean not null default false,
  needs_reason boolean not null default false,
  primary key (from_stage, decision, to_stage)
);

insert into bdpm_private.stage_edges (from_stage, decision, to_stage, role, gate, checks_criteria, needs_reason) values
  ('wawancara', 'go', 'saring', 'bd', null, false, false),
  ('wawancara', 'no_go', 'tidak_dilanjutkan', 'bd', null, false, true),
  ('saring', 'go', 'validasi_scqa', 'bd', null, false, false),
  ('saring', 'no_go', 'tidak_dilanjutkan', 'bd', null, false, true),
  ('validasi_scqa', 'go', 'keputusan', 'bd', 'scqa_complete', true, false),
  ('validasi_scqa', 'no_go', 'tidak_dilanjutkan', 'bd', 'scqa_complete', false, true),
  ('keputusan', 'go', 'dokumen_kejelasan', 'atasan', 't3_go', true, false),
  ('keputusan', 'no_go', 'tidak_dilanjutkan', 'atasan', 't3_go', false, true),
  ('keputusan', 'return', 'validasi_scqa', 'atasan', 't3_go', false, true),
  ('dokumen_kejelasan', 'go', 'perencanaan', 'bd', 't4_go', true, false),
  ('dokumen_kejelasan', 'return', 'keputusan', 'bd', 't4_go', false, true),
  ('perencanaan', 'go', 'pelaksanaan', 'pm', null, false, false),
  ('pelaksanaan', 'go', 'pemantauan', 'pm', null, false, false),
  ('pelaksanaan', 'escalate', 'pelaksanaan', 'pm', null, false, true),
  ('pemantauan', 'escalate', 'pemantauan', 'pm', null, false, true),
  ('pemantauan', 'return', 'pelaksanaan', 'pm', null, false, true),
  ('pemantauan', 'close', 'penutupan', 'pm', null, false, false),
  ('penutupan', 'return', 'pemantauan', 'atasan', 'closing_signed', false, true),
  ('penutupan', 'close', 'selesai', 'atasan', 'closing_signed', true, false)
on conflict do nothing;

create or replace function bdpm_private.criteria_missing(p_idea uuid, p_key text)
returns text[]
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_fields jsonb;
  v_field text;
  v_prefix text;
  v_col text;
  v_tbl text;
  v_keycol text;
  v_sql text;
  v_val text;
  v_missing text[] := '{}';
  v_exists boolean;
begin
  select value->'fields' into v_fields
  from bdpm.config_criteria
  where key = p_key;

  if not found or v_fields is null then
    raise exception using message = format('config criteria key %s not found', p_key);
  end if;

  for v_field in select jsonb_array_elements_text(v_fields)
  loop
    v_prefix := split_part(v_field, '.', 1);
    v_col := split_part(v_field, '.', 2);

    if v_prefix = 'scqa' then
      v_tbl := 'scqa';
      v_keycol := 'idea_id';
    elsif v_prefix = 'program_doc' then
      v_tbl := 'program_docs';
      v_keycol := 'idea_id';
    elsif v_prefix = 'closing' then
      v_tbl := 'closings';
      v_keycol := 'idea_id';
    elsif v_prefix = 'idea' then
      v_tbl := 'ideas';
      v_keycol := 'id';
    else
      raise exception using message = format('unknown criteria prefix %s', v_prefix);
    end if;

    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'bdpm'
        and table_name = v_tbl
        and column_name = v_col
    ) into v_exists;

    if not v_exists then
      raise exception using message = format('unknown criteria field %s', v_field);
    end if;

    v_sql := format('select %I::text from bdpm.%I where %I = $1', v_col, v_tbl, v_keycol);
    execute v_sql into v_val using p_idea;

    if v_val is null or btrim(v_val) = '' then
      v_missing := array_append(v_missing, v_field);
    end if;
  end loop;

  return v_missing;
end;
$$;

create or replace function bdpm.apply_transition(
  p_idea_id uuid,
  p_decision text,
  p_to_stage text,
  p_expected_from text,
  p_reason text default null,
  p_resubmit text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog
as $$
declare
  v_uid uuid;
  v_idea record;
  v_edge record;
  v_effective_role text;
  v_has_role boolean;
  v_assigned boolean;
  v_reason text;
  v_ver integer;
  v_missing text[];
  v_snapshot jsonb;
  v_tid uuid;
  v_rid uuid := null;
  v_eid uuid := null;
  v_template text;
  v_body text;
  v_proposer record;
  v_decider_role text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception using errcode = '42501', message = 'not authenticated';
  end if;

  select * into v_idea
  from bdpm.ideas
  where id = p_idea_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'idea not found';
  end if;

  if v_idea.current_stage <> p_expected_from then
    raise exception using errcode = 'BD409', message = 'expected stage mismatch', detail = v_idea.current_stage;
  end if;

  select * into v_edge
  from bdpm_private.stage_edges
  where from_stage = v_idea.current_stage
    and decision = p_decision
    and to_stage = p_to_stage;

  if not found or v_idea.status <> 'aktif' then
    raise exception using errcode = 'BD422', message = 'illegal transition';
  end if;

  if v_edge.gate is null then
    v_effective_role := v_edge.role;
  else
    select value->>'deciderRole' into v_effective_role
    from bdpm.config_criteria
    where key = v_edge.gate;

    if v_effective_role is null then
      v_effective_role := v_edge.role;
    end if;
  end if;

  select exists (
    select 1 from bdpm.member_roles
    where user_id = v_uid and role = v_effective_role
  ) into v_has_role;

  v_assigned := case v_effective_role
    when 'bd' then v_idea.bd_id = v_uid
    when 'pm' then v_idea.pm_id = v_uid
    when 'atasan' then v_idea.atasan_id = v_uid
    else false
  end;

  if not v_has_role or not v_assigned then
    raise exception using errcode = 'BD403', message = 'forbidden: caller lacks effective role or is not assigned';
  end if;

  v_reason := nullif(btrim(coalesce(p_reason, '')), '');
  if v_edge.needs_reason and v_reason is null then
    raise exception using errcode = 'BD400', message = 'reason required';
  end if;

  select coalesce(
    (select version from bdpm.config_criteria where key = v_edge.gate),
    (select max(version) from bdpm.config_criteria),
    1
  ) into v_ver;

  if v_edge.checks_criteria then
    v_missing := bdpm_private.criteria_missing(v_idea.id, v_edge.gate);
    if cardinality(v_missing) > 0 then
      raise exception using errcode = 'BD423', message = 'criteria unmet', detail = array_to_string(v_missing, ',');
    end if;
    v_snapshot := jsonb_build_object(
      'result', jsonb_build_object(
        'key', v_edge.gate,
        'ok', true,
        'missing', '[]'::jsonb,
        'configVersion', v_ver
      ),
      'configVersion', v_ver
    );
  else
    v_snapshot := jsonb_build_object('result', null, 'configVersion', v_ver);
  end if;

  perform set_config('bdpm.transition', 'on', true);
  update bdpm.ideas
  set current_stage = p_to_stage,
      status = case p_to_stage
        when 'tidak_dilanjutkan' then 'tidak_dilanjutkan'
        when 'selesai' then 'selesai'
        else 'aktif'
      end
  where id = p_idea_id;
  perform set_config('bdpm.transition', 'off', true);

  insert into bdpm.stage_transitions (
    idea_id, from_stage, to_stage, decision, decider_id, decider_role, reason, criteria_snapshot
  ) values (
    p_idea_id, v_idea.current_stage, p_to_stage, p_decision, v_uid, v_effective_role, v_reason, v_snapshot
  )
  returning id into v_tid;

  if p_decision = 'no_go' then
    select value->>'template' into v_template
    from bdpm.config_feedback
    where key = 'default';

    v_body := replace(
      replace(coalesce(v_template, ''), '{alasan}', coalesce(v_reason, '')),
      '{syarat}',
      coalesce(nullif(btrim(coalesce(p_resubmit, '')), ''), '-')
    );

    select * into v_proposer
    from bdpm.proposers
    where id = v_idea.proposer_id;

    insert into bdpm.rejection_notices (
      idea_id, recipient_name, recipient_contact, body
    ) values (
      p_idea_id, v_proposer.name, v_proposer.contact, v_body
    )
    returning id into v_rid;
  end if;

  if p_decision = 'escalate' then
    insert into bdpm.escalations (
      idea_id, question, requested_by, assignee_id
    ) values (
      p_idea_id, v_reason, v_uid, v_idea.atasan_id
    )
    returning id into v_eid;
  end if;

  return jsonb_build_object(
    'transition_id', v_tid,
    'rejection_notice_id', v_rid,
    'escalation_id', v_eid,
    'to_stage', p_to_stage
  );
end;
$$;

create or replace function bdpm_private.guard_idea_stage()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if (new.current_stage is distinct from old.current_stage) or (new.status is distinct from old.status) then
    if coalesce(current_setting('bdpm.transition', true), 'off') <> 'on' or current_user in ('authenticated', 'anon') then
      raise exception using errcode = '42501', message = 'stage changes only via bdpm.apply_transition';
    end if;
  end if;

  if (new.bd_id is distinct from old.bd_id) or (new.proposer_id is distinct from old.proposer_id) then
    raise exception using errcode = '42501', message = 'bd_id and proposer_id are fixed';
  end if;

  return new;
end;
$$;

drop trigger if exists ideas_stage_guard_trg on bdpm.ideas;
create trigger ideas_stage_guard_trg
before update on bdpm.ideas
for each row
execute function bdpm_private.guard_idea_stage();

-- ideas.pm_id must hold role pm and ideas.atasan_id role atasan, also for direct REST writes (BD400 -> 400 with path).
create or replace function bdpm_private.guard_idea_people()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  if new.pm_id is not null
     and (tg_op = 'INSERT' or new.pm_id is distinct from old.pm_id)
     and not exists (
       select 1
         from bdpm.member_roles mr
        where mr.user_id = new.pm_id
          and mr.role = 'pm'
     ) then
    raise exception using
      errcode = 'BD400',
      message = 'pm must hold role pm',
      detail = 'pmId';
  end if;

  if new.atasan_id is not null
     and (tg_op = 'INSERT' or new.atasan_id is distinct from old.atasan_id)
     and not exists (
       select 1
         from bdpm.member_roles mr
        where mr.user_id = new.atasan_id
          and mr.role = 'atasan'
     ) then
    raise exception using
      errcode = 'BD400',
      message = 'atasan must hold role atasan',
      detail = 'atasanId';
  end if;

  return new;
end;
$$;

drop trigger if exists ideas_people_guard_trg on bdpm.ideas;
create trigger ideas_people_guard_trg
before insert or update of pm_id, atasan_id on bdpm.ideas
for each row
execute function bdpm_private.guard_idea_people();

create or replace function bdpm_private.deny_append_only()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  raise exception using errcode = '42501', message = format('%s.%s is append-only', tg_table_schema, tg_table_name);
  return null;
end;
$$;

drop trigger if exists stage_transitions_append_only_trg on bdpm.stage_transitions;
create trigger stage_transitions_append_only_trg
before update or delete on bdpm.stage_transitions
for each row
execute function bdpm_private.deny_append_only();

drop trigger if exists stage_transitions_no_truncate_trg on bdpm.stage_transitions;
create trigger stage_transitions_no_truncate_trg
before truncate on bdpm.stage_transitions
for each statement
execute function bdpm_private.deny_append_only();

drop trigger if exists rejection_notices_append_only_trg on bdpm.rejection_notices;
create trigger rejection_notices_append_only_trg
before update or delete on bdpm.rejection_notices
for each row
execute function bdpm_private.deny_append_only();

drop trigger if exists rejection_notices_no_truncate_trg on bdpm.rejection_notices;
create trigger rejection_notices_no_truncate_trg
before truncate on bdpm.rejection_notices
for each statement
execute function bdpm_private.deny_append_only();

create or replace function bdpm.create_idea(
  p_title text,
  p_summary text,
  p_atasan_id uuid,
  p_proposer_id uuid default null,
  p_proposer_name text default null,
  p_proposer_contact text default null,
  p_proposer_organization text default null,
  p_proposer_notes text default null
)
returns uuid
language plpgsql
volatile
security invoker
set search_path = pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_proposer uuid := p_proposer_id;
  v_idea uuid;
begin
  if v_uid is null then
    raise exception using errcode = '42501', message = 'not authenticated';
  end if;
  if (p_proposer_id is null) = (p_proposer_name is null) then
    raise exception using errcode = 'BD400', message = 'give either proposer id or new proposer', detail = 'proposer';
  end if;
  if not exists (select 1 from bdpm.member_roles r where r.user_id = p_atasan_id and r.role = 'atasan') then
    raise exception using errcode = 'BD400', message = 'atasan must hold role atasan', detail = 'atasanId';
  end if;
  if v_proposer is null then
    insert into bdpm.proposers (name, contact, organization, notes, created_by)
      values (p_proposer_name, p_proposer_contact, p_proposer_organization, p_proposer_notes, v_uid)
      returning id into v_proposer;
  end if;
  insert into bdpm.ideas (title, summary, proposer_id, bd_id, atasan_id)
    values (p_title, coalesce(p_summary, ''), v_proposer, v_uid, p_atasan_id)
    returning id into v_idea;
  return v_idea;
end;
$$;

revoke all on function bdpm.apply_transition(uuid, text, text, text, text, text) from public;
revoke all on function bdpm.create_idea(text, text, uuid, uuid, text, text, text, text) from public;
revoke all on all functions in schema bdpm_private from public;
revoke all on table bdpm_private.stage_edges from public;

do $$
begin
  if to_regrole('authenticated') is not null then
    grant execute on function bdpm.apply_transition(uuid, text, text, text, text, text) to authenticated;
    grant execute on function bdpm.create_idea(text, text, uuid, uuid, text, text, text, text) to authenticated;
  end if;
end $$;

-- Members are seeded by DevOps after approval with supabase/ops/seed-member.sql (not here).


-- ===================== Migrasi 2: objective & rencana kerja =====================
-- BD/PM tracker: field objective proyek + rencana kerja (meeting Corporate Development 17 Des 2026).
-- Hanya menambah kolom di bdpm.ideas dan melonggarkan policy update agar PM yang ditugaskan
-- juga bisa memperbarui progress/rencana kerja. Tidak menyentuh schema lain.
-- Aman dijalankan ulang (idempotent).

alter table bdpm.ideas add column if not exists project_kind text check (project_kind in ('produk_jualan','alat_internal','sistem','sop'));
alter table bdpm.ideas add column if not exists starts_on date;
alter table bdpm.ideas add column if not exists target_on date;
alter table bdpm.ideas add column if not exists involved_divisions text[] not null default '{}';
alter table bdpm.ideas add column if not exists recipient_user text check (recipient_user is null or pg_catalog.length(recipient_user) <= 200);
alter table bdpm.ideas add column if not exists priority text check (priority in ('tinggi','sedang','rendah'));
alter table bdpm.ideas add column if not exists on_hold boolean not null default false;
alter table bdpm.ideas add column if not exists progress_pct integer check (progress_pct between 0 and 100);
alter table bdpm.ideas add column if not exists pic_name text check (pic_name is null or pg_catalog.length(pic_name) <= 200);
alter table bdpm.ideas add column if not exists workplan jsonb not null default '{}'::jsonb check (pg_catalog.octet_length(workplan::text) <= 200000);

comment on column bdpm.ideas.workplan is 'Rencana kerja: kejelasan ide, objektif, orang per divisi, alur kerja berurutan, update progres, hold, serah terima, keputusan weekly.';

drop policy if exists ideas_update on bdpm.ideas;
create policy ideas_update on bdpm.ideas for update to authenticated
  using (bdpm_private.is_assigned(id, 'bd') or bdpm_private.is_assigned(id, 'pm') or bdpm_private.is_assigned(id, 'atasan'))
  with check ((bdpm_private.is_assigned(id, 'bd') or bdpm_private.is_assigned(id, 'pm') or bdpm_private.is_assigned(id, 'atasan')) and status = 'aktif');

-- ===== 20261222150000_bdpm_delete_idea.sql =====
-- Hapus proyek (ide) beserta seluruh isinya. Hanya atasan.
-- Riwayat tahap & surat penolakan tetap append-only untuk semua jalur lain;
-- pengecualian hanya berlaku di dalam fungsi ini (flag transaksi lokal).

create or replace function bdpm_private.deny_append_only()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if tg_op = 'DELETE' and current_setting('bdpm.purge_idea', true) = 'on' then
    return old;
  end if;
  raise exception using errcode = '42501', message = format('%s.%s is append-only', tg_table_schema, tg_table_name);
  return null;
end;
$$;

create or replace function bdpm.delete_idea(p_idea_id uuid)
returns void
language plpgsql
security definer
set search_path = bdpm, pg_catalog
as $$
begin
  if auth.uid() is null or not bdpm_private.has_role('atasan') then
    raise exception using errcode = '42501', message = 'hanya atasan yang boleh menghapus proyek';
  end if;
  if not exists (select 1 from bdpm.ideas where id = p_idea_id) then
    raise exception using errcode = 'P0002', message = 'proyek tidak ditemukan';
  end if;
  perform set_config('bdpm.purge_idea', 'on', true);
  delete from bdpm.stage_transitions where idea_id = p_idea_id;
  delete from bdpm.rejection_notices where idea_id = p_idea_id;
  delete from bdpm.ideas where id = p_idea_id;
  perform set_config('bdpm.purge_idea', 'off', true);
end;
$$;

revoke all on function bdpm.delete_idea(uuid) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function bdpm.delete_idea(uuid) to authenticated;
  end if;
end $$;

-- Semua anggota berperan atasan boleh mengubah data proyek aktif mana pun
-- (bukan hanya atasan yang ditunjuk di proyek itu).
drop policy if exists ideas_update on bdpm.ideas;
create policy ideas_update on bdpm.ideas for update to authenticated
  using (bdpm_private.is_assigned(id, 'bd') or bdpm_private.is_assigned(id, 'pm') or bdpm_private.has_role('atasan'))
  with check ((bdpm_private.is_assigned(id, 'bd') or bdpm_private.is_assigned(id, 'pm') or bdpm_private.has_role('atasan')) and status = 'aktif');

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

-- ===== 20261230100000_bdpm_follow_ups.sql =====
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
