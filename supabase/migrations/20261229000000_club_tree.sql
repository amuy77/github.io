-- LaRa Club: LaRa の木（みんなの来店で育つ木。アプリ側は src/features/home/tree.ts）
--   20261221000000_club.sql のあとに当てる。何度流しても同じ結果になる
--
-- お店ごとに「今までのスタンプの合計」を 1 行だけ持つ。木は小さくしないと決めたので、ふえるだけの数にする:
-- 会員がやめて来店の行が消えても、押しまちがいを取り消しても、ここは減らない（取り消して押し直した分は 1 多くなるが、木には影響しない）
create table if not exists public.club_trees (
  shop_id     uuid primary key references public.shops(id) on delete cascade,
  visits      integer not null default 0 check (visits >= 0),
  -- お客さんに見せる数: お店にどれくらい人が来たかは、お店の中だけの話なので、ぴったりの数は見せない。5% くらいのきざみで切り捨てる
  -- （40 までは 1 ずつ。段が上がる数 1 / 100 / 300 / 700 / 1500 は、きざみにぴったり乗る）
  grown       integer not null generated always as (visits - visits % greatest(1, visits / 20)) stored,
  updated_at  timestamptz not null default now()
);

-- スタンプが 1 個押されるたびに、1 ふえる（書けるのは、この仕掛けだけ）
create or replace function public.club_tree_grow() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.club_trees as t (shop_id, visits) values (new.shop_id, 1)
  on conflict (shop_id) do update set visits = t.visits + 1, updated_at = now();
  return new;
end $$;
revoke execute on function public.club_tree_grow() from public, anon, authenticated;
drop trigger if exists club_visits_tree on public.club_visits;
create trigger club_visits_tree after insert on public.club_visits for each row execute function public.club_tree_grow();

-- この表ができる前に押されていた分
insert into public.club_trees as t (shop_id, visits)
select v.shop_id, count(*)::integer from public.club_visits v group by v.shop_id
on conflict (shop_id) do update set visits = greatest(t.visits, excluded.visits);

alter table public.club_trees enable row level security;
revoke all on public.club_trees from public, anon, authenticated, club_member;
-- 会員は grown の列だけ・自分が入っているお店の 1 行だけ。スタッフは自分のお店の行
grant select (grown) on public.club_trees to club_member;
grant select on public.club_trees to authenticated;
drop policy if exists "club_trees_select_member" on public.club_trees;
drop policy if exists "club_trees_select_staff" on public.club_trees;
create policy "club_trees_select_member" on public.club_trees for select to club_member
  using (shop_id in (select m.shop_id from public.club_members m where m.user_id = (select public.club_uid())));
create policy "club_trees_select_staff" on public.club_trees for select to authenticated using (shop_id in (select public.my_shop_ids()));

notify pgrst, 'reload schema';
