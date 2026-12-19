-- 日ごとの天気（記録に付ける。「雨の日は何が出た？」をあとから見るため）。
-- アプリが気象庁ホームページの観測（宮崎）を読んで、その日のぶんを 1 行ずつ残す。データは人ごと（ほかの表と同じ）。
-- 何度流しても同じ結果になる。
create table if not exists public.day_weather (
  user_id     uuid not null references auth.users(id) on delete cascade default auth.uid(),
  day         date not null,
  place       text not null default '' check (length(place) <= 40),
  -- 昼間（9〜18 時）の主な空: clear 晴れ / cloudy くもり / rain 雨 / snow 雪
  sky         text not null check (sky in ('clear', 'cloudy', 'rain', 'snow')),
  -- 予報のことば（例: くもり 夜 雨）。その日のうちに見たときだけ入る
  summary     text not null default '' check (length(summary) <= 80),
  tmax        real check (tmax is null or tmax between -60 and 60),
  tmin        real check (tmin is null or tmin between -60 and 60),
  -- その日に降った雨（mm）
  rain_mm     real check (rain_mm is null or rain_mm between 0 and 3000),
  -- 昼間の日照（時間）
  sun_hours   real check (sun_hours is null or sun_hours between 0 and 24),
  -- その日の終わりまでの観測で決めた値か（false = その日の途中で見た値）
  final       boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, day)
);
drop trigger if exists day_weather_updated on public.day_weather;
create trigger day_weather_updated before update on public.day_weather for each row execute function public.set_updated_at();

alter table public.day_weather enable row level security;
drop policy if exists "day_weather_select" on public.day_weather;
drop policy if exists "day_weather_insert" on public.day_weather;
drop policy if exists "day_weather_update" on public.day_weather;
drop policy if exists "day_weather_delete" on public.day_weather;
create policy "day_weather_select" on public.day_weather for select to authenticated using ((select auth.uid()) = user_id);
create policy "day_weather_insert" on public.day_weather for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "day_weather_update" on public.day_weather for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "day_weather_delete" on public.day_weather for delete to authenticated using ((select auth.uid()) = user_id);
