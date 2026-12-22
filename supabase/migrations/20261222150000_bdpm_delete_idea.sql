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
