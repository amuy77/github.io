-- LaRa Club（お客さん用アプリ）の土台: 会員と、来店スタンプ。
--
-- いちばん大事な決まり: お客さんは「club_member」という別の役割でデータベースに入る。
--   お店の表（レシピ・きろく・お知らせ…）や Planner の表・写真置き場は、authenticated（スタッフ）にしか許可が無い。
--   だからお客さんのアカウントからは 1 行も見えず、1 行も書けない（この先お店側に表を足しても、何もしなければ入れない）。
--   お客さんに見せるものは「club_member に許可したもの」だけ。足すときは、この下と同じ書き方で 1 つずつ許可する。
-- 何度流しても同じ結果になる。DELETE はしない。

-- ===== 1) お客さんの役割 =====
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'club_member') then create role club_member nologin noinherit; end if;
end $$;
-- API（PostgREST）は、ログインした人の役割に切り替えてから読む。切り替えられるように入れておく
grant club_member to authenticator;
grant usage on schema public to club_member;

-- ログインしている人の id（auth.uid() と同じ読み方。お客さんの役割は auth スキーマに入れないので、こちらを使う）
create or replace function public.club_uid() returns uuid
language sql stable set search_path = '' as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
revoke execute on function public.club_uid() from public, anon;
grant execute on function public.club_uid() to club_member, authenticated;

-- ===== 2) 登録の門 =====
-- 今まで: 許可リスト（allowed_emails）の人だけ登録できる = スタッフ。
-- これから: それに加えて、LINE ログインの受け口（Edge Function club-auth）が直前に切った「入場券」のある人 = お客さん。
-- 入場券の表は API からは見えない（ポリシー無し）。だれかが勝手にメールとパスワードで登録することは、今まで通りできない。
create table if not exists public.club_signup_tickets (
  email       text primary key check (email = lower(email) and length(email) <= 200),
  created_at  timestamptz not null default now()
);
alter table public.club_signup_tickets enable row level security;
revoke all on public.club_signup_tickets from anon, authenticated;

create or replace function public.check_allowed_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null and exists (select 1 from public.allowed_emails a where lower(a.email) = lower(new.email)) then
    return new;
  end if;
  if new.email is not null and exists (select 1 from public.club_signup_tickets t where t.email = lower(new.email)) then
    return new;
  end if;
  raise exception 'email not allowed: %', new.email using errcode = 'P0001';
end $$;
revoke execute on function public.check_allowed_email() from public, anon, authenticated;

-- ===== 3) 会員・ひみつ・来店 =====
create sequence if not exists public.club_member_no_seq start 1001;
revoke all on sequence public.club_member_no_seq from anon, authenticated;

-- 会員（1 人 1 行）。会員番号は 1001 から順に
create table if not exists public.club_members (
  user_id       uuid primary key references auth.users(id) on delete cascade,
  shop_id       uuid not null references public.shops(id) on delete cascade,
  member_no     integer not null unique default nextval('public.club_member_no_seq'),
  display_name  text not null default '' check (length(display_name) <= 20),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
drop trigger if exists club_members_updated on public.club_members;
create trigger club_members_updated before update on public.club_members for each row execute function public.set_updated_at();

-- 会員のひみつ: LINE の利用者 id（同じ人かどうかを見分ける）と、会員証の合言葉のもと（30 秒ごとに変わる 6 けたを作る）
-- 本人は自分の行だけ読める（会員証を圏外でも出せるように）。スタッフにも見せない
create table if not exists public.club_member_secrets (
  user_id    uuid primary key references public.club_members(user_id) on delete cascade,
  line_sub   text not null unique check (line_sub ~ '^[A-Za-z0-9_-]{10,64}$'),
  qr_secret  text not null check (qr_secret ~ '^[0-9a-f]{64}$')
);

-- 来店（スタンプ 1 個 = 1 行）。1 人 1 日 1 個まで（日付は日本時間）
create table if not exists public.club_visits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.club_members(user_id) on delete cascade,
  shop_id     uuid not null references public.shops(id) on delete cascade,
  day         date not null,
  staff_id    uuid references auth.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (user_id, day)
);
create index if not exists club_visits_shop_day_idx on public.club_visits(shop_id, day);

alter table public.club_members enable row level security;
alter table public.club_member_secrets enable row level security;
alter table public.club_visits enable row level security;
-- 書き込みは、サーバー（受け口の関数と、下のスタンプの関数）だけ。アプリからは読むだけ + 自分の呼び名を変えるだけ
revoke all on public.club_members, public.club_member_secrets, public.club_visits from anon, authenticated;
grant select on public.club_members, public.club_visits to authenticated, club_member;
grant select on public.club_member_secrets to club_member;
grant update (display_name) on public.club_members to club_member;

drop policy if exists "club_members_select_own" on public.club_members;
drop policy if exists "club_members_update_own" on public.club_members;
drop policy if exists "club_members_select_staff" on public.club_members;
drop policy if exists "club_member_secrets_select_own" on public.club_member_secrets;
drop policy if exists "club_visits_select_own" on public.club_visits;
drop policy if exists "club_visits_select_staff" on public.club_visits;
-- お客さん本人: 自分の行だけ
create policy "club_members_select_own" on public.club_members for select to club_member using (user_id = (select public.club_uid()));
create policy "club_members_update_own" on public.club_members for update to club_member
  using (user_id = (select public.club_uid())) with check (user_id = (select public.club_uid()));
create policy "club_member_secrets_select_own" on public.club_member_secrets for select to club_member using (user_id = (select public.club_uid()));
create policy "club_visits_select_own" on public.club_visits for select to club_member using (user_id = (select public.club_uid()));
-- スタッフ: 自分のお店の会員と来店（ひみつは見えない）
create policy "club_members_select_staff" on public.club_members for select to authenticated using (shop_id in (select public.my_shop_ids()));
create policy "club_visits_select_staff" on public.club_visits for select to authenticated using (shop_id in (select public.my_shop_ids()));

-- ===== 4) 会員証の 6 けた（30 秒ごとに変わる。RFC 6238 の TOTP と同じ計算・SHA-256） =====
-- アプリ側（src/club/code.ts）と同じ答えになること。テストの見本: 合言葉 "12345678901234567890123456789012"、59 秒 → 119246
create or replace function public.club_code(p_secret text, p_step bigint) returns text
language sql immutable set search_path = '' as $$
  with h as (select extensions.hmac(int8send(p_step), decode(p_secret, 'hex'), 'sha256') as d),
       o as (select d, (get_byte(d, 31) & 15) as off from h)
  select lpad((
    (((get_byte(d, off) & 127)::bigint << 24) | (get_byte(d, off + 1)::bigint << 16) | (get_byte(d, off + 2)::bigint << 8) | get_byte(d, off + 3)::bigint) % 1000000
  )::text, 6, '0') from o
$$;
revoke execute on function public.club_code(text, bigint) from public, anon, authenticated;

-- ===== 5) スタンプを押す（お店のスマホで会員証を読んだとき。スタッフだけが呼べる） =====
-- 返すもの: { ok, already, member_no, name, stamps } / うまくいかないとき { ok: false, reason }
--   reason: bad_code（形がちがう）・no_member（その番号の会員がいない）・expired（6 けたが合わない・古い）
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
  return jsonb_build_object('ok', true, 'already', added = 0, 'member_no', m.member_no, 'name', m.display_name, 'stamps', total);
end $$;
revoke execute on function public.club_checkin(integer, text) from public, anon;
grant execute on function public.club_checkin(integer, text) to authenticated;

-- ===== 6) お店側の関数は、名指しで許した人だけが呼べるようにする =====
-- Postgres は、関数を作ると「だれでも呼べる」にする。下の関数は呼んだ人の権限で動くので、お客さんが呼んでも中の表で断られるだけだが、
-- 「お客さんにさわれるものは、名指しで許したものだけ」をはっきりさせるために、「だれでも」を外す。お店のメンバー（authenticated）への許可は今まで通り
revoke execute on function
  public.activity_days(date), public.save_menu_log(date, text, jsonb), public.set_main_recipe(uuid[], uuid), public.delete_recipe(uuid),
  public.delete_clip_category(uuid), public.reorder_genres(uuid[]), public.reorder_clip_categories(uuid[]), public.set_updated_at()
  from public;
grant execute on function
  public.activity_days(date), public.save_menu_log(date, text, jsonb), public.set_main_recipe(uuid[], uuid), public.delete_recipe(uuid),
  public.delete_clip_category(uuid), public.reorder_genres(uuid[]), public.reorder_clip_categories(uuid[])
  to authenticated;

notify pgrst, 'reload schema';
