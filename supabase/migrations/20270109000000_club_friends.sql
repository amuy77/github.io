-- お店でできた友だち ①: 合言葉で、友だちになる。
--
-- 店主の決めたこと（2026-12-24）:
--  - 友だちになれるのは、お店でとなりにいる人だけ。合言葉で友だちになる。さがす・すすめる機能は作らない
--  - メッセージのやりとりはできない（チャットは作らない）。伝言と「今いるよ」は、この次の区切りで作る
--  - 名前は、本名ではなく呼び名。友だちは、いつでもやめられる（相手には知らせない）
-- 作る側が決めたこと（いちばん慎重な形。変えたければ、ここを直す）:
--  - 合言葉を作る人も、入れる人も、その日にお店でスタンプをもらっていること（家にいるままでは、友だちになれない）
--  - おとなどうし・子どもどうしだけ（よその家の大人と子どもは、友だちにならない）
--  - スマホのない子の友だちは、おうちの人のスマホで、おうちの人がつなぐ（両方のおうちの人が、その場にいる）
--  - 1 人の友だちは 30 人まで。同じ家族とは、友だちにならない（家族は、家族のカードで）
--
-- 入れるもの:
--  - 表 club_friends … 友だちのつながり（だれとだれ、だけ。お店のメンバーにも、お客さんにも、表は見せない）
--  - 表 club_friend_codes / club_friend_tries … 合言葉（6 けた・10 分だけ・1 回だけ）と、まちがえた回数
--  - 関数 club_friend_code / club_friend_join / club_friend_remove … サーバー（受け口 club-auth）だけが呼べる。
--    受け口が、ログインした本人の id を確かめてから呼ぶ。アプリからは直接呼べない（家族のカードと同じ形）
--  - 関数 club_friends() … お客さんが直接呼べる、ただひとつの関数。受け取るものは無い。ログインした本人と、家族のカードにいる子の友だちだけを返す
--    相手について返すのは、呼び名だけ（会員番号・来た日・食べたものは返さない）
--
-- 前提: 20261221000000_club.sql・20261231000000_club_family.sql・20270101000000_club_kids.sql を先に当てること。
-- 何度流しても同じ結果になる。いまある表は、変えない。

create table if not exists public.club_friends (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  -- 合言葉を作ったほう。子どもの分なら、a_kid がその子で、a_user はその子をあずかっている大人（退会・子どもを消すと、いっしょに消える）
  a_user      uuid not null references public.club_members(user_id) on delete cascade,
  a_kid       uuid references public.club_kids(id) on delete cascade,
  -- 合言葉を入れたほう
  b_user      uuid not null references public.club_members(user_id) on delete cascade,
  b_kid       uuid references public.club_kids(id) on delete cascade,
  created_at  timestamptz not null default now(),
  -- おとなどうし・子どもどうしだけ
  constraint club_friends_same_kind check ((a_kid is null) = (b_kid is null)),
  constraint club_friends_not_self check (coalesce(a_kid, a_user) <> coalesce(b_kid, b_user))
);
-- 同じ 2 人は、1 つだけ（どちらが作っても）
create unique index if not exists club_friends_pair_idx on public.club_friends (least(coalesce(a_kid, a_user), coalesce(b_kid, b_user)), greatest(coalesce(a_kid, a_user), coalesce(b_kid, b_user)));
create index if not exists club_friends_a_idx on public.club_friends (coalesce(a_kid, a_user));
create index if not exists club_friends_b_idx on public.club_friends (coalesce(b_kid, b_user));

create table if not exists public.club_friend_codes (
  code        text primary key check (code ~ '^[0-9]{6}$'),
  -- 作った大人と、友だちになる人（kid_id が空 = 作った本人）
  user_id     uuid not null references public.club_members(user_id) on delete cascade,
  kid_id      uuid references public.club_kids(id) on delete cascade,
  expires_at  timestamptz not null,
  created_at  timestamptz not null default now()
);
create table if not exists public.club_friend_tries (
  user_id  uuid primary key references public.club_members(user_id) on delete cascade,
  n        integer not null default 0,
  since    timestamptz not null default now()
);

alter table public.club_friends enable row level security;
alter table public.club_friend_codes enable row level security;
alter table public.club_friend_tries enable row level security;
-- だれにも、表は見せない（お店のメンバーにも）。読むのも書くのも、下の関数だけ
revoke all on public.club_friends, public.club_friend_codes, public.club_friend_tries from public, anon, authenticated, club_member;

-- その人の家族が、今日（日本時間）お店でスタンプをもらっているか。関数の中だけで使う
create or replace function public.club_friend_here(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.club_visits v
    where v.user_id in (select public.club_household_of(p_user)) and v.day = (now() at time zone 'Asia/Tokyo')::date)
$$;
-- その人（大人の id か、子どもの id）の友だちの数。関数の中だけで使う
create or replace function public.club_friend_count(p_person uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select count(*) from public.club_friends f where p_person in (coalesce(f.a_kid, f.a_user), coalesce(f.b_kid, f.b_user))
$$;
revoke execute on function public.club_friend_here(uuid), public.club_friend_count(uuid) from public, anon, authenticated, club_member;

-- 合言葉を作る（前に作ったものは、使えなくなる）。p_kid: スマホのない子の分なら、その子
-- 返すもの: { ok: true, code, expires_at } / { ok: false, reason }
--   reason: no_member・no_kid（家族のカードにいない子）・not_today（今日、お店でスタンプをもらっていない）・full（30 人まで）・busy
create or replace function public.club_friend_code(p_user uuid, p_kid uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  c text;
  ends timestamptz := now() + interval '10 minutes';
  added integer := 0;
begin
  if not exists (select 1 from public.club_members where user_id = p_user) then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  if p_kid is not null and not exists (select 1 from public.club_kids k where k.id = p_kid and k.user_id in (select public.club_household_of(p_user))) then
    return jsonb_build_object('ok', false, 'reason', 'no_kid');
  end if;
  if not public.club_friend_here(p_user) then return jsonb_build_object('ok', false, 'reason', 'not_today'); end if;
  if public.club_friend_count(coalesce(p_kid, p_user)) >= 30 then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
  delete from public.club_friend_codes where user_id = p_user or expires_at < now();
  -- たまたま、ほかの人の合言葉と同じになったら、作り直す
  for i in 1..20 loop
    c := lpad((('x' || substr(md5(gen_random_uuid()::text), 1, 8))::bit(32)::bigint % 1000000)::text, 6, '0');
    insert into public.club_friend_codes (code, user_id, kid_id, expires_at) values (c, p_user, p_kid, ends) on conflict do nothing;
    get diagnostics added = row_count;
    exit when added > 0;
  end loop;
  if added = 0 then return jsonb_build_object('ok', false, 'reason', 'busy'); end if;
  return jsonb_build_object('ok', true, 'code', c, 'expires_at', ends);
end $$;

-- 合言葉で、友だちになる。p_kid: スマホのない子の分なら、その子
-- 返すもの: { ok: true, name（相手の呼び名）, already（もう友だちだった）} / { ok: false, reason }
--   reason: bad_code（ちがう・古い）・own_code（自分の家族の合言葉）・mismatch（おとなと子ども）・wait（まちがえすぎ。10 分待つ）
--           ・not_today・no_kid・full（自分が 30 人）・their_full（相手が 30 人）・no_member
create or replace function public.club_friend_join(p_user uuid, p_code text, p_kid uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  my_shop uuid;
  t record;
  c record;
  a_owner uuid;
  b_owner uuid;
  pa uuid;
  pb uuid;
  nm text;
begin
  select shop_id into my_shop from public.club_members where user_id = p_user;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  if p_kid is not null then
    select k.user_id into b_owner from public.club_kids k where k.id = p_kid and k.user_id in (select public.club_household_of(p_user));
    if not found then return jsonb_build_object('ok', false, 'reason', 'no_kid'); end if;
  else
    b_owner := p_user;
  end if;
  if not public.club_friend_here(p_user) then return jsonb_build_object('ok', false, 'reason', 'not_today'); end if;
  -- 当てずっぽうで友だちになれないように、10 分に 5 回まで
  select n, since into t from public.club_friend_tries where user_id = p_user for update;
  if found and t.since > now() - interval '10 minutes' and t.n >= 5 then return jsonb_build_object('ok', false, 'reason', 'wait'); end if;
  select fc.code, fc.user_id, fc.kid_id into c from public.club_friend_codes fc
    join public.club_members m on m.user_id = fc.user_id and m.shop_id = my_shop
    where fc.code = p_code and fc.expires_at > now() for update of fc;
  if not found then
    insert into public.club_friend_tries as x (user_id, n) values (p_user, 1)
    on conflict (user_id) do update set n = case when x.since > now() - interval '10 minutes' then x.n + 1 else 1 end, since = case when x.since > now() - interval '10 minutes' then x.since else now() end;
    return jsonb_build_object('ok', false, 'reason', 'bad_code');
  end if;
  if c.user_id in (select public.club_household_of(p_user)) then return jsonb_build_object('ok', false, 'reason', 'own_code'); end if;
  if (c.kid_id is null) <> (p_kid is null) then return jsonb_build_object('ok', false, 'reason', 'mismatch'); end if;
  if c.kid_id is not null then
    select k.user_id, k.name into a_owner, nm from public.club_kids k where k.id = c.kid_id;
  else
    select m.user_id, m.display_name into a_owner, nm from public.club_members m where m.user_id = c.user_id;
  end if;
  pa := coalesce(c.kid_id, c.user_id);
  pb := coalesce(p_kid, p_user);
  if exists (select 1 from public.club_friends f where least(coalesce(f.a_kid, f.a_user), coalesce(f.b_kid, f.b_user)) = least(pa, pb) and greatest(coalesce(f.a_kid, f.a_user), coalesce(f.b_kid, f.b_user)) = greatest(pa, pb)) then
    delete from public.club_friend_codes where code = p_code;
    delete from public.club_friend_tries where user_id = p_user;
    return jsonb_build_object('ok', true, 'name', nm, 'already', true);
  end if;
  if public.club_friend_count(pb) >= 30 then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
  if public.club_friend_count(pa) >= 30 then return jsonb_build_object('ok', false, 'reason', 'their_full'); end if;
  insert into public.club_friends (shop_id, a_user, a_kid, b_user, b_kid) values (my_shop, a_owner, c.kid_id, b_owner, p_kid);
  delete from public.club_friend_codes where code = p_code;
  delete from public.club_friend_tries where user_id = p_user;
  return jsonb_build_object('ok', true, 'name', nm, 'already', false);
end $$;

-- 自分と、家族のカードにいる子の、友だち。返すのは、つながりの id・だれの友だちか（mine: 空 = 自分・あれば、その子の id）・相手の呼び名だけ
-- （家族のほかの大人の友だちは、返さない。相手の会員番号・来た日・食べたものも、返さない）
create or replace function public.club_friend_list(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.user_id as person, null::uuid as kid from public.club_members m where m.user_id = p_user
    union all
    select k.id, k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))
  ), rows as (
    select f.id, f.created_at, me.kid as mine,
      case when me.person = coalesce(f.a_kid, f.a_user) then f.b_kid else f.a_kid end as o_kid,
      case when me.person = coalesce(f.a_kid, f.a_user) then f.b_user else f.a_user end as o_user
    from public.club_friends f
    join mine me on me.person in (coalesce(f.a_kid, f.a_user), coalesce(f.b_kid, f.b_user))
  )
  select jsonb_build_object('ok', true, 'friends', coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'mine', r.mine,
    'name', case when r.o_kid is not null then (select k.name from public.club_kids k where k.id = r.o_kid) else (select m.display_name from public.club_members m where m.user_id = r.o_user) end)
    order by r.created_at, r.id), '[]'::jsonb))
  from rows r
$$;

-- 友だちをやめる（自分の分か、家族のカードにいる子の分だけ）。相手には知らせない。もう無ければ、何もしない
create or replace function public.club_friend_remove(p_user uuid, p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.club_friends f where f.id = p_id and (
    (f.a_kid is null and p_user in (f.a_user, f.b_user))
    or f.a_kid in (select k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user)))
    or f.b_kid in (select k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))));
  return jsonb_build_object('ok', true);
end $$;

-- お客さんが、自分の友だちを読む（受け取るものは無い。だれの分かは、ログインの証明で決まる）
create or replace function public.club_friends() returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.club_friend_list(public.club_uid())
$$;

revoke execute on function public.club_friend_code(uuid, uuid), public.club_friend_join(uuid, text, uuid), public.club_friend_list(uuid), public.club_friend_remove(uuid, uuid) from public, anon, authenticated, club_member;
revoke execute on function public.club_friends() from public, anon, authenticated;
grant execute on function public.club_friends() to club_member;
grant execute on function public.club_friend_code(uuid, uuid), public.club_friend_join(uuid, text, uuid), public.club_friend_list(uuid), public.club_friend_remove(uuid, uuid) to service_role;
