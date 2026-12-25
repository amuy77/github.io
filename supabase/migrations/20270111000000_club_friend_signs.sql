-- お店でできた友だち ③: 「今いるよ」「行くよ」を、選んだ友だちにだけ見せる
--
-- 店主が決めたこと（2026-12-24。docs/lara-village.md）:
-- - 「今 LaRa にいるよ」「〇日に行くよ」を、友だちに見せられる。したい人だけ
-- - 見せるかどうかは、大人が決める。履歴は出さない
--
-- 作る側が決めたこと（docs/lara-village.md の「案」のとおり、ひかえめに。変えたければ言ってください）:
-- - はじめは、だれにも見えない。見せる友だちを、1 人ずつ選ぶ（こちらが選んだ相手にだけ見える。おたがいさまでなくてよい）
-- - 自分で押したときだけ出る（スタンプをもらっても、勝手には出ない）
-- - 「今いるよ」は、その日のスタンプをもらった人だけ。2 時間で消える（日をまたがない）
-- - 「行くよ」は、今日から 14 日先まで。日にちだけ（時間は付けない）。その日のおわりに消える
-- - 消えたものは、データベースからも消す（来る曜日や時間がたまると、待ちぶせに使えるので、記録を残さない）
-- - スマホに通知は出さない
--
-- 表は、お客さんにも、お店のメンバーにも読めない（読むのも書くのも、関数だけ）。

-- 見せてよい友だち（つながりの、こちらの側が「見せる」と選んだ印）
create table if not exists public.club_friend_shows (
  friend_id   uuid not null references public.club_friends(id) on delete cascade,
  -- 見せるのは、つながりの a の側か（false = b の側）
  from_a      boolean not null,
  created_at  timestamptz not null default now(),
  primary key (friend_id, from_a)
);

-- いま出している知らせ（1 人につき、「今いるよ」と「行くよ」を 1 つずつまで）
create table if not exists public.club_friend_signs (
  -- だれの知らせか（おとなは user_id、スマホのない子は、その子の id）
  person      uuid not null,
  -- 出した人（おとな）。その人が退会すると、消える
  user_id     uuid not null references public.club_members(user_id) on delete cascade,
  kid_id      uuid references public.club_kids(id) on delete cascade,
  kind        text not null check (kind in ('here', 'coming')),
  day         date not null,
  -- この時刻をすぎたら、見せない・消す
  until       timestamptz not null,
  primary key (person, kind),
  constraint club_friend_signs_person check (person = coalesce(kid_id, user_id))
);
create index if not exists club_friend_signs_until_idx on public.club_friend_signs(until);

alter table public.club_friend_shows enable row level security;
alter table public.club_friend_signs enable row level security;
revoke all on public.club_friend_shows, public.club_friend_signs from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'club_member') then
    revoke all on public.club_friend_shows, public.club_friend_signs from club_member;
  end if;
end $$;

-- つながりの、どちらの側か（自分の友だちか、家族のカードにいる子の友だち）。自分の分でなければ null。関数の中だけで使う
create or replace function public.club_friend_side(p_user uuid, p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when f.a_kid is null then case when f.a_user = p_user then true when f.b_user = p_user then false end
    when f.a_kid in (select k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))) then true
    when f.b_kid in (select k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))) then false
  end
  from public.club_friends f where f.id = p_id
$$;

-- この友だちに、「今いるよ」「行くよ」を見せる・見せない
-- 返すもの: { ok: true } / { ok: false, reason: no_member | no_friend }
create or replace function public.club_friend_show(p_user uuid, p_id uuid, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare side_a boolean;
begin
  if not exists (select 1 from public.club_members m where m.user_id = p_user) then
    return jsonb_build_object('ok', false, 'reason', 'no_member');
  end if;
  side_a := public.club_friend_side(p_user, p_id);
  if side_a is null then return jsonb_build_object('ok', false, 'reason', 'no_friend'); end if;
  if coalesce(p_on, false) then
    insert into public.club_friend_shows (friend_id, from_a) values (p_id, side_a) on conflict do nothing;
  else
    delete from public.club_friend_shows s where s.friend_id = p_id and s.from_a = side_a;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- 「今いるよ」（p_kind = here）・「行くよ」（coming。p_day = 行く日）を出す・取り消す（p_on = false）。p_kid: スマホのない子の分なら、その子
-- 返すもの: { ok: true } / { ok: false, reason: no_member | no_kid | bad_sign | not_today | bad_day }
create or replace function public.club_friend_sign(p_user uuid, p_kind text, p_on boolean default true, p_day date default null, p_kid uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Tokyo')::date;
  who uuid := coalesce(p_kid, p_user);
begin
  if not exists (select 1 from public.club_members m where m.user_id = p_user) then
    return jsonb_build_object('ok', false, 'reason', 'no_member');
  end if;
  if p_kid is not null and not exists (select 1 from public.club_kids k where k.id = p_kid and k.user_id in (select public.club_household_of(p_user))) then
    return jsonb_build_object('ok', false, 'reason', 'no_kid');
  end if;
  if p_kind is null or p_kind not in ('here', 'coming') then return jsonb_build_object('ok', false, 'reason', 'bad_sign'); end if;
  -- 古くなったものは、ここで消す（記録を残さない）
  delete from public.club_friend_signs s where s.until <= now();

  if not coalesce(p_on, false) then
    delete from public.club_friend_signs s where s.person = who and s.kind = p_kind;
    return jsonb_build_object('ok', true);
  end if;
  if p_kind = 'here' then
    if not public.club_friend_here(p_user) then return jsonb_build_object('ok', false, 'reason', 'not_today'); end if;
    insert into public.club_friend_signs (person, user_id, kid_id, kind, day, until)
      values (who, p_user, p_kid, 'here', today, least(now() + interval '2 hours', (today + 1)::timestamp at time zone 'Asia/Tokyo'))
      on conflict (person, kind) do update set user_id = excluded.user_id, day = excluded.day, until = excluded.until;
  else
    if p_day is null or p_day < today or p_day > today + 14 then return jsonb_build_object('ok', false, 'reason', 'bad_day'); end if;
    insert into public.club_friend_signs (person, user_id, kid_id, kind, day, until)
      values (who, p_user, p_kid, 'coming', p_day, (p_day + 1)::timestamp at time zone 'Asia/Tokyo')
      on conflict (person, kind) do update set user_id = excluded.user_id, day = excluded.day, until = excluded.until;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- 友だちの一覧に、知らせを足す（読むたびに、古くなった知らせを消す）。
-- friends[].show: こちらが、この友だちに見せると選んでいる
-- friends[].here / coming: 相手が出していて、相手がこちらに見せると選んでいるもの（coming は、行く日）
-- signs: 自分と、家族のカードにいる子が、いま出しているもの（mine: null = 自分。here: 消える時刻。coming: 行く日）
create or replace function public.club_friend_list(p_user uuid) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  out_friends jsonb;
  out_signs jsonb;
begin
  delete from public.club_friend_signs s where s.until <= now();

  with mine as (
    select m.user_id as person, null::uuid as kid from public.club_members m where m.user_id = p_user
    union all
    select k.id, k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))
  ), rows as (
    select f.id, f.created_at, me.kid as mine,
      me.person = coalesce(f.a_kid, f.a_user) as side_a,
      case when me.person = coalesce(f.a_kid, f.a_user) then coalesce(f.b_kid, f.b_user) else coalesce(f.a_kid, f.a_user) end as other,
      case when me.person = coalesce(f.a_kid, f.a_user) then f.b_kid else f.a_kid end as o_kid,
      case when me.person = coalesce(f.a_kid, f.a_user) then f.b_user else f.a_user end as o_user
    from public.club_friends f
    join mine me on me.person in (coalesce(f.a_kid, f.a_user), coalesce(f.b_kid, f.b_user))
  ), seen as (
    -- 相手が、こちらに見せると選んでいるときだけ
    select r.id,
      exists (select 1 from public.club_friend_signs s where s.person = r.other and s.kind = 'here' and s.until > now()) as here,
      (select s.day from public.club_friend_signs s where s.person = r.other and s.kind = 'coming' and s.until > now()) as coming
    from rows r
    where exists (select 1 from public.club_friend_shows w where w.friend_id = r.id and w.from_a <> r.side_a)
  )
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'sent', (select n.note from public.club_friend_notes n where n.friend_id = r.id and n.from_a = r.side_a),
      'got', (select n.note from public.club_friend_notes n where n.friend_id = r.id and n.from_a <> r.side_a
        and exists (select 1 from public.club_visits v
          where v.user_id in (select public.club_household_of(p_user)) and v.created_at > n.created_at)),
      'show', case when exists (select 1 from public.club_friend_shows w where w.friend_id = r.id and w.from_a = r.side_a) then true end,
      'here', (select case when s.here then true end from seen s where s.id = r.id),
      'coming', (select s.coming from seen s where s.id = r.id))
    ) || jsonb_build_object('id', r.id, 'mine', r.mine,
      'name', case when r.o_kid is not null then (select k.name from public.club_kids k where k.id = r.o_kid) else (select m.display_name from public.club_members m where m.user_id = r.o_user) end)
    order by r.created_at, r.id), '[]'::jsonb)
  into out_friends from rows r;

  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'here', (select s.until from public.club_friend_signs s where s.person = me.person and s.kind = 'here'),
      'coming', (select s.day from public.club_friend_signs s where s.person = me.person and s.kind = 'coming'))
    ) || jsonb_build_object('mine', me.kid) order by me.kid nulls first)
  into out_signs
  from (
    select m.user_id as person, null::uuid as kid from public.club_members m where m.user_id = p_user
    union all
    select k.id, k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))
  ) me
  where exists (select 1 from public.club_friend_signs s where s.person = me.person);

  return jsonb_build_object('ok', true, 'friends', out_friends) || case when out_signs is null then '{}'::jsonb else jsonb_build_object('signs', out_signs) end;
end $$;

-- 読むたびに古い知らせを消すので、「読むだけ」の印（stable）をはずす
create or replace function public.club_friends() returns jsonb
language sql volatile security definer set search_path = '' as $$
  select public.club_friend_list(public.club_uid())
$$;

revoke execute on function public.club_friend_side(uuid, uuid), public.club_friend_show(uuid, uuid, boolean), public.club_friend_sign(uuid, text, boolean, date, uuid), public.club_friend_list(uuid) from public, anon, authenticated;
revoke execute on function public.club_friends() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'club_member') then
    revoke execute on function public.club_friend_side(uuid, uuid), public.club_friend_show(uuid, uuid, boolean), public.club_friend_sign(uuid, text, boolean, date, uuid), public.club_friend_list(uuid) from club_member;
    grant execute on function public.club_friends() to club_member;
  end if;
end $$;
grant execute on function public.club_friend_show(uuid, uuid, boolean), public.club_friend_sign(uuid, text, boolean, date, uuid), public.club_friend_list(uuid) to service_role;
