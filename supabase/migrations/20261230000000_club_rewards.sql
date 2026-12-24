-- LaRa Club: スタンプのごほうび（10 個で 1 つ。お店で渡したら、スタッフが印をつける）
--   20261221000000_club.sql と 20261228000000_club_undo.sql のあとに当てる。何度流しても同じ結果になる
--   （club.sql や club_undo.sql を流しなおしたら、これも流しなおす: 下で club_checkin と club_checkin_undo に「ごほうび」の返事を足しているため）
--
-- 1 行 = 1 枚のカード（1 枚目 = 1〜10 個目…）のごほうびを渡した印。お客さんは自分の分を読めるだけ。書くのは下の関数だけ
-- 期限は無い。渡していない分は、ずっと残る。1 枚のマスの数 10 は、アプリの CARD_SIZE（src/club/stamps.ts）と同じにする
create table if not exists public.club_rewards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.club_members(user_id) on delete cascade,
  shop_id     uuid not null references public.shops(id) on delete cascade,
  card_no     integer not null check (card_no >= 1),
  staff_id    uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (user_id, card_no)
);
alter table public.club_rewards enable row level security;
revoke all on public.club_rewards from public, anon, authenticated, club_member;
-- だれが渡したかは、お店の中だけの話（お客さんには見せない）
grant select (card_no, created_at) on public.club_rewards to club_member;
grant select on public.club_rewards to authenticated;
drop policy if exists "club_rewards_select_own" on public.club_rewards;
drop policy if exists "club_rewards_select_staff" on public.club_rewards;
create policy "club_rewards_select_own" on public.club_rewards for select to club_member using (user_id = (select public.club_uid()));
create policy "club_rewards_select_staff" on public.club_rewards for select to authenticated using (shop_id in (select public.my_shop_ids()));

-- まだ渡していないごほうび: rewards = いくつ、reward_card = つぎに渡すカードの番号（無ければ null）。ほかの関数の中だけで使う
create or replace function public.club_reward_state(p_user uuid) returns jsonb
language sql stable set search_path = '' as $$
  with s as (
    select (select count(*) from public.club_visits v where v.user_id = p_user)::integer / 10 as full_cards,
           coalesce((select max(r.card_no) from public.club_rewards r where r.user_id = p_user), 0) as given
  )
  select jsonb_build_object('rewards', greatest(0, full_cards - given), 'reward_card', case when full_cards > given then given + 1 end) from s
$$;
revoke execute on function public.club_reward_state(uuid) from public, anon, authenticated;

-- 渡した印をつける。どのカードの分かを受け取るので、電波が切れて 2 回押しても、2 つ渡したことにはならない
create or replace function public.club_reward_give(p_member_no integer, p_card_no integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  staff uuid := auth.uid();
  sid uuid;
  m record;
  total integer;
  added integer := 0;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = staff order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  -- 2 台で同時に押しても順番に数えるように、会員の行をつかんでおく
  select cm.user_id, cm.display_name, cm.member_no into m from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  if (public.club_reward_state(m.user_id) ->> 'reward_card')::integer = p_card_no then
    insert into public.club_rewards (user_id, shop_id, card_no, staff_id) values (m.user_id, sid, p_card_no, staff);
    added := 1;
  elsif not exists (select 1 from public.club_rewards r where r.user_id = m.user_id and r.card_no = p_card_no) then
    return jsonb_build_object('ok', false, 'reason', 'not_yet');
  end if;
  select count(*) into total from public.club_visits v where v.user_id = m.user_id;
  return jsonb_build_object('ok', true, 'changed', added > 0, 'member_no', m.member_no, 'name', m.display_name, 'stamps', total) || public.club_reward_state(m.user_id);
end $$;

-- 押しまちがい: 今日つけた印だけ、いちばん新しいカードの分だけ取り消せる
create or replace function public.club_reward_undo(p_member_no integer, p_card_no integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid;
  m record;
  total integer;
  removed integer;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = auth.uid() order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  select cm.user_id, cm.display_name, cm.member_no into m from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  delete from public.club_rewards r where r.user_id = m.user_id and r.card_no = p_card_no
    and r.card_no = (select max(x.card_no) from public.club_rewards x where x.user_id = m.user_id)
    and (r.created_at at time zone 'Asia/Tokyo')::date = (now() at time zone 'Asia/Tokyo')::date;
  get diagnostics removed = row_count;
  select count(*) into total from public.club_visits v where v.user_id = m.user_id;
  return jsonb_build_object('ok', true, 'changed', removed > 0, 'member_no', m.member_no, 'name', m.display_name, 'stamps', total) || public.club_reward_state(m.user_id);
end $$;
revoke execute on function public.club_reward_give(integer, integer), public.club_reward_undo(integer, integer) from public, anon;
grant execute on function public.club_reward_give(integer, integer), public.club_reward_undo(integer, integer) to authenticated;

-- スタンプを押す・取り消すの返事に、ごほうびのことを足す（ほかは club.sql・club_undo.sql と同じ）
create or replace function public.club_checkin(p_member_no integer, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  staff uuid := auth.uid();
  sid uuid;
  m record;
  sec text;
  step bigint := floor(extract(epoch from now()) / 30)::bigint;
  hit boolean := false;
  today date := (now() at time zone 'Asia/Tokyo')::date;
  added integer;
  total integer;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = staff order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  if p_member_no is null or p_code is null or p_code !~ '^[0-9]{6}$' then return jsonb_build_object('ok', false, 'reason', 'bad_code'); end if;
  select cm.user_id, cm.display_name, cm.member_no into m from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  select s.qr_secret into sec from public.club_member_secrets s where s.user_id = m.user_id;
  if sec is null then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  -- 前後 1 分までは同じとみなす（スマホの時計のずれ・読むまでの間）
  for i in -2..2 loop
    if public.club_code(sec, step + i) = p_code then hit := true; end if;
  end loop;
  if not hit then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  insert into public.club_visits (user_id, shop_id, day, staff_id) values (m.user_id, sid, today, staff)
  on conflict (user_id, day) do nothing;
  get diagnostics added = row_count;
  select count(*) into total from public.club_visits v where v.user_id = m.user_id;
  return jsonb_build_object('ok', true, 'already', added = 0, 'member_no', m.member_no, 'name', m.display_name, 'stamps', total) || public.club_reward_state(m.user_id);
end $$;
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
  return jsonb_build_object('ok', true, 'removed', removed > 0, 'member_no', m.member_no, 'name', m.display_name, 'stamps', total) || public.club_reward_state(m.user_id);
end $$;
revoke execute on function public.club_checkin(integer, text), public.club_checkin_undo(integer) from public, anon;
grant execute on function public.club_checkin(integer, text), public.club_checkin_undo(integer) to authenticated;

notify pgrst, 'reload schema';
