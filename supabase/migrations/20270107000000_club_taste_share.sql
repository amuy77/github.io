-- 「お店の人に教えてもいいよ」: えらんだ人の「よく食べるもの」だけを、会員証を読んだ日に、お店の人が見られるようにする。
--
-- 店主の決めたこと（2026-12-24・12-25）:
--  - その人の好みまで見えるのは、本人が「お店の人に教えてもいいよ」と選んだときだけ。あとからやめられる
--  - 子どもの分は、おうちの人が選ぶ
--  - お店で見えるのは、会員証を読んだ画面だけ。見えるのは、よく食べる品の上位 3 つだけ（日付や回数は出さない）
--
-- 入れるもの:
--  - 表 club_taste_share … 「教えてもいいよ」の印。行があるあいだだけ、見える。消せば、すぐ見えなくなる。
--    kid_id が空 = えらんだ本人の分。kid_id がある = スマホのない子の分（えらんだのは、家族のカードの大人）
--  - 関数 club_taste(会員番号) … お店のメンバーだけ。**その家族の会員証を、今日読んでいるときだけ**答える。
--    返すのは、お店が付けた品の名前（3 つまで）と、子どもの呼び名だけ。印が無い人の分は、何も返さない
--
-- 前提: 20261221000000_club.sql・20261225000000_club_play.sql・20261231000000_club_family.sql・20270101000000_club_kids.sql・公開メニューを先に当てること。
-- 何度流しても同じ結果になる。いまある表は、変えない。

create table if not exists public.club_taste_share (
  id          uuid primary key default gen_random_uuid(),
  -- えらんだ人（退会で、いっしょに消える）
  user_id     uuid not null references public.club_members(user_id) on delete cascade,
  -- スマホのない子の分なら、その子（その子を消すと、いっしょに消える）
  kid_id      uuid references public.club_kids(id) on delete cascade,
  -- いつ選んだか（おうちの人が選んだ記録として残す）
  created_at  timestamptz not null default now()
);
-- 本人の分は 1 人に 1 つ、子どもの分は 1 人の子に 1 つ
create unique index if not exists club_taste_share_self_idx on public.club_taste_share(user_id) where kid_id is null;
create unique index if not exists club_taste_share_kid_idx on public.club_taste_share(kid_id) where kid_id is not null;
alter table public.club_taste_share enable row level security;
revoke all on public.club_taste_share from public, anon, authenticated, club_member;
-- お客さん: 読む・印を付ける・消す（直すことは無い）。お店のメンバーは、表を読めない（関数だけ）
grant select, insert (user_id, kid_id), delete on public.club_taste_share to club_member;

drop policy if exists "club_taste_share_select" on public.club_taste_share;
drop policy if exists "club_taste_share_insert" on public.club_taste_share;
drop policy if exists "club_taste_share_delete" on public.club_taste_share;
-- 読めるのは、自分の分と、家族のカードにいる子の分（家族のほかの大人が、自分の分を選んだかどうかは、読めない）
create policy "club_taste_share_select" on public.club_taste_share for select to club_member
  using (user_id = (select public.club_uid())
    or (kid_id is not null and kid_id in (select k.id from public.club_kids k where k.user_id in (select public.club_household()))));
-- 付けられるのは、自分の分と、家族のカードにいる子の分。ほかの人の名前では付けられない
create policy "club_taste_share_insert" on public.club_taste_share for insert to club_member
  with check (user_id = (select public.club_uid())
    and (kid_id is null or kid_id in (select k.id from public.club_kids k where k.user_id in (select public.club_household()))));
-- やめるのは、自分の分と、家族のカードにいる子の分（家族のどの大人でも、子どもの分をやめられる）
create policy "club_taste_share_delete" on public.club_taste_share for delete to club_member
  using (user_id = (select public.club_uid())
    or (kid_id is not null and kid_id in (select k.id from public.club_kids k where k.user_id in (select public.club_household()))));

-- ノート（club_play / club_kids の data）から、よく食べる品の名前を 3 つまで。
-- さいきん 180 日・食べた日の数が多い順・同じなら、さいきん食べたほう。名前は、お店のメニューの名前（お客さんが書いた名前は使わない）。
-- 関数の中だけで使う（だれにも呼ばせない）
create or replace function public.club_taste_top(p_data jsonb, p_shop uuid) returns jsonb
language sql stable set search_path = '' as $$
  with ate as (
    select i.name, count(distinct d.day) as days, max(d.day) as last
    from jsonb_each(case when jsonb_typeof(p_data #> '{menu,ate}') = 'object' then p_data #> '{menu,ate}' else '{}'::jsonb end) as e(id, v)
    join public.menu_items i on i.id::text = e.id and i.shop_id = p_shop
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(e.v -> 'days') = 'array' then e.v -> 'days' else '[]'::jsonb end) as d(day)
    where d.day ~ '^\d{4}-\d{2}-\d{2}$'
      and d.day > to_char((now() at time zone 'Asia/Tokyo')::date - 180, 'YYYY-MM-DD')
      and d.day <= to_char((now() at time zone 'Asia/Tokyo')::date, 'YYYY-MM-DD')
    group by i.id, i.name
  )
  select coalesce((select jsonb_agg(t.name order by t.days desc, t.last desc, t.name)
    from (select a.name, a.days, a.last from ate a order by a.days desc, a.last desc, a.name limit 3) t), '[]'::jsonb)
$$;
revoke execute on function public.club_taste_top(jsonb, uuid) from public, anon, authenticated, club_member;

-- お店のメンバーが、会員証を読んだあとに呼ぶ。
--  - その家族の会員証を今日読んでいなければ、答えない（reason: not_today）。番号を知っているだけでは、見られない
--  - me: 会員証の本人が選んでいれば、よく食べる品の名前（3 つまで）。選んでいなければ null
--  - kids: 選ばれている子だけ。呼び名と、よく食べる品の名前（3 つまで）。まだ何も食べていない子は、出さない
create or replace function public.club_taste(p_member_no integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sid uuid;
  who uuid;
  today date := (now() at time zone 'Asia/Tokyo')::date;
  mine jsonb := null;
  kids jsonb;
begin
  select sm.shop_id into sid from public.shop_members sm where sm.user_id = auth.uid() order by sm.created_at limit 1;
  if sid is null then raise exception 'staff only' using errcode = '42501'; end if;
  select cm.user_id into who from public.club_members cm where cm.member_no = p_member_no and cm.shop_id = sid;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  if not exists (select 1 from public.club_visits v where v.shop_id = sid and v.day = today and v.user_id in (select public.club_household_of(who))) then
    return jsonb_build_object('ok', false, 'reason', 'not_today');
  end if;
  if exists (select 1 from public.club_taste_share s where s.user_id = who and s.kid_id is null) then
    mine := public.club_taste_top((select p.data from public.club_play p where p.user_id = who), sid);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('name', x.name, 'top', x.top) order by x.created_at, x.id), '[]'::jsonb) into kids
  from (
    select k.id, k.name, k.created_at, public.club_taste_top(k.data, sid) as top
    from public.club_kids k
    where k.user_id in (select public.club_household_of(who))
      and exists (select 1 from public.club_taste_share s where s.kid_id = k.id)
  ) x
  where jsonb_array_length(x.top) > 0;
  return jsonb_build_object('ok', true, 'me', mine, 'kids', kids);
end $$;
revoke execute on function public.club_taste(integer) from public, anon, club_member;
grant execute on function public.club_taste(integer) to authenticated;
