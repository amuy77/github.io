-- LaRa Club: 遊んだ記録（つり図鑑・貝がら・持ちもの・模様替え・島のお客さん・行事・浜辺のたからもの・ボール）を、サーバーにも覚える。
-- スマホを替えても、Safari のデータが消えても、LINE で入り直せば続きから遊べるようにするため。
-- 先に 20261221000000_club.sql を当てておくこと（会員の表と、お客さんの役割がいる）。
--
-- 決まり:
--  - 1 人 1 行。本人だけが読める・書ける。お店のスタッフにも見せない（遊びの記録なので、見る用事が無い）
--  - 中身はアプリが作る（遊びの記録で、お金の価値は無い）。**お店のごほうびや割引を、この中身をもとに決めないこと**（ごほうびは club_visits だけで決める）
--  - rev は書くたびに 1 ふえる。アプリは「読んだときの rev のままなら書く」ので、2 台で同時に遊んでも、片方の記録を消さない（合わせ方は src/features/play/playBook.ts）
--  - 退会すると、会員の行と一緒に消える
-- 何度流しても同じ結果になる。DELETE はしない。
create table if not exists public.club_play (
  user_id     uuid primary key references public.club_members(user_id) on delete cascade,
  data        jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 60000),
  rev         integer not null default 1,
  updated_at  timestamptz not null default now()
);
alter table public.club_play enable row level security;

-- rev と時刻は、アプリからは決められない
create or replace function public.club_play_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.rev := case when tg_op = 'INSERT' then 1 else old.rev + 1 end;
  new.updated_at := now();
  return new;
end $$;
revoke execute on function public.club_play_touch() from public, anon, authenticated;
drop trigger if exists club_play_touch on public.club_play;
create trigger club_play_touch before insert or update on public.club_play for each row execute function public.club_play_touch();

revoke all on public.club_play from anon, authenticated;
grant select, insert (user_id, data), update (data) on public.club_play to club_member;

drop policy if exists "club_play_select_own" on public.club_play;
drop policy if exists "club_play_insert_own" on public.club_play;
drop policy if exists "club_play_update_own" on public.club_play;
create policy "club_play_select_own" on public.club_play for select to club_member using (user_id = (select public.club_uid()));
create policy "club_play_insert_own" on public.club_play for insert to club_member with check (user_id = (select public.club_uid()));
create policy "club_play_update_own" on public.club_play for update to club_member
  using (user_id = (select public.club_uid())) with check (user_id = (select public.club_uid()));

notify pgrst, 'reload schema';
