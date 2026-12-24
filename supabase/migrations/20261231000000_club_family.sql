-- LaRa Club: 家族で 1 枚のカード（家族で来たら、スタンプは 1 回に 1 個）
--   20261221000000_club.sql・20261228000000_club_undo.sql・20261229000000_club_tree.sql・20261230000000_club_rewards.sql のあとに当てる。何度流しても同じ結果になる
--   （上の 4 つのどれかを流しなおしたら、これも流しなおす: 下で、スタンプとごほうびの関数を「家族で数える」形に作り直しているため）
--
-- 決まり:
--  - 会員証（QR と会員番号）は、今まで通り 1 人に 1 つ。家族のだれの会員証を読んでも、同じ 1 枚のカードにスタンプがたまる
--  - スタンプの行（club_visits）は、押してもらった人のまま動かさない。家族の数 = 家族のだれかが来た日の数（同じ日は 1 個）。
--    だから、家族からぬけると、それぞれ自分の分に戻る（だれの分も消えない）
--  - ごほうびも、家族で渡した数を数える。10 個で 1 つなのは、1 人のときと同じ
--  - 家族に入るには、家族のだれかのスマホに出る「合言葉」（6 けた・10 分だけ・1 回だけ）がいる
--  - 家族どうしで見えるのは、呼び名と会員番号と、家族のスタンプの日。だれが来た日かは見えない。会員証の合言葉のもとと、遊んだ記録は、今まで通り本人だけ

create table if not exists public.club_families (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  created_at  timestamptz not null default now()
);
alter table public.club_members add column if not exists family_id uuid references public.club_families(id) on delete set null;
create index if not exists club_members_family_idx on public.club_members(family_id) where family_id is not null;

-- 合言葉（1 人に 1 つ。新しく作ると、前のは使えなくなる）と、まちがえた回数。どちらもサーバーだけがさわる
create table if not exists public.club_family_codes (
  code        text primary key check (code ~ '^[0-9]{6}$'),
  made_by     uuid not null unique references public.club_members(user_id) on delete cascade,
  expires_at  timestamptz not null
);
create table if not exists public.club_family_tries (
  user_id  uuid primary key references public.club_members(user_id) on delete cascade,
  n        integer not null default 0,
  since    timestamptz not null default now()
);
alter table public.club_families enable row level security;
alter table public.club_family_codes enable row level security;
alter table public.club_family_tries enable row level security;
revoke all on public.club_families, public.club_family_codes, public.club_family_tries from public, anon, authenticated, club_member;

-- ===== 1) 同じカードを使う人 =====
-- その人と、その人の家族（家族に入っていなければ、本人だけ）。ほかの関数の中だけで使う
create or replace function public.club_household_of(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.user_id from public.club_members me join public.club_members m on m.user_id = me.user_id or m.family_id = me.family_id
  where me.user_id = p_user
$$;
revoke execute on function public.club_household_of(uuid) from public, anon, authenticated;
-- ログインしている本人の分だけ。下の「だれが何を読めるか」で使う。
-- お客さんが呼べる、持ち主の権限で動く関数は、これ 1 つだけ（受け取るものは無く、返すのは自分の家族の id だけ）
create or replace function public.club_household() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select public.club_household_of(public.club_uid())
$$;
revoke execute on function public.club_household() from public, anon, authenticated;
grant execute on function public.club_household() to club_member;

-- ===== 2) お客さんが読めるもの: 自分の分 → 自分の家族の分 =====
drop policy if exists "club_members_select_own" on public.club_members;
drop policy if exists "club_visits_select_own" on public.club_visits;
drop policy if exists "club_rewards_select_own" on public.club_rewards;
create policy "club_members_select_own" on public.club_members for select to club_member using (user_id in (select public.club_household()));
create policy "club_visits_select_own" on public.club_visits for select to club_member using (user_id in (select public.club_household()));
create policy "club_rewards_select_own" on public.club_rewards for select to club_member using (user_id in (select public.club_household()));
-- だれが来た日か・だれが押したかは、家族にも見せない（呼び名を変えられるのも、今まで通り自分だけ）
revoke select on public.club_visits from club_member;
grant select (id, day, created_at) on public.club_visits to club_member;

-- ===== 3) 合言葉を作る・入る・ぬける =====
-- 受け口の関数（Edge Function club-auth）が、ログインした本人の id を確かめてから呼ぶ。アプリからは直接呼べない
create or replace function public.club_family_code(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c text;
  ends timestamptz := now() + interval '10 minutes';
  added integer := 0;
begin
  if not exists (select 1 from public.club_members where user_id = p_user) then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  if (select count(*) from public.club_household_of(p_user)) >= 8 then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
  delete from public.club_family_codes where made_by = p_user or expires_at < now();
  -- たまたま、ほかの人の合言葉と同じになったら、作り直す
  for i in 1..20 loop
    c := lpad((('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint % 1000000)::text, 6, '0');
    insert into public.club_family_codes (code, made_by, expires_at) values (c, p_user, ends) on conflict do nothing;
    get diagnostics added = row_count;
    exit when added > 0;
  end loop;
  if added = 0 then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
  return jsonb_build_object('ok', true, 'code', c, 'expires_at', ends);
end $$;

-- 返すもの: { ok: true } / { ok: false, reason }
--   reason: bad_code（ちがう・古い）・own_code（自分の合言葉）・wait（まちがえすぎ。10 分待つ）・in_family（もうほかの家族に入っている）・full（8 人まで）・no_member
create or replace function public.club_family_join(p_user uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me record;
  host record;
  maker uuid;
  t record;
  fid uuid;
begin
  -- 当てずっぽうで入れないように、10 分に 5 回まで
  select n, since into t from public.club_family_tries where user_id = p_user for update;
  if found and t.since > now() - interval '10 minutes' and t.n >= 5 then return jsonb_build_object('ok', false, 'reason', 'wait'); end if;
  select made_by into maker from public.club_family_codes where code = p_code and expires_at > now() for update;
  if maker = p_user then return jsonb_build_object('ok', false, 'reason', 'own_code'); end if;
  -- 2 人が同時に入れあっても止まらないように、同じ順番でつかむ
  perform 1 from public.club_members where user_id in (p_user, maker) order by user_id for update;
  select user_id, shop_id, family_id into me from public.club_members where user_id = p_user;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  select user_id, shop_id, family_id into host from public.club_members where user_id = maker and shop_id = me.shop_id;
  if not found then
    insert into public.club_family_tries as x (user_id, n) values (p_user, 1)
    on conflict (user_id) do update set n = case when x.since > now() - interval '10 minutes' then x.n + 1 else 1 end, since = case when x.since > now() - interval '10 minutes' then x.since else now() end;
    return jsonb_build_object('ok', false, 'reason', 'bad_code');
  end if;
  if maker not in (select public.club_household_of(p_user)) then
    if (select count(*) from public.club_household_of(p_user)) > 1 then return jsonb_build_object('ok', false, 'reason', 'in_family'); end if;
    if (select count(*) from public.club_household_of(maker)) >= 8 then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
    fid := host.family_id;
    if fid is null then
      insert into public.club_families (shop_id) values (me.shop_id) returning id into fid;
      update public.club_members set family_id = fid where user_id = maker;
    end if;
    update public.club_members set family_id = fid where user_id = p_user;
  end if;
  delete from public.club_family_codes where code = p_code;
  delete from public.club_family_tries where user_id = p_user;
  return jsonb_build_object('ok', true);
end $$;

-- ぬける（p_who を渡すと、家族のその人をはずす）。スタンプもごほうびの印も動かさない。残りが 1 人になったら、家族もおしまい
create or replace function public.club_family_leave(p_user uuid, p_who uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := coalesce(p_who, p_user);
  fid uuid;
begin
  select family_id into fid from public.club_members where user_id = p_user for update;
  if fid is null or who not in (select public.club_household_of(p_user)) then return jsonb_build_object('ok', false, 'reason', 'no_family'); end if;
  update public.club_members set family_id = null where user_id = who;
  -- ぬけた人が作った合言葉で、もう一度つながってしまわないように
  delete from public.club_family_codes where made_by = who;
  if (select count(*) from public.club_members where family_id = fid) < 2 then delete from public.club_families where id = fid; end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.club_family_code(uuid), public.club_family_join(uuid, text), public.club_family_leave(uuid, uuid) from public, anon, authenticated;
grant execute on function public.club_family_code(uuid), public.club_family_join(uuid, text), public.club_family_leave(uuid, uuid) to service_role;

-- ===== 4) スタンプとごほうびを、家族で数える =====
-- 渡した印は、家族の中で数える（同じ番号の印が 2 人にあってもよい）。2 つ渡らないようにするのは、下の関数（家族の行をつかんでから数える）
alter table public.club_rewards drop constraint if exists club_rewards_user_id_card_no_key;
create index if not exists club_rewards_user_idx on public.club_rewards(user_id);

-- まだ渡していないごほうび: rewards = いくつ、reward_card = つぎに渡すのは何枚目のカードの分か（無ければ null）
create or replace function public.club_reward_state(p_user uuid) returns jsonb
language sql stable set search_path = '' as $$
  with h as (select public.club_household_of(p_user) as user_id), s as (
    select (select count(distinct v.day) from public.club_visits v where v.user_id in (select user_id from h))::integer / 10 as full_cards,
           (select count(*) from public.club_rewards r where r.user_id in (select user_id from h))::integer as given
  )
  select jsonb_build_object('rewards', greatest(0, full_cards - given), 'reward_card', case when full_cards > given then given + 1 end) from s
$$;
revoke execute on function public.club_reward_state(uuid) from public, anon, authenticated;

-- 会員の、いまのようす（スタンプの関数の返事にのせる）。family: 家族で 1 枚のカードか
create or replace function public.club_card_state(p_user uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('member_no', m.member_no, 'name', m.display_name,
    'stamps', (select count(distinct v.day) from public.club_visits v where v.user_id in (select public.club_household_of(p_user))),
    'family', (select count(*) from public.club_household_of(p_user)) > 1) || public.club_reward_state(p_user)
  from public.club_members m where m.user_id = p_user
$$;
revoke execute on function public.club_card_state(uuid) from public, anon, authenticated;

-- スタンプを押す（返すものは今までと同じ + family）
create or replace function public.club_checkin(p_member_no integer, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  staff uuid := auth.uid();
  sid uuid;
  who uuid;
  sec text;
  step bigint := floor(extract(epoch from now()) / 30)::bigint;
  hit boolean := false;
  today date := (now() at time zone 'Asia/Tokyo')::date;
  added integer := 0;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = staff order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  if p_member_no is null or p_code is null or p_code !~ '^[0-9]{6}$' then return jsonb_build_object('ok', false, 'reason', 'bad_code'); end if;
  select cm.user_id into who from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  select s.qr_secret into sec from public.club_member_secrets s where s.user_id = who;
  if sec is null then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  -- 前後 1 分までは同じとみなす（スマホの時計のずれ・読むまでの間）
  for i in -2..2 loop
    if public.club_code(sec, step + i) = p_code then hit := true; end if;
  end loop;
  if not hit then return jsonb_build_object('ok', false, 'reason', 'expired'); end if;
  -- 家族の 2 人の会員証を同時に読んでも、1 個だけになるように、家族の行をつかんでから数える
  perform 1 from public.club_members cm where cm.user_id in (select public.club_household_of(who)) order by cm.user_id for update;
  if not exists (select 1 from public.club_visits v where v.day = today and v.user_id in (select public.club_household_of(who))) then
    insert into public.club_visits (user_id, shop_id, day, staff_id) values (who, sid, today, staff) on conflict (user_id, day) do nothing;
    get diagnostics added = row_count;
  end if;
  return jsonb_build_object('ok', true, 'already', added = 0) || public.club_card_state(who);
end $$;

-- 押しまちがいを取り消す（日本時間の今日の分だけ。家族の今日の 1 個が消える）
create or replace function public.club_checkin_undo(p_member_no integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid;
  who uuid;
  removed integer;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = auth.uid() order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  select cm.user_id into who from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  delete from public.club_visits v where v.user_id in (select public.club_household_of(who)) and v.shop_id = sid and v.day = (now() at time zone 'Asia/Tokyo')::date;
  get diagnostics removed = row_count;
  return jsonb_build_object('ok', true, 'removed', removed > 0) || public.club_card_state(who);
end $$;

-- ごほうびを渡した印をつける。何枚目のカードの分かを受け取るので、電波が切れて 2 回押しても、2 つ渡したことにはならない
create or replace function public.club_reward_give(p_member_no integer, p_card_no integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  staff uuid := auth.uid();
  sid uuid;
  who uuid;
  added integer := 0;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = staff order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  select cm.user_id into who from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  -- 2 台で同時に押しても順番に数えるように、家族の行をつかんでおく
  perform 1 from public.club_members cm where cm.user_id in (select public.club_household_of(who)) order by cm.user_id for update;
  if (public.club_reward_state(who) ->> 'reward_card')::integer = p_card_no then
    insert into public.club_rewards (user_id, shop_id, card_no, staff_id) values (who, sid, p_card_no, staff);
    added := 1;
  elsif p_card_no is null or p_card_no < 1 or p_card_no > (select count(*) from public.club_rewards r where r.user_id in (select public.club_household_of(who))) then
    return jsonb_build_object('ok', false, 'reason', 'not_yet');
  end if;
  return jsonb_build_object('ok', true, 'changed', added > 0) || public.club_card_state(who);
end $$;

-- 押しまちがい: 今日つけた印だけ、いちばん新しいカードの分だけ取り消せる
create or replace function public.club_reward_undo(p_member_no integer, p_card_no integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  sid uuid;
  who uuid;
  removed integer := 0;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = auth.uid() order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  select cm.user_id into who from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  perform 1 from public.club_members cm where cm.user_id in (select public.club_household_of(who)) order by cm.user_id for update;
  if p_card_no = (select count(*) from public.club_rewards r where r.user_id in (select public.club_household_of(who))) then
    delete from public.club_rewards r
      where r.id = (select x.id from public.club_rewards x where x.user_id in (select public.club_household_of(who)) order by x.created_at desc, x.card_no desc limit 1)
        and (r.created_at at time zone 'Asia/Tokyo')::date = (now() at time zone 'Asia/Tokyo')::date;
    get diagnostics removed = row_count;
  end if;
  return jsonb_build_object('ok', true, 'changed', removed > 0) || public.club_card_state(who);
end $$;
revoke execute on function public.club_checkin(integer, text), public.club_checkin_undo(integer), public.club_reward_give(integer, integer), public.club_reward_undo(integer, integer) from public, anon;
grant execute on function public.club_checkin(integer, text), public.club_checkin_undo(integer), public.club_reward_give(integer, integer), public.club_reward_undo(integer, integer) to authenticated;

notify pgrst, 'reload schema';
