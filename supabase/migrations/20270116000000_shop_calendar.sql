-- お店のカレンダー: いつもの営業時間・お休み・イベントを、お客さん（LaRa Club）に見せる。ログインしていない人（anon）も見られる（来る前に、あいているか分かるように）。
--
-- 決まり:
--  - 書けるのは、同じお店の人だけ。お客さん（club_member）とログインしていない人（anon）は、見せる列を読むだけ
--  - 書いたものは、そのままお客さんに見える（下書きは無い）。お店の中だけのメモは、書くところを作らない
--  - 「あいているか」は、アプリが、この 2 つの表から決める（src/features/shopCalendar/calendar.ts）
--  - この SQL を流す前は、アプリのどこにも、カレンダーは出ない
-- LaRa Club の SQL とは関係なく、いつでも流せる。何度流しても同じ結果になる。DELETE はしない。
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'club_member') then create role club_member nologin noinherit; end if;
end $$;
grant usage on schema public to club_member;

-- ===== 1) いつもの時間（お店 1 つに 1 行） =====
-- week: 日曜から土曜まで 7 つ。あける日は {"o":"10:00","c":"18:00"}、定休日は null
create or replace function public.shop_week_ok(w jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(w) is distinct from 'array' then false when jsonb_array_length(w) <> 7 then false else coalesce((
    select bool_and(case jsonb_typeof(d)
      when 'null' then true
      when 'object' then (d - 'o' - 'c') = '{}'::jsonb
        and coalesce(d ->> 'o' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', false) and coalesce(d ->> 'c' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$', false)
        and d ->> 'o' < d ->> 'c'
      else false end)
    from jsonb_array_elements(w) d), false) end
$$;
revoke execute on function public.shop_week_ok(jsonb) from public, anon, club_member;
grant execute on function public.shop_week_ok(jsonb) to authenticated;

create table if not exists public.shop_hours (
  shop_id     uuid primary key references public.shops(id) on delete cascade,
  week        jsonb not null check (public.shop_week_ok(week)),
  -- オープンの日。この日より前は「オープン前」と出す。null は、まだ決まっていない（日を入れるまでは、あいていることにしない）
  since       date,
  -- いつも見せるひとこと（例: ラストオーダーは 17:30）
  note        text not null default '' check (length(note) <= 60),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
drop trigger if exists shop_hours_updated on public.shop_hours;
create trigger shop_hours_updated before update on public.shop_hours for each row execute function public.set_updated_at();

-- ===== 2) その日だけのこと =====
create table if not exists public.shop_days (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  -- closed: お休み / hours: 時間がちがう日 / event: イベント・お知らせ（あいているかは変わらない）
  kind        text not null check (kind in ('closed', 'hours', 'event')),
  day         date not null,
  -- 何日まで（その日もふくむ）。1 日だけなら day と同じ
  last_day    date not null,
  -- hours は 2 つとも要る。event は、始まる時間・終わる時間（どちらも無くてよい）
  opens       text check (opens is null or opens ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  closes      text check (closes is null or closes ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  title       text not null default '' check (length(title) <= 30),
  note        text not null default '' check (length(note) <= 100),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint shop_days_range check (last_day >= day and last_day - day <= 92),
  constraint shop_days_time check (opens is null or closes is null or opens < closes),
  constraint shop_days_kind check (case kind
    when 'closed' then opens is null and closes is null
    when 'hours' then opens is not null and closes is not null
    else length(btrim(title)) > 0 end)
);
create index if not exists shop_days_shop_idx on public.shop_days(shop_id, last_day);
drop trigger if exists shop_days_updated on public.shop_days;
create trigger shop_days_updated before update on public.shop_days for each row execute function public.set_updated_at();

-- ===== 3) だれが何にさわれるか =====
alter table public.shop_hours enable row level security;
alter table public.shop_days enable row level security;
-- Supabase は新しい表を anon・authenticated にそのまま許可するので、いったん全部外してから、決めたものだけ許す
revoke all on public.shop_hours, public.shop_days from public, anon, authenticated, club_member;
grant select, insert, update on public.shop_hours to authenticated;
grant select, insert, update, delete on public.shop_days to authenticated;
grant select (shop_id, week, since, note, updated_at) on public.shop_hours to anon, club_member;
grant select (id, shop_id, kind, day, last_day, opens, closes, title, note, updated_at) on public.shop_days to anon, club_member;

do $$ declare t text; begin
  foreach t in array array['shop_hours', 'shop_days'] loop
    execute format('drop policy if exists "%1$s_select_staff" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_insert_staff" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_update_staff" on public.%1$I', t);
    execute format('drop policy if exists "%1$s_select_public" on public.%1$I', t);
    execute format('create policy "%1$s_select_staff" on public.%1$I for select to authenticated using (shop_id in (select public.my_shop_ids()))', t);
    execute format('create policy "%1$s_insert_staff" on public.%1$I for insert to authenticated with check (shop_id in (select public.my_shop_ids()))', t);
    execute format('create policy "%1$s_update_staff" on public.%1$I for update to authenticated using (shop_id in (select public.my_shop_ids())) with check (shop_id in (select public.my_shop_ids()))', t);
    execute format('create policy "%1$s_select_public" on public.%1$I for select to anon, club_member using (true)', t);
  end loop;
end $$;
drop policy if exists "shop_days_delete_staff" on public.shop_days;
create policy "shop_days_delete_staff" on public.shop_days for delete to authenticated using (shop_id in (select public.my_shop_ids()));

notify pgrst, 'reload schema';
