-- ════════════════════════════════════════════════════════════════════════
-- Kỳ lân đi học: khu Trường VA. Ghé mỗi phòng lần đầu → thưởng nhỏ; đủ mọi phòng của một khu → thưởng khu;
-- đi hết cả trường → thưởng lớn. Danh sách phòng & phần thưởng: game_settings 'SCHOOL' (src/config.js +
-- src/data/school.js). Không theo ngày: mỗi phòng chỉ tính một lần.
-- ════════════════════════════════════════════════════════════════════════

-- Cột player_state.school_rooms / school_last_at: xem 01_schema.sql.

create or replace function public.visit_school_room(p_room text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_player();
  v_cfg jsonb := public._cfg('SCHOOL');
  v_room jsonb;
  v_area text;
  s player_state;
  v_rooms text[];
  v_area_total int;
  v_area_done int;
  v_all_total int;
  v_all_done int;
  v_xp int;
  v_coins int;
  v_area_bonus boolean := false;
  v_all_bonus boolean := false;
  r jsonb;
begin
  select t.r into v_room from jsonb_array_elements(coalesce(v_cfg -> 'ROOMS', '[]')) as t(r) where t.r ->> 'id' = p_room;
  if v_room is null then
    raise exception 'school_room_unknown';
  end if;
  select * into s from player_state where user_id = v_uid for update;
  if p_room = any (s.school_rooms) then
    return jsonb_build_object('result', null, 'state', public._state_json(v_uid));
  end if;
  if s.school_last_at > now() - make_interval(secs => public._cfgn('SCHOOL', 'MIN_INTERVAL_SEC', 2)) then
    raise exception 'school_too_fast';
  end if;

  v_rooms := array_append(s.school_rooms, p_room);
  update player_state set school_rooms = v_rooms, school_last_at = now() where user_id = v_uid;

  v_area := v_room ->> 'area';
  select count(*), count(*) filter (where t.r ->> 'id' = any (v_rooms)),
         count(*) filter (where t.r ->> 'area' = v_area),
         count(*) filter (where t.r ->> 'area' = v_area and t.r ->> 'id' = any (v_rooms))
    into v_all_total, v_all_done, v_area_total, v_area_done
  from jsonb_array_elements(v_cfg -> 'ROOMS') as t(r);

  v_xp := public._cfgn('SCHOOL', 'ROOM_XP', 3)::int;
  v_coins := public._cfgn('SCHOOL', 'ROOM_COINS', 5)::int;
  if v_area_done >= v_area_total then
    v_area_bonus := true;
    v_xp := v_xp + public._cfgn('SCHOOL', 'AREA_XP', 20)::int;
    v_coins := v_coins + public._cfgn('SCHOOL', 'AREA_COINS', 30)::int;
  end if;
  if v_all_done >= v_all_total then
    v_all_bonus := true;
    v_xp := v_xp + public._cfgn('SCHOOL', 'ALL_XP', 150)::int;
    v_coins := v_coins + public._cfgn('SCHOOL', 'ALL_COINS', 300)::int;
  end if;

  r := public._apply_reward(v_uid, v_xp, v_coins, 'school', jsonb_build_object('room', p_room));
  return jsonb_build_object(
    'result', jsonb_build_object(
      'reward', r,
      'room', p_room,
      'area', case when v_area_bonus then v_area end,
      'all', v_all_bonus,
      'visited', v_all_done,
      'total', v_all_total
    ),
    'state', public._state_json(v_uid)
  );
end;
$$;
