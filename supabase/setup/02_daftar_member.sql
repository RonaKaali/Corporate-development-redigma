-- =====================================================================
-- DAFTAR ANGGOTA TIM — Dashboard Corporate Development
-- Jalankan SETELAH 01_schema_bdpm.sql, di SQL Editor Supabase kantor.
--
-- Login dashboard memakai akun yang SAMA dengan Super App (email + password).
-- Isi daftar di bawah: email akun Super App, nama tampilan, dan peran:
--   bd     = boleh mencatat ide baru, wawancara, SCQA
--   pm     = pegang eksekusi proyek (board, progress, rencana kerja)
--   atasan = memutuskan lanjut / tolak, tanda tangan penutupan
-- Satu orang boleh punya beberapa peran, pisahkan koma: 'bd,pm,atasan'.
-- Aman dijalankan ulang. Email yang belum punya akun Super App dilewati (muncul NOTICE).
-- =====================================================================

do $$
declare
  daftar text[][] := array[
    -- ['email akun Super App', 'Nama tampilan', 'peran']
    ['GANTI-email-kamu@redigma.id', 'Nama Kamu', 'bd,pm,atasan'],
    ['GANTI-email-mojo@redigma.id', 'Mojo', 'bd,pm'],
    ['GANTI-email-hilal@redigma.id', 'Hilal', 'bd,pm'],
    ['GANTI-email-riski@redigma.id', 'Riski', 'bd,pm'],
    ['GANTI-email-rifqi@redigma.id', 'Rifqi', 'bd,pm']
  ];
  i int;
  v_email text;
  v_name text;
  v_role text;
  v_uid uuid;
begin
  for i in 1 .. array_length(daftar, 1) loop
    v_email := lower(trim(daftar[i][1]));
    v_name := trim(daftar[i][2]);
    if v_email like 'ganti-%' then
      raise notice 'Lewati baris contoh: % (ganti dengan email asli)', v_email;
      continue;
    end if;
    select id into v_uid from auth.users where lower(email) = v_email;
    if v_uid is null then
      raise notice 'Lewati %: belum ada akun Super App dengan email ini', v_email;
      continue;
    end if;
    insert into bdpm.members (user_id, email, display_name)
      values (v_uid, v_email, v_name)
      on conflict (user_id) do update set email = excluded.email, display_name = excluded.display_name;
    foreach v_role in array string_to_array(replace(daftar[i][3], ' ', ''), ',') loop
      if v_role not in ('bd', 'pm', 'atasan') then
        raise exception 'Peran "%" untuk % tidak dikenal (pakai bd / pm / atasan)', v_role, v_email;
      end if;
      insert into bdpm.member_roles (user_id, role) values (v_uid, v_role) on conflict do nothing;
    end loop;
    raise notice 'OK: % (%) peran %', v_name, v_email, daftar[i][3];
  end loop;
end $$;

-- Cek hasil:
select m.display_name, m.email, string_agg(r.role, ', ' order by r.role) as peran
from bdpm.members m left join bdpm.member_roles r using (user_id)
group by m.display_name, m.email
order by m.display_name;
