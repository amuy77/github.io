-- お店でできた友だち ②: 伝言（選ぶ言葉）
--
-- 店主が決めたこと（2026-12-24。docs/lara-village.md）:
-- - メッセージのやりとりはできない（チャットは作らない）
-- - お店に来たときだけ、伝言を残せる。相手は、次にお店に来たときに見られる
-- - 子どもは、言葉から選ぶ（文字は打てない）。個人情報とあぶないことは書けない
--
-- 作る側が決めたこと（変えたければ言ってください）:
-- - はじめは、おとなも子どもも「選ぶ言葉」だけ（1 通に 3 つまで）。おとなの自由な文は、この次
-- - あずかるのは、友だち 1 人につき 1 通。出し直すと、前のものと入れかわる（たまらない = チャットにならない）
-- - 相手が見られるのは、伝言を残した「あと」に、相手の家族がスタンプをもらってから
--   （同じ日に先に来ていた人には、次に来た日にわたす。家にいる人どうしで、やりとりにならないように）
-- - 読んだかどうかは、残した人に知らせない。いつ残したかも、相手に見せない（来た日が分かってしまうので）
-- - 残した伝言は、いつでも取り消せる。友だちをはずすと、伝言も消える
--
-- データベースが覚えるのは、言葉の「番号」だけ（文そのものは、アプリが持っている）。
-- 知らない番号は、受け取った側のアプリが出さない。だから、番号のところに文を入れても、相手には見えない。
-- 表は、お客さんにも、お店のメンバーにも読めない（読むのも書くのも、関数だけ）。

-- 伝言の形: { "w": ["hi", "ate:<メニューの id>", …（1〜3 個）], "m": true（宮崎弁で出す。無くてもよい） }
create or replace function public.club_friend_note_ok(n jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when n is null or jsonb_typeof(n) <> 'object' then false
    when jsonb_typeof(n -> 'w') is distinct from 'array' then false
    when (n - 'w' - 'm') <> '{}'::jsonb then false
    when n ? 'm' and jsonb_typeof(n -> 'm') <> 'boolean' then false
    when jsonb_array_length(n -> 'w') not between 1 and 3 then false
    else not exists (select 1 from jsonb_array_elements(n -> 'w') e
      where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^[a-z0-9_]{1,24}(:[a-z0-9_-]{1,40})?$')
  end
$$;
revoke execute on function public.club_friend_note_ok(jsonb) from public, anon, authenticated;

create table if not exists public.club_friend_notes (
  friend_id   uuid not null references public.club_friends(id) on delete cascade,
  -- 残したのは、つながりの a の側か（false = b の側）
  from_a      boolean not null,
  note        jsonb not null,
  created_at  timestamptz not null default now(),
  primary key (friend_id, from_a),
  constraint club_friend_notes_shape check (public.club_friend_note_ok(note))
);
alter table public.club_friend_notes enable row level security;
revoke all on public.club_friend_notes from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'club_member') then
    revoke all on public.club_friend_notes from club_member;
  end if;
end $$;

-- 伝言を残す・取り消す（p_note が null = 取り消す）。自分の友だちか、家族のカードにいる子の友だちにだけ。
-- 残せるのは、お店に来た日だけ。取り消すのは、いつでも
-- 返すもの: { ok: true } / { ok: false, reason: no_member | no_friend | bad_note | not_today }
create or replace function public.club_friend_note(p_user uuid, p_id uuid, p_note jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  f public.club_friends;
  side_a boolean;
begin
  if not exists (select 1 from public.club_members m where m.user_id = p_user) then
    return jsonb_build_object('ok', false, 'reason', 'no_member');
  end if;
  select * into f from public.club_friends x where x.id = p_id;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_friend'); end if;
  if f.a_kid is null then
    side_a := case when f.a_user = p_user then true when f.b_user = p_user then false end;
  else
    side_a := case
      when f.a_kid in (select k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))) then true
      when f.b_kid in (select k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))) then false end;
  end if;
  if side_a is null then return jsonb_build_object('ok', false, 'reason', 'no_friend'); end if;

  if p_note is null then
    delete from public.club_friend_notes n where n.friend_id = p_id and n.from_a = side_a;
    return jsonb_build_object('ok', true);
  end if;
  if not public.club_friend_note_ok(p_note) then return jsonb_build_object('ok', false, 'reason', 'bad_note'); end if;
  if not public.club_friend_here(p_user) then return jsonb_build_object('ok', false, 'reason', 'not_today'); end if;
  insert into public.club_friend_notes (friend_id, from_a, note) values (p_id, side_a, p_note)
    on conflict (friend_id, from_a) do update set note = excluded.note, created_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- 友だちの一覧に、伝言を足す。
-- sent: 自分（か、その子）が残して、あずかってもらっている伝言。相手が見たかどうかは、分からない
-- got: 相手が残した伝言。残した「あと」に、こちらの家族がスタンプをもらっていれば、出る
create or replace function public.club_friend_list(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select m.user_id as person, null::uuid as kid from public.club_members m where m.user_id = p_user
    union all
    select k.id, k.id from public.club_kids k where k.user_id in (select public.club_household_of(p_user))
  ), rows as (
    select f.id, f.created_at, me.kid as mine,
      me.person = coalesce(f.a_kid, f.a_user) as side_a,
      case when me.person = coalesce(f.a_kid, f.a_user) then f.b_kid else f.a_kid end as o_kid,
      case when me.person = coalesce(f.a_kid, f.a_user) then f.b_user else f.a_user end as o_user
    from public.club_friends f
    join mine me on me.person in (coalesce(f.a_kid, f.a_user), coalesce(f.b_kid, f.b_user))
  )
  select jsonb_build_object('ok', true, 'friends', coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'sent', (select n.note from public.club_friend_notes n where n.friend_id = r.id and n.from_a = r.side_a),
      'got', (select n.note from public.club_friend_notes n where n.friend_id = r.id and n.from_a <> r.side_a
        and exists (select 1 from public.club_visits v
          where v.user_id in (select public.club_household_of(p_user)) and v.created_at > n.created_at)))
    ) || jsonb_build_object('id', r.id, 'mine', r.mine,
      'name', case when r.o_kid is not null then (select k.name from public.club_kids k where k.id = r.o_kid) else (select m.display_name from public.club_members m where m.user_id = r.o_user) end)
    order by r.created_at, r.id), '[]'::jsonb))
  from rows r
$$;

revoke execute on function public.club_friend_note(uuid, uuid, jsonb), public.club_friend_list(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'club_member') then
    revoke execute on function public.club_friend_note(uuid, uuid, jsonb), public.club_friend_note_ok(jsonb), public.club_friend_list(uuid) from club_member;
  end if;
end $$;
grant execute on function public.club_friend_note(uuid, uuid, jsonb), public.club_friend_note_ok(jsonb), public.club_friend_list(uuid) to service_role;
