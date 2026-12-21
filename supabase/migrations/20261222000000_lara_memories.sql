-- LaRa が会話で成長する: 話しておぼえたこと（lara_memories）と、話すのに使った分の記録（lara_chat_usage）。
--
-- だれに見えるか:
--   お店のこと（shop）・やりかけ（plan）… 同じお店の 2 人とも見える・直せる・消せる（LaRa は 1 人なので、どちらと話しても成長する）
--   好み（taste）… 話した本人だけ。サプライズやないしょの話も、ここに入る
-- お客さん（club_member）とログインしていない人（anon）は、どちらの表にもさわれない。
-- 写真を読むときのルール（ai_preferences）とは別の表（あちらは「かならず守るルール」、こちらは「会話の背景」）。
-- 何度流しても同じ結果になる。DELETE はしない。

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'club_member') then create role club_member nologin noinherit; end if;
end $$;

-- ===== 1) おぼえたこと =====
create table if not exists public.lara_memories (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  -- だれと話しておぼえたか
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  kind        text not null check (kind in ('shop', 'taste', 'plan')),
  text        text not null check (length(btrim(text)) between 1 and 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists lara_memories_shop_idx on public.lara_memories(shop_id, created_at);
drop trigger if exists lara_memories_updated on public.lara_memories;
create trigger lara_memories_updated before update on public.lara_memories for each row execute function public.set_updated_at();

alter table public.lara_memories enable row level security;
-- Supabase は新しい表を anon・authenticated にそのまま許可するので、いったん全部外してから、決めたものだけ許す
revoke all on public.lara_memories from anon, authenticated, club_member;
-- 直せるのは中身と種類だけ（だれの・どのお店の、は変えられない）
grant select, insert, delete on public.lara_memories to authenticated;
grant update (kind, text) on public.lara_memories to authenticated;

drop policy if exists "lara_memories_select" on public.lara_memories;
drop policy if exists "lara_memories_insert" on public.lara_memories;
drop policy if exists "lara_memories_update" on public.lara_memories;
drop policy if exists "lara_memories_delete" on public.lara_memories;
create policy "lara_memories_select" on public.lara_memories for select to authenticated
  using (shop_id in (select public.my_shop_ids()) and (user_id = (select auth.uid()) or kind <> 'taste'));
create policy "lara_memories_insert" on public.lara_memories for insert to authenticated
  with check (shop_id in (select public.my_shop_ids()) and user_id = (select auth.uid()));
create policy "lara_memories_update" on public.lara_memories for update to authenticated
  using (shop_id in (select public.my_shop_ids()) and (user_id = (select auth.uid()) or kind <> 'taste'))
  with check (shop_id in (select public.my_shop_ids()) and (user_id = (select auth.uid()) or kind <> 'taste'));
create policy "lara_memories_delete" on public.lara_memories for delete to authenticated
  using (shop_id in (select public.my_shop_ids()) and (user_id = (select auth.uid()) or kind <> 'taste'));

-- ===== 2) 話すのに使った分（数だけ。会話の中身は残さない） =====
create table if not exists public.lara_chat_usage (
  id                  uuid primary key default gen_random_uuid(),
  shop_id             uuid not null references public.shops(id) on delete cascade,
  user_id             uuid not null references auth.users(id) on delete cascade default auth.uid(),
  model               text not null check (length(model) <= 60),
  -- 1 つの相談で Claude を呼んだ回数
  rounds              integer not null check (rounds between 1 and 20),
  input_tokens        integer not null check (input_tokens >= 0),
  cache_write_tokens  integer not null check (cache_write_tokens >= 0),
  cache_read_tokens   integer not null check (cache_read_tokens >= 0),
  output_tokens       integer not null check (output_tokens >= 0),
  cost_usd            numeric(10, 5) not null check (cost_usd >= 0),
  created_at          timestamptz not null default now()
);
create index if not exists lara_chat_usage_shop_idx on public.lara_chat_usage(shop_id, created_at);
alter table public.lara_chat_usage enable row level security;
revoke all on public.lara_chat_usage from anon, authenticated, club_member;
-- 足すのと見るだけ（直す・消すはできない）。同じお店の 2 人の分を合わせて見られる
grant select, insert on public.lara_chat_usage to authenticated;
drop policy if exists "lara_chat_usage_select" on public.lara_chat_usage;
drop policy if exists "lara_chat_usage_insert" on public.lara_chat_usage;
create policy "lara_chat_usage_select" on public.lara_chat_usage for select to authenticated using (shop_id in (select public.my_shop_ids()));
create policy "lara_chat_usage_insert" on public.lara_chat_usage for insert to authenticated
  with check (shop_id in (select public.my_shop_ids()) and user_id = (select auth.uid()));

notify pgrst, 'reload schema';
