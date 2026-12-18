-- BD/PM Tracker tests (Slice A: RLS & Config)
set client_min_messages to warning;

do $$
declare
  v_count int;
  v_role text;
  v_template text;
  v_idea_id uuid;
  v_prop_id uuid;
begin
  -- ==========================================
  -- FIXTURES (superuser setup)
  -- ==========================================
  insert into auth.users(id, email) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'riski@example.com'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pmonly@example.com'),
    ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'formerops@example.com'),
    ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'outsider@example.com')
    on conflict (id) do nothing;

  -- bdpm members
  insert into bdpm.members(user_id, email, display_name) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'riski@example.com', 'Riski Setiadi'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pmonly@example.com', 'PM Only')
    on conflict (user_id) do nothing;

  insert into bdpm.member_roles(user_id, role) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bd'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pm'),
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'atasan'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pm')
    on conflict do nothing;

  -- ==========================================
  -- 1. CONFIG SEED CHECKS
  -- ==========================================
  select count(*) into v_count from bdpm.config_criteria;
  if v_count <> 4 then
    raise exception 'Test 1 failed: expected 4 config_criteria rows, got %', v_count;
  end if;

  select value->>'deciderRole' into v_role from bdpm.config_criteria where key = 't4_go';
  if v_role <> 'bd' then
    raise exception 'Test 1 failed: expected t4_go deciderRole to be bd, got %', v_role;
  end if;

  select value->>'template' into v_template from bdpm.config_feedback where key = 'default';
  if v_template not like '%{alasan}%' then
    raise exception 'Test 1 failed: expected feedback template to contain {alasan}';
  end if;

  -- ==========================================
  -- 2. AS RISKI (authenticated): insert proposer & idea succeeds
  -- ==========================================
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  insert into bdpm.proposers(id, name, contact, created_by)
    values ('11111111-1111-1111-1111-111111111111', 'Proposer A', '0812345678', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
    on conflict (id) do nothing;

  insert into bdpm.ideas(id, title, proposer_id, bd_id, atasan_id, current_stage, status)
    values ('22222222-2222-2222-2222-222222222222', 'Ide A', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'wawancara', 'aktif')
    on conflict (id) do nothing;

  select count(*) into v_count from bdpm.ideas where id = '22222222-2222-2222-2222-222222222222';
  if v_count <> 1 then
    raise exception 'Test 2 failed: Riski cannot select idea A';
  end if;

  -- ==========================================
  -- 3. AS OUTSIDER: select count = 0, config = 0, members = 0, insert proposer fails
  -- ==========================================
  perform set_config('request.jwt.claim.sub', 'dddddddd-dddd-dddd-dddd-dddddddddddd', false);

  select count(*) into v_count from bdpm.ideas;
  if v_count <> 0 then
    raise exception 'Test 3 failed: outsider can see ideas count %', v_count;
  end if;

  select count(*) into v_count from bdpm.config_criteria;
  if v_count <> 0 then
    raise exception 'Test 3 failed: outsider can see config_criteria count %', v_count;
  end if;

  select count(*) into v_count from bdpm.members;
  if v_count <> 0 then
    raise exception 'Test 3 failed: outsider can see members count %', v_count;
  end if;

  begin
    insert into bdpm.proposers(name, contact, created_by)
      values ('Bad Proposer', '000', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
    raise exception 'Test 3 failed: outsider insert proposers should have failed';
  exception
    when insufficient_privilege then
      null; -- expected
  end;

  -- ==========================================
  -- 4. AS PMONLY: insert idea fails (42501)
  -- ==========================================
  perform set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', false);

  begin
    insert into bdpm.ideas(title, proposer_id, bd_id, atasan_id)
      values ('PM Ide', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
    raise exception 'Test 4 failed: pmonly insert idea should have failed';
  exception
    when insufficient_privilege then
      null; -- expected
  end;

  -- ==========================================
  -- 5. AS SIGNED-IN NON-MEMBER (no ops fallback): sees nothing, insert proposer fails (42501)
  -- ==========================================
  perform set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', false);

  select count(*) into v_count from bdpm.ideas;
  if v_count <> 0 then
    raise exception 'Test 5 failed: non-member expected ideas count 0, got %', v_count;
  end if;

  begin
    insert into bdpm.proposers(name, contact, created_by)
      values ('Non Member Proposer', '111', 'cccccccc-cccc-cccc-cccc-cccccccccccc');
    raise exception 'Test 5 failed: non-member insert proposers should have failed';
  exception
    when insufficient_privilege then
      null; -- expected
  end;

  -- ==========================================
  -- 6. AS ANON: select from bdpm.ideas raises insufficient_privilege
  -- ==========================================
  reset role;
  perform set_config('request.jwt.claim.sub', '', false);
  set role anon;

  begin
    select count(*) into v_count from bdpm.ideas;
    raise exception 'Test 6 failed: anon select ideas should have failed';
  exception
    when insufficient_privilege then
      null; -- expected
  end;

  -- ==========================================
  -- 7. AS RISKI: invalid stage insert, direct stage_transitions insert, config insert fail
  -- ==========================================
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    insert into bdpm.ideas(title, proposer_id, bd_id, atasan_id, current_stage)
      values ('Bad Stage Idea', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'keputusan');
    raise exception 'Test 7 failed: insert idea with stage keputusan should have failed';
  exception
    when insufficient_privilege then
      null; -- expected
  end;

  begin
    insert into bdpm.stage_transitions(idea_id, from_stage, to_stage, decision, decider_id, decider_role)
      values ('22222222-2222-2222-2222-222222222222', 'wawancara', 'saring', 'go', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bd');
    raise exception 'Test 7 failed: direct insert stage_transitions should have failed';
  exception
    when insufficient_privilege then
      null; -- expected
  end;

  begin
    insert into bdpm.config_criteria(key, value) values ('bad_key', '{"x":1}'::jsonb);
    raise exception 'Test 7 failed: insert config_criteria should have failed';
  exception
    when insufficient_privilege then
      null; -- expected
  end;

  -- ==========================================
  -- 8. AS RISKI: insert scqa while at wawancara fails
  -- ==========================================
  begin
    insert into bdpm.scqa(idea_id, situation, complication, question, answer, updated_by)
      values ('22222222-2222-2222-2222-222222222222', 'Sit', 'Comp', 'Q', 'A', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
    raise exception 'Test 8 failed: insert scqa while at wawancara stage should have failed';
  exception
    when insufficient_privilege then
      null; -- expected
  end;

  reset role;
  raise notice 'BD/PM tracker Slice A tests passed successfully.';
end $$;


-- B1
do $$
declare
  v_count int;
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  insert into bdpm.ideas(id, title, proposer_id, bd_id, atasan_id, current_stage, status)
    values ('33333333-3333-3333-3333-333333333333', 'Ide B', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'wawancara', 'aktif')
    on conflict (id) do nothing;

  begin
    update bdpm.ideas set current_stage = 'saring' where id = '33333333-3333-3333-3333-333333333333';
    raise exception 'B1 failed: direct stage update should have failed';
  exception
    when insufficient_privilege then
      null;
  end;

  reset role;
end $$;

-- B2
do $$
declare
  v_res jsonb;
  v_stage text;
  v_count int;
  v_role text;
  v_from text;
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  v_res := bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'saring', 'wawancara');
  if v_res->>'to_stage' <> 'saring' then
    raise exception 'B2 failed: unexpected to_stage %', v_res->>'to_stage';
  end if;

  select current_stage into v_stage from bdpm.ideas where id = '33333333-3333-3333-3333-333333333333';
  if v_stage <> 'saring' then
    raise exception 'B2 failed: idea stage not saring, got %', v_stage;
  end if;

  select count(*), max(decider_role), max(from_stage) into v_count, v_role, v_from
    from bdpm.stage_transitions where idea_id = '33333333-3333-3333-3333-333333333333';
  if v_count <> 1 or v_role <> 'bd' or v_from <> 'wawancara' then
    raise exception 'B2 failed: stage_transitions record incorrect';
  end if;

  reset role;
end $$;

-- B3
do $$
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'validasi_scqa', 'wawancara');
    raise exception 'B3 expected BD409';
  exception
    when sqlstate 'BD409' then
      null;
  end;

  reset role;
end $$;

-- B4
do $$
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'keputusan', 'saring');
    raise exception 'B4 expected BD422';
  exception
    when sqlstate 'BD422' then
      null;
  end;

  reset role;
end $$;

-- B5
do $$
begin
  -- pmonly
  perform set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', false);
  set role authenticated;
  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'validasi_scqa', 'saring');
    raise exception 'B5 expected BD403 for pmonly';
  exception
    when sqlstate 'BD403' then
      null;
  end;

  -- second non-member
  perform set_config('request.jwt.claim.sub', 'cccccccc-cccc-cccc-cccc-cccccccccccc', false);
  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'validasi_scqa', 'saring');
    raise exception 'B5 expected BD403 for second non-member';
  exception
    when sqlstate 'BD403' then
      null;
  end;

  -- outsider
  perform set_config('request.jwt.claim.sub', 'dddddddd-dddd-dddd-dddd-dddddddddddd', false);
  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'validasi_scqa', 'saring');
    raise exception 'B5 expected BD403 for outsider';
  exception
    when sqlstate 'BD403' then
      null;
  end;

  reset role;
end $$;

-- B6
do $$
declare
  v_res jsonb;
  v_stage text;
  v_status text;
  v_count int;
  v_name text;
  v_body text;
  v_reason text;
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    perform bdpm.apply_transition('22222222-2222-2222-2222-222222222222', 'no_go', 'tidak_dilanjutkan', 'wawancara', null);
    raise exception 'B6 expected BD400 for null reason';
  exception
    when sqlstate 'BD400' then
      null;
  end;

  v_res := bdpm.apply_transition('22222222-2222-2222-2222-222222222222', 'no_go', 'tidak_dilanjutkan', 'wawancara', '  pasar kecil ', 'ada data penjualan');

  select current_stage, status into v_stage, v_status from bdpm.ideas where id = '22222222-2222-2222-2222-222222222222';
  if v_stage <> 'tidak_dilanjutkan' or v_status <> 'tidak_dilanjutkan' then
    raise exception 'B6 failed: idea status/stage not tidak_dilanjutkan';
  end if;

  select count(*), max(recipient_name), max(body) into v_count, v_name, v_body
    from bdpm.rejection_notices where idea_id = '22222222-2222-2222-2222-222222222222';
  if v_count <> 1 or v_name <> 'Proposer A' or v_body <> 'Terima kasih, ide belum dilanjutkan karena pasar kecil. Bisa diajukan ulang setelah ada data penjualan.' then
    raise exception 'B6 failed: rejection notice incorrect, got body: %', v_body;
  end if;

  select reason into v_reason from bdpm.stage_transitions where idea_id = '22222222-2222-2222-2222-222222222222' order by created_at desc limit 1;
  if v_reason <> 'pasar kecil' then
    raise exception 'B6 failed: stage transition reason not trimmed, got %', v_reason;
  end if;

  reset role;
end $$;

-- B7
do $$
declare
  v_rows int;
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    perform bdpm.apply_transition('22222222-2222-2222-2222-222222222222', 'go', 'saring', 'tidak_dilanjutkan');
    raise exception 'B7 expected BD422';
  exception
    when sqlstate 'BD422' then
      null;
  end;

  begin
    update bdpm.ideas set title = 'x' where id = '22222222-2222-2222-2222-222222222222';
    get diagnostics v_rows = row_count;
    if v_rows > 0 then
      raise exception 'B7 failed: updated rows on fixed idea';
    end if;
  exception
    when insufficient_privilege then
      null;
  end;

  reset role;
end $$;

-- B8
do $$
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'validasi_scqa', 'saring');

  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'keputusan', 'validasi_scqa');
    raise exception 'B8 expected BD423';
  exception
    when sqlstate 'BD423' then
      null;
  end;

  insert into bdpm.scqa(idea_id, situation, complication, question, answer, updated_by)
    values ('33333333-3333-3333-3333-333333333333', 'Situation B', 'Complication B', 'Question B', 'Answer B', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'keputusan', 'validasi_scqa');

  reset role;
end $$;

-- B9
do $$
declare
  v_snap jsonb;
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'dokumen_kejelasan', 'keputusan');
    raise exception 'B9 expected BD423';
  exception
    when sqlstate 'BD423' then
      null;
  end;

  insert into bdpm.program_docs(idea_id, target_metrics, scope_in, scope_out, cost_estimate_rp, benefit_estimate, updated_by)
    values ('33333333-3333-3333-3333-333333333333', 'naik 20%', 'in scope', 'out scope', 5000000, 'manfaat besar', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'dokumen_kejelasan', 'keputusan');

  select criteria_snapshot into v_snap from bdpm.stage_transitions where idea_id = '33333333-3333-3333-3333-333333333333' order by created_at desc limit 1;
  if v_snap->'result'->>'key' <> 't3_go' or v_snap->'result'->>'ok' <> 'true' then
    raise exception 'B9 failed: criteria_snapshot incorrect, got %', v_snap;
  end if;

  reset role;
end $$;

-- B10
do $$
declare
  v_role text;
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'perencanaan', 'dokumen_kejelasan');
    raise exception 'B10 expected BD423';
  exception
    when sqlstate 'BD423' then
      null;
  end;

  update bdpm.program_docs set problem = 'x', goal = 'x', big_plan_flow = 'x', big_plan_milestones = 'x', big_plan_budget_rp = 7000000 where idea_id = '33333333-3333-3333-3333-333333333333';
  update bdpm.ideas set pm_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' where id = '33333333-3333-3333-3333-333333333333';

  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'perencanaan', 'dokumen_kejelasan');

  select decider_role into v_role from bdpm.stage_transitions where idea_id = '33333333-3333-3333-3333-333333333333' order by created_at desc limit 1;
  if v_role <> 'bd' then
    raise exception 'B10 failed: expected decider_role bd, got %', v_role;
  end if;

  reset role;
end $$;

-- B11
do $$
declare
  v_stage text;
  v_from text;
  v_to text;
  v_count int;
  v_status text;
  v_assignee uuid;
  v_q text;
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  -- switch role context to PM since perencanaan & pelaksanaan are PM roles
  -- (Riski has pm role assigned in members table)
  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'pelaksanaan', 'perencanaan');

  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'escalate', 'pelaksanaan', 'pelaksanaan', null);
    raise exception 'B11 expected BD400 for null reason in escalate';
  exception
    when sqlstate 'BD400' then
      null;
  end;

  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'escalate', 'pelaksanaan', 'pelaksanaan', 'butuh ACC');

  select current_stage into v_stage from bdpm.ideas where id = '33333333-3333-3333-3333-333333333333';
  if v_stage <> 'pelaksanaan' then
    raise exception 'B11 failed: stage not pelaksanaan';
  end if;

  select from_stage, to_stage into v_from, v_to from bdpm.stage_transitions where idea_id = '33333333-3333-3333-3333-333333333333' order by created_at desc limit 1;
  if v_from <> 'pelaksanaan' or v_to <> 'pelaksanaan' then
    raise exception 'B11 failed: latest transition not pelaksanaan->pelaksanaan';
  end if;

  select count(*), max(status), max(assignee_id::text)::uuid, max(question) into v_count, v_status, v_assignee, v_q
    from bdpm.escalations where idea_id = '33333333-3333-3333-3333-333333333333';
  if v_count <> 1 or v_status <> 'terbuka' or v_assignee <> 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' or v_q <> 'butuh ACC' then
    raise exception 'B11 failed: escalation row incorrect';
  end if;

  reset role;
end $$;

-- B12
do $$
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'pemantauan', 'pelaksanaan');
  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'return', 'pelaksanaan', 'pemantauan', 'perlu revisi');
  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'pemantauan', 'pelaksanaan');
  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'close', 'penutupan', 'pemantauan');

  reset role;
end $$;

-- B13
do $$
declare
  v_stage text;
  v_status text;
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'close', 'selesai', 'penutupan');
    raise exception 'B13 expected BD423';
  exception
    when sqlstate 'BD423' then
      null;
  end;

  insert into bdpm.closings(idea_id, handover_notes, final_test_result, target_vs_actual, lessons, mentoring_plan, mentoring_pic_id, prepared_by)
    values ('33333333-3333-3333-3333-333333333333', 'notes', 'ok', 't=a', 'lessons', 'plan', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');

  update bdpm.closings set signed_off_by = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' where idea_id = '33333333-3333-3333-3333-333333333333';

  perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'close', 'selesai', 'penutupan');

  select current_stage, status into v_stage, v_status from bdpm.ideas where id = '33333333-3333-3333-3333-333333333333';
  if v_stage <> 'selesai' or v_status <> 'selesai' then
    raise exception 'B13 failed: idea not selesai';
  end if;

  reset role;
end $$;

-- B14
do $$
begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;

  begin
    update bdpm.stage_transitions set reason = 'x';
    raise exception 'B14 expected insufficient_privilege on stage_transitions update';
  exception
    when insufficient_privilege then
      null;
  end;

  begin
    delete from bdpm.stage_transitions;
    raise exception 'B14 expected insufficient_privilege on stage_transitions delete';
  exception
    when insufficient_privilege then
      null;
  end;

  reset role;

  -- Superuser checks
  begin
    update bdpm.stage_transitions set reason = 'x';
    raise exception 'B14 expected 42501 append-only on superuser stage_transitions update';
  exception
    when sqlstate '42501' then
      null;
  end;

  begin
    delete from bdpm.stage_transitions;
    raise exception 'B14 expected 42501 append-only on superuser stage_transitions delete';
  exception
    when sqlstate '42501' then
      null;
  end;

  begin
    delete from bdpm.rejection_notices;
    raise exception 'B14 expected 42501 append-only on superuser rejection_notices delete';
  exception
    when sqlstate '42501' then
      null;
  end;

  begin
    execute 'truncate bdpm.stage_transitions';
    raise exception 'B14 expected 42501 append-only on superuser truncate';
  exception
    when sqlstate '42501' then
      null;
  end;
end $$;

-- B15
do $$
declare
  v_count_b int;
  v_count_a int;
begin
  select count(*) into v_count_b from bdpm.stage_transitions where idea_id = '33333333-3333-3333-3333-333333333333';
  select count(*) into v_count_a from bdpm.stage_transitions where idea_id = '22222222-2222-2222-2222-222222222222';

  if v_count_b <> 12 then
    raise exception 'B15 failed: expected 12 transitions for B, got %', v_count_b;
  end if;

  if v_count_a <> 1 then
    raise exception 'B15 failed: expected 1 transition for A, got %', v_count_a;
  end if;
end $$;

-- C1: cost entry period is a date; weekly report blockers optional
do $$
declare
  v_period date;
  v_blockers text;
begin
  reset role;
  insert into bdpm.cost_entries (idea_id, kind, amount_rp, period)
    values ('22222222-2222-2222-2222-222222222222', 'rencana', 1000, '2026-12-01')
    returning period into v_period;
  if v_period <> date '2026-12-01' then
    raise exception 'C1 failed: period not stored as date, got %', v_period;
  end if;

  begin
    insert into bdpm.cost_entries (idea_id, kind, amount_rp, period)
      values ('22222222-2222-2222-2222-222222222222', 'rencana', 1000, '2026-12');
    raise exception 'C1 expected invalid date for period 2026-12';
  exception
    when invalid_datetime_format or datetime_field_overflow then
      null;
  end;

  insert into bdpm.weekly_reports (idea_id, week_start, done, next, demoable, author_id)
    values ('22222222-2222-2222-2222-222222222222', '2026-11-30', 'a', 'b', 'c', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
    returning blockers into v_blockers;
  if v_blockers <> '' then
    raise exception 'C1 failed: blockers default should be empty, got %', v_blockers;
  end if;

  delete from bdpm.cost_entries where idea_id = '22222222-2222-2222-2222-222222222222';
  delete from bdpm.weekly_reports where idea_id = '22222222-2222-2222-2222-222222222222';
end $$;

-- C2: bdpm.create_idea creates proposer + idea atomically, RLS as caller
do $$
declare
  v_before int;
  v_after int;
  v_idea uuid;
  v_prop uuid;
  v_row record;
  v_long text := repeat('x', 201);
begin
  reset role;
  select count(*) into v_before from bdpm.proposers;

  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;
  v_idea := bdpm.create_idea('Ide RPC', 'ringkas', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'Budi', '0812', 'PT Budi', null);
  select i.current_stage, i.status, i.bd_id, i.atasan_id, p.created_by, p.name, p.id as proposer_id
    into v_row from bdpm.ideas i join bdpm.proposers p on p.id = i.proposer_id where i.id = v_idea;
  if v_row.current_stage <> 'wawancara' or v_row.status <> 'aktif' or v_row.bd_id <> 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
     or v_row.created_by <> 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' or v_row.name <> 'Budi' then
    raise exception 'C2 failed: new proposer idea row wrong %', v_row;
  end if;
  v_prop := v_row.proposer_id;

  v_idea := bdpm.create_idea('Ide RPC 2', '', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', v_prop);
  if (select proposer_id from bdpm.ideas where id = v_idea) <> v_prop then
    raise exception 'C2 failed: existing proposer not reused';
  end if;

  begin
    perform bdpm.create_idea(v_long, '', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'Orphan', '0813');
    raise exception 'C2 expected check violation for long title';
  exception
    when check_violation then
      null;
  end;

  begin
    perform bdpm.create_idea('Ide X', '', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 'Orphan', '0813');
    raise exception 'C2 expected BD400 for non-atasan atasanId';
  exception
    when sqlstate 'BD400' then
      null;
  end;

  begin
    perform bdpm.create_idea('Ide X', '', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', v_prop, 'Orphan', '0813');
    raise exception 'C2 expected BD400 for both proposer id and new proposer';
  exception
    when sqlstate 'BD400' then
      null;
  end;

  perform set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', false);
  begin
    perform bdpm.create_idea('Ide PM', '', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'Orphan', '0813');
    raise exception 'C2 expected RLS denial for pm-only caller';
  exception
    when insufficient_privilege then
      null;
  end;

  reset role;
  perform set_config('request.jwt.claim.sub', '', false);
  set role anon;
  begin
    perform bdpm.create_idea('Ide anon', '', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'Orphan', '0813');
    raise exception 'C2 expected insufficient_privilege for anon';
  exception
    when insufficient_privilege then
      null;
  end;

  reset role;
  select count(*) into v_after from bdpm.proposers;
  if v_after <> v_before + 1 then
    raise exception 'C2 failed: expected exactly 1 new proposer (no orphans), got %', v_after - v_before;
  end if;
  if exists (select 1 from bdpm.proposers where name = 'Orphan') then
    raise exception 'C2 failed: orphan proposer left behind';
  end if;
end $$;

-- C3: scope change impacts may be negative (scope reduction)
do $$
declare
  v_days int;
  v_cost bigint;
begin
  reset role;
  insert into bdpm.scope_changes (idea_id, proposal, reason, schedule_impact_days, cost_impact_rp, proposed_by)
    values ('22222222-2222-2222-2222-222222222222', 'kurangi lingkup', 'hemat', -5, -2000000, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
    returning schedule_impact_days, cost_impact_rp into v_days, v_cost;
  if v_days <> -5 or v_cost <> -2000000 then
    raise exception 'C3 failed: negative impacts not stored, got % %', v_days, v_cost;
  end if;
  delete from bdpm.scope_changes where idea_id = '22222222-2222-2222-2222-222222222222';
end $$;

-- C4: weekly report week_start must be a Monday
do $$
begin
  reset role;
  begin
    insert into bdpm.weekly_reports (idea_id, week_start, done, next, author_id)
      values ('22222222-2222-2222-2222-222222222222', '2026-12-01', 'a', 'b', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
    raise exception 'C4 expected check violation for Tuesday week_start';
  exception
    when check_violation then
      null;
  end;
end $$;

-- C5: bdpm.monthly_cost aggregates plan vs actual per month under the caller's RLS
do $$
declare
  v_row record;
  v_count int;
begin
  reset role;
  insert into bdpm.cost_entries (idea_id, kind, amount_rp, period) values
    ('22222222-2222-2222-2222-222222222222', 'rencana', 1000, '2026-12-01'),
    ('22222222-2222-2222-2222-222222222222', 'rencana', 500, '2026-12-15'),
    ('22222222-2222-2222-2222-222222222222', 'realisasi', 700, '2026-12-20'),
    ('33333333-3333-3333-3333-333333333333', 'rencana', 200, '2027-01-01');

  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', false);
  set role authenticated;
  select count(*) into v_count from bdpm.monthly_cost;
  if v_count <> 2 then
    raise exception 'C5 failed: expected 2 months, got %', v_count;
  end if;
  select * into v_row from bdpm.monthly_cost where month = '2026-12';
  if v_row.planned_rp <> 1500 or v_row.actual_rp <> 700 then
    raise exception 'C5 failed: 2026-12 got % / %', v_row.planned_rp, v_row.actual_rp;
  end if;
  select * into v_row from bdpm.monthly_cost where month = '2027-01';
  if v_row.planned_rp <> 200 or v_row.actual_rp <> 0 then
    raise exception 'C5 failed: 2027-01 got % / %', v_row.planned_rp, v_row.actual_rp;
  end if;

  perform set_config('request.jwt.claim.sub', 'dddddddd-dddd-dddd-dddd-dddddddddddd', false);
  select count(*) into v_count from bdpm.monthly_cost;
  if v_count <> 0 then
    raise exception 'C5 failed: outsider sees % months', v_count;
  end if;

  reset role;
  perform set_config('request.jwt.claim.sub', '', false);
  set role anon;
  begin
    perform 1 from bdpm.monthly_cost;
    raise exception 'C5 expected insufficient_privilege for anon';
  exception
    when insufficient_privilege then
      null;
  end;

  reset role;
  delete from bdpm.cost_entries where idea_id in ('22222222-2222-2222-2222-222222222222', '33333333-3333-3333-3333-333333333333');
end $$;

-- B16
do $$
begin
  reset role;
  perform set_config('request.jwt.claim.sub', '', false);
  set role anon;

  begin
    perform bdpm.apply_transition('33333333-3333-3333-3333-333333333333', 'go', 'saring', 'wawancara');
    raise exception 'B16 expected insufficient_privilege for anon apply_transition';
  exception
    when insufficient_privilege then
      null;
  end;

  reset role;
  raise notice 'BD/PM tracker Slice B tests passed successfully.';
end $$;

-- ==========================================
-- D: review fixes (assignee roles, scope/escalation update limits, no anon/service_role access)
-- ==========================================
-- D1: idea assignee roles enforced
do $$
declare
  v_count int;
begin
  reset role;

  insert into auth.users(id, email)
    values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'riski@example.com'),
      ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pmonly@example.com'),
      ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'bdonly@example.com')
    on conflict (id) do nothing;

  insert into bdpm.members(user_id, email, display_name)
    values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'riski@example.com', 'Riski'),
      ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pmonly@example.com', 'PM'),
      ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'bdonly@example.com', 'BD Only')
    on conflict (user_id) do nothing;

  insert into bdpm.member_roles(user_id, role)
    values
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bd'),
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'pm'),
      ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'atasan'),
      ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'pm'),
      ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'bd')
    on conflict do nothing;

  insert into bdpm.proposers(id, name, contact, created_by)
    values (
      '44444444-4444-4444-4444-444444444444',
      'D1 proposer',
      'd1@example.com',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    )
    on conflict (id) do nothing;

  insert into bdpm.ideas(
    id, title, summary, proposer_id, bd_id, pm_id, atasan_id,
    current_stage, status
  )
  values (
    '44444444-4444-4444-4444-444444444444',
    'D1 idea',
    '',
    '44444444-4444-4444-4444-444444444444',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'wawancara',
    'aktif'
  )
  on conflict (id) do nothing;

  perform set_config('bdpm.transition', 'on', true);
  update bdpm.ideas
     set current_stage = 'pelaksanaan'
   where id = '44444444-4444-4444-4444-444444444444';
  perform set_config('bdpm.transition', 'off', true);

  perform set_config(
    'request.jwt.claim.sub',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    false
  );
  set role authenticated;

  begin
    update bdpm.ideas
       set atasan_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
     where id = '44444444-4444-4444-4444-444444444444';
    raise exception 'D1 failed: atasan update succeeded';
  exception
    when sqlstate 'BD400' then null;
  end;

  begin
    update bdpm.ideas
       set pm_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee'
     where id = '44444444-4444-4444-4444-444444444444';
    raise exception 'D1 failed: pm update succeeded for non-pm';
  exception
    when sqlstate 'BD400' then null;
  end;

  begin
    insert into bdpm.ideas(
      id, title, summary, proposer_id, bd_id, pm_id, atasan_id,
      current_stage, status
    )
    values (
      '44444444-4444-4444-4444-444444444445',
      'D1 rejected insert',
      '',
      '44444444-4444-4444-4444-444444444444',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
      'wawancara',
      'aktif'
    );
    raise exception 'D1 failed: insert with invalid atasan succeeded';
  exception
    when sqlstate 'BD400' then null;
  end;

  update bdpm.ideas
     set pm_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
   where id = '44444444-4444-4444-4444-444444444444';

  select count(*) into v_count
    from bdpm.ideas
   where id = '44444444-4444-4444-4444-444444444444'
     and pm_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

  if v_count <> 1 then
    raise exception 'D1 failed: valid pm assignment not stored';
  end if;

  reset role;
  delete from bdpm.ideas
   where id in (
     '44444444-4444-4444-4444-444444444444',
     '44444444-4444-4444-4444-444444444445'
   );
  delete from bdpm.proposers
   where id = '44444444-4444-4444-4444-444444444444';
  delete from bdpm.member_roles
   where user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
  delete from bdpm.members
   where user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
  delete from auth.users
   where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
end $$;

-- D2: scope and escalation update boundaries
do $$
declare
  v_count int;
  v_scope_id uuid;
  v_scope_id_2 uuid;
  v_escalation_id uuid;
begin
  reset role;

  insert into bdpm.proposers(id, name, contact, created_by)
    values (
      '44444444-4444-4444-4444-444444444444',
      'D2 proposer',
      'd2@example.com',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    )
    on conflict (id) do nothing;

  insert into bdpm.ideas(
    id, title, summary, proposer_id, bd_id, pm_id, atasan_id,
    current_stage, status
  )
  values (
    '44444444-4444-4444-4444-444444444444',
    'D2 idea',
    '',
    '44444444-4444-4444-4444-444444444444',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'pelaksanaan',
    'aktif'
  )
  on conflict (id) do nothing;

  insert into bdpm.scope_changes(
    idea_id, proposal, reason, proposed_by
  )
  values (
    '44444444-4444-4444-4444-444444444444',
    'proposal',
    'reason',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  )
  returning id into v_scope_id;

  perform set_config(
    'request.jwt.claim.sub',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    false
  );
  set role authenticated;

  begin
    update bdpm.scope_changes
       set idea_id = '22222222-2222-2222-2222-222222222222'
     where id = v_scope_id;
    raise exception 'D2 failed: scope idea_id update succeeded';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update bdpm.scope_changes
       set proposal = 'x'
     where id = v_scope_id;
    raise exception 'D2 failed: scope proposal update succeeded';
  exception
    when insufficient_privilege then null;
  end;

  update bdpm.scope_changes
     set status = 'disetujui',
         decided_by = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
         decision_note = 'ok',
         decided_at = now()
   where id = v_scope_id;

  get diagnostics v_count = row_count;
  if v_count <> 1 then
    raise exception 'D2 failed: expected one scope decision, got %', v_count;
  end if;

  reset role;
  perform set_config('bdpm.transition', 'on', true);
  update bdpm.ideas
     set current_stage = 'saring'
   where id = '44444444-4444-4444-4444-444444444444';
  perform set_config('bdpm.transition', 'off', true);

  insert into bdpm.scope_changes(
    idea_id, proposal, reason, proposed_by
  )
  values (
    '44444444-4444-4444-4444-444444444444',
    'proposal 2',
    'reason 2',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  )
  returning id into v_scope_id_2;

  perform set_config(
    'request.jwt.claim.sub',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    false
  );
  set role authenticated;

  update bdpm.scope_changes
     set status = 'disetujui',
         decided_by = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
         decision_note = 'ok',
         decided_at = now()
   where id = v_scope_id_2;

  get diagnostics v_count = row_count;
  if v_count <> 0 then
    raise exception 'D2 failed: scope decision outside stage window updated % rows', v_count;
  end if;

  reset role;

  insert into bdpm.escalations(
    idea_id, question, requested_by, assignee_id
  )
  values (
    '44444444-4444-4444-4444-444444444444',
    'question',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  )
  returning id into v_escalation_id;

  perform set_config('bdpm.transition', 'on', true);
  update bdpm.ideas
     set current_stage = 'pelaksanaan'
   where id = '44444444-4444-4444-4444-444444444444';
  perform set_config('bdpm.transition', 'off', true);

  perform set_config(
    'request.jwt.claim.sub',
    'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    false
  );
  set role authenticated;

  begin
    update bdpm.escalations
       set idea_id = '22222222-2222-2222-2222-222222222222'
     where id = v_escalation_id;
    raise exception 'D2 failed: escalation idea_id update succeeded';
  exception
    when insufficient_privilege then null;
  end;

  begin
    update bdpm.escalations
       set question = 'x'
     where id = v_escalation_id;
    raise exception 'D2 failed: escalation question update succeeded';
  exception
    when insufficient_privilege then null;
  end;

  update bdpm.escalations
     set status = 'diputus',
         decision = 'ok',
         decided_at = now()
   where id = v_escalation_id;

  get diagnostics v_count = row_count;
  if v_count <> 1 then
    raise exception 'D2 failed: expected one escalation decision, got %', v_count;
  end if;

  begin
    insert into bdpm.scope_changes(idea_id, proposal, reason, proposed_by, status)
    values ('44444444-4444-4444-4444-444444444444', 'self approve', 'r', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'disetujui');
    raise exception 'D2 failed: pm inserted an already approved scope change';
  exception
    when insufficient_privilege then null;
  end;

  begin
    insert into bdpm.escalations(
      idea_id, question, requested_by, assignee_id
    )
    values (
      '44444444-4444-4444-4444-444444444444',
      'direct insert',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
    );
    raise exception 'D2 failed: direct escalation insert succeeded';
  exception
    when insufficient_privilege then null;
  end;

  reset role;
  delete from bdpm.escalations where id = v_escalation_id;
  delete from bdpm.scope_changes where id in (v_scope_id, v_scope_id_2);
  delete from bdpm.ideas
   where id = '44444444-4444-4444-4444-444444444444';
  delete from bdpm.proposers
   where id = '44444444-4444-4444-4444-444444444444';
end $$;

-- D3: anon and service_role receive no bdpm access
do $$
declare
  r record;
begin
  if has_schema_privilege('anon', 'bdpm', 'USAGE') then
    raise exception 'D3 failed: anon has bdpm usage';
  end if;

  if has_schema_privilege('anon', 'bdpm_private', 'USAGE') then
    raise exception 'D3 failed: anon has bdpm_private usage';
  end if;

  for r in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'bdpm'
       and c.relkind in ('r', 'v')
  loop
    if has_table_privilege('anon', format('bdpm.%I', r.relname), 'SELECT')
       or has_table_privilege('anon', format('bdpm.%I', r.relname), 'INSERT')
       or has_table_privilege('anon', format('bdpm.%I', r.relname), 'UPDATE')
       or has_table_privilege('anon', format('bdpm.%I', r.relname), 'DELETE') then
      raise exception 'D3 failed: anon has privilege on bdpm.%', r.relname;
    end if;
  end loop;

  if has_schema_privilege('service_role', 'bdpm', 'USAGE') then
    raise exception 'D3 failed: service_role has bdpm usage';
  end if;

  for r in
    select c.relname
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'bdpm'
       and c.relkind in ('r', 'v')
  loop
    if has_table_privilege('service_role', format('bdpm.%I', r.relname), 'SELECT') then
      raise exception 'D3 failed: service_role has SELECT on bdpm.%', r.relname;
    end if;
  end loop;
end $$;

do $$ begin raise notice 'BD/PM tracker Slice D tests passed successfully.'; end $$;
