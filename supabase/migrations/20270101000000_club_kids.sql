-- LaRa Club: スマホのない子（「いま遊んでいるのは、だれ？」。家族でひとりの LaRa の 3 歩目）
--   20261231010000_club_family_play.sql のあとに当てる。何度流しても同じ結果になる
--
-- 決まり:
--  - 入れるのは、会員（おうちの人）。受け取るのは、呼び名だけ（本名・誕生日・年・性別は聞かない）
--  - 入れた人の家族みんなに見える・直せる・消せる。家族からぬけると、入れた人についていく
--  - その子の「食べたよ」（メニュー図鑑）を data に覚える。入れられるのは、それだけ。
--    書き方は club_play と同じ（rev が読んだときのままなら書く。合わせ方は src/features/play/playBook.ts）
--  - 入れた人が退会すると、その人が入れた子の分も、いっしょに消える（「退会すると全部消える」の約束どおり。家族が残っていても）
--  - 1 人が入れられるのは 6 人まで。お店のスタッフには見せない
create table if not exists public.club_kids (
  id          uuid primary key default gen_random_uuid(),
  -- 入れた人（あずかっている人）
  user_id     uuid not null references public.club_members(user_id) on delete cascade,   -- 退会で、いっしょに消える
  name        text not null check (name = btrim(name) and char_length(name) between 1 and 12 and name !~ '[[:cntrl:]]'),
  data        jsonb not null default '{"v":1}'::jsonb
              check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 60000 and (data - 'v' - 'by' - 'menu') = '{}'::jsonb),
  rev         integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists club_kids_user_idx on public.club_kids(user_id);
alter table public.club_kids enable row level security;
drop trigger if exists club_play_touch on public.club_kids;
create trigger club_play_touch before insert or update on public.club_kids for each row execute function public.club_play_touch();

-- 6 人まで。同時に入れても数えまちがえないように、入れる人の行をつかんでから数える
create or replace function public.club_kids_room() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.club_members m where m.user_id = new.user_id for update;
  if (select count(*) from public.club_kids k where k.user_id = new.user_id) >= 6 then
    raise exception 'kids_full' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.club_kids_room() from public, anon, authenticated;
drop trigger if exists club_kids_room on public.club_kids;
create trigger club_kids_room before insert on public.club_kids for each row execute function public.club_kids_room();

-- 家族だけが、読む・呼び名と「食べたよ」を書く・消す。入れるときは、自分の子として
revoke all on public.club_kids from public, anon, authenticated, club_member;
grant select, insert (user_id, name), update (name, data), delete on public.club_kids to club_member;
drop policy if exists "club_kids_select" on public.club_kids;
drop policy if exists "club_kids_insert" on public.club_kids;
drop policy if exists "club_kids_update" on public.club_kids;
drop policy if exists "club_kids_delete" on public.club_kids;
create policy "club_kids_select" on public.club_kids for select to club_member using (user_id in (select public.club_household()));
create policy "club_kids_insert" on public.club_kids for insert to club_member with check (user_id = (select public.club_uid()));
create policy "club_kids_update" on public.club_kids for update to club_member
  using (user_id in (select public.club_household())) with check (user_id in (select public.club_household()));
create policy "club_kids_delete" on public.club_kids for delete to club_member using (user_id in (select public.club_household()));

notify pgrst, 'reload schema';
