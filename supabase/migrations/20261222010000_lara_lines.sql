-- LaRa の新しいことば（lara_lines）: お店でひとりのときにつぶやく言葉が、話したことや毎日のできごとから増えていく。
--
-- 書くのは 2 つ: 会話の受け口 lara-chat（source = talk。返事のついでに 1 つ）と、定期処理の AI ワーカー（source = daily。1 日 1 回、いくつか）。
-- 同じお店の人は、みんな見える・忘れさせられる。お客さん（club_member）とログインしていない人（anon）は、さわれない
-- （お店の中の話が入るので、LaRa Club では言わない）。
-- 何度流しても同じ結果になる。DELETE はしない。

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'club_member') then create role club_member nologin noinherit; end if;
end $$;

create table if not exists public.lara_lines (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  -- 吹き出しの並び（1〜3 個。続けてしゃべる）。1 つ 22 文字までの決まりは _shared/laraLines.ts で見る
  say         text[] not null check (cardinality(say) between 1 and 3 and length(array_to_string(say, '')) between 1 and 66),
  -- いつ言うか: いつでも / 朝 / 昼 / 夕方 / 夜 / さわられたとき / 寝言
  scene       text not null default 'any' check (scene in ('any', 'morning', 'day', 'evening', 'late', 'tap', 'sleep')),
  source      text not null default 'talk' check (source in ('talk', 'daily')),
  -- この日を過ぎたら言わない（「あした試作だね」のような言葉）。無ければ、ずっと
  until_date  date,
  created_at  timestamptz not null default now()
);
create index if not exists lara_lines_shop_idx on public.lara_lines(shop_id, created_at desc);

alter table public.lara_lines enable row level security;
revoke all on public.lara_lines from anon, authenticated, club_member;
grant select, insert, delete on public.lara_lines to authenticated;
drop policy if exists "lara_lines_select" on public.lara_lines;
drop policy if exists "lara_lines_insert" on public.lara_lines;
drop policy if exists "lara_lines_delete" on public.lara_lines;
create policy "lara_lines_select" on public.lara_lines for select to authenticated using (shop_id in (select public.my_shop_ids()));
create policy "lara_lines_insert" on public.lara_lines for insert to authenticated with check (shop_id in (select public.my_shop_ids()));
create policy "lara_lines_delete" on public.lara_lines for delete to authenticated using (shop_id in (select public.my_shop_ids()));

notify pgrst, 'reload schema';
