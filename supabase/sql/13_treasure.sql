-- ════════════════════════════════════════════════════════════════════════
-- Kho báu ẩn: mỗi ngày một rương giấu trên đảo (vị trí do trình duyệt tính theo ngày, giống nhau cho
-- mọi người). Mỗi người mở một lần/ngày, phải chạy đủ TREASURE.MIN_DISTANCE mét trong ngày.
-- Thưởng: XP + Xu, thỉnh thoảng thêm một món trang phục chưa có (game_settings 'TREASURE').
-- ════════════════════════════════════════════════════════════════════════

create or replace function public.claim_treasure()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := public._require_player();
  d daily_counters := public._daily(v_uid);
  v_item record;
  v_item_json jsonb := null;
  r jsonb;
begin
  if d.treasure then
    return jsonb_build_object('result', null, 'state', public._state_json(v_uid));
  end if;
  if d.distance < public._cfgn('TREASURE', 'MIN_DISTANCE', 150) then
    raise exception 'treasure_not_ready';
  end if;
  update daily_counters set treasure = true where user_id = v_uid and day = d.day;

  if random() < public._cfgn('TREASURE', 'ITEM_CHANCE', 0.25) then
    select i.id, i.name into v_item from items i, player_state s
    where s.user_id = v_uid and i.price > 0 and i.rank_id is null and i.milestone is null and not (i.id = any (s.owned))
      and (i.event is null or i.event = public._active_event())
    order by random() limit 1;
    if found then
      update player_state set owned = array_append(owned, v_item.id) where user_id = v_uid;
      v_item_json := jsonb_build_object('id', v_item.id, 'name', v_item.name);
    end if;
  end if;

  r := public._apply_reward(v_uid, public._cfgn('TREASURE', 'XP', 15)::int, public._cfgn('TREASURE', 'COINS', 30)::int, 'treasure');
  return jsonb_build_object('result', jsonb_build_object('reward', r, 'item', v_item_json), 'state', public._state_json(v_uid));
end;
$$;
