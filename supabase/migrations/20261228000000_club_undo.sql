-- LaRa Club: 押しまちがえたスタンプを取り消す（お店の人だけ・今日の分だけ）。
--   20261221000000_club.sql のあとに当てる。何度流しても同じ結果になる
create or replace function public.club_checkin_undo(p_member_no integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid;
  m record;
  removed integer;
  total integer;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = auth.uid() order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  select cm.user_id, cm.display_name, cm.member_no into m from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  -- 消せるのは、日本時間の今日の 1 個だけ（前の日までのスタンプは、画面からは消えない）
  delete from public.club_visits v where v.user_id = m.user_id and v.shop_id = sid and v.day = (now() at time zone 'Asia/Tokyo')::date;
  get diagnostics removed = row_count;
  select count(*) into total from public.club_visits v where v.user_id = m.user_id;
  return jsonb_build_object('ok', true, 'removed', removed > 0, 'member_no', m.member_no, 'name', m.display_name, 'stamps', total);
end $$;
revoke execute on function public.club_checkin_undo(integer) from public, anon;
grant execute on function public.club_checkin_undo(integer) to authenticated;
