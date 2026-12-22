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
