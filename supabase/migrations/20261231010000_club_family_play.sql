-- LaRa Club: 家族で 1 つの「LaRa のお店」（遊んだ記録を、家族でいっしょに使う）
--   20261225000000_club_play.sql と 20261231000000_club_family.sql のあとに当てる。何度流しても同じ結果になる
--   （club_family.sql を流しなおしたら、これも流しなおす: 入る・ぬけるの関数を、お店の分も動かす形に作り直しているため）
--
-- 決まり:
--  - 家族になると、合言葉を作った人（持ち主）のお店が、家族のお店になる。入ってきた人の自分のお店は、club_play にそのまま残しておく
--  - ぬけると、自分のお店に戻る。持ち主は、家族で遊んだ続きを、自分のお店として持って出る。残った家族のお店も、そのまま続く
--  - だれかが退会して 1 人だけになったら、家族はおしまい。残った人は、続きを自分のお店として受け取る（遊んだ分が消えないように）
--  - 「食べたよ」（メニュー図鑑）は、ひとりずつのまま。家族のお店には入れない・家族にも見せない
--  - 書き方は club_play と同じ（rev が読んだときのままなら書く。合わせ方は src/features/play/playBook.ts）。スタッフには見せない
create table if not exists public.club_family_play (
  family_id   uuid primary key references public.club_families(id) on delete cascade,
  data        jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 60000 and not (data ? 'menu')),
  rev         integer not null default 1,
  updated_at  timestamptz not null default now()
);
alter table public.club_family_play enable row level security;
drop trigger if exists club_play_touch on public.club_family_play;
create trigger club_play_touch before insert or update on public.club_family_play for each row execute function public.club_play_touch();

-- 家族のお店の持ち主。退会したら空になる（そのときは、いちばん前からの会員を持ち主とみなす）
alter table public.club_families add column if not exists home uuid references public.club_members(user_id) on delete set null;
-- 自分のお店に家族の続きを入れるとき、その前の姿を 1 つだけとっておく（困ったときに、お店の人が戻せるように。アプリは使わない）
alter table public.club_play add column if not exists before jsonb;

-- 家族だけが、読む・中身を書く。作る・消すのは、下の関数だけ
revoke all on public.club_family_play from public, anon, authenticated, club_member;
grant select, update (data) on public.club_family_play to club_member;
drop policy if exists "club_family_play_select" on public.club_family_play;
drop policy if exists "club_family_play_update" on public.club_family_play;
create policy "club_family_play_select" on public.club_family_play for select to club_member
  using (family_id = (select m.family_id from public.club_members m where m.user_id = (select public.club_uid())));
create policy "club_family_play_update" on public.club_family_play for update to club_member
  using (family_id = (select m.family_id from public.club_members m where m.user_id = (select public.club_uid())))
  with check (family_id = (select m.family_id from public.club_members m where m.user_id = (select public.club_uid())));

-- 持ち主のお店を、家族のお店にする（「食べたよ」はのぞく）
create or replace function public.club_shop_open(p_family uuid, p_home uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.club_family_play (family_id, data)
  select p_family, coalesce((select p.data - 'menu' from public.club_play p where p.user_id = p_home), '{"v":1}'::jsonb)
  on conflict (family_id) do nothing
$$;
-- 家族のお店の続きを、その人の自分のお店にする。「食べたよ」は、その人の分のまま。
-- by（どのスマホの何回目の保存まで入っているか）は両方を残す（送ったのに返事が届かなかった保存を、2 回足さないため）
create or replace function public.club_shop_take(p_family uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  mine jsonb := coalesce((select p.data from public.club_play p where p.user_id = p_user), '{}'::jsonb);
  shop jsonb := (select f.data from public.club_family_play f where f.family_id = p_family);
begin
  if shop is null then return; end if;
  shop := shop || jsonb_build_object('by', coalesce(shop -> 'by', '{}'::jsonb) || coalesce(mine -> 'by', '{}'::jsonb));
  if mine ? 'menu' then shop := shop || jsonb_build_object('menu', mine -> 'menu'); end if;
  -- 入りきらないときは、前のまま（ぬけられなくならないように）
  if octet_length(shop::text) > 60000 then return; end if;
  insert into public.club_play as p (user_id, data) values (p_user, shop)
  on conflict (user_id) do update set before = p.data, data = excluded.data;
end $$;
revoke execute on function public.club_shop_open(uuid, uuid), public.club_shop_take(uuid, uuid) from public, anon, authenticated;

-- 入る: club_family.sql と同じ + お店をいっしょにする
create or replace function public.club_family_join(p_user uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  me record;
  host record;
  maker uuid;
  t record;
  fid uuid;
begin
  -- 当てずっぽうで入れないように、10 分に 5 回まで
  select n, since into t from public.club_family_tries where user_id = p_user for update;
  if found and t.since > now() - interval '10 minutes' and t.n >= 5 then return jsonb_build_object('ok', false, 'reason', 'wait'); end if;
  select made_by into maker from public.club_family_codes where code = p_code and expires_at > now() for update;
  if maker = p_user then return jsonb_build_object('ok', false, 'reason', 'own_code'); end if;
  -- 2 人が同時に入れあっても止まらないように、同じ順番でつかむ
  perform 1 from public.club_members where user_id in (p_user, maker) order by user_id for update;
  select user_id, shop_id, family_id into me from public.club_members where user_id = p_user;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_member'); end if;
  select user_id, shop_id, family_id into host from public.club_members where user_id = maker and shop_id = me.shop_id;
  if not found then
    insert into public.club_family_tries as x (user_id, n) values (p_user, 1)
    on conflict (user_id) do update set n = case when x.since > now() - interval '10 minutes' then x.n + 1 else 1 end, since = case when x.since > now() - interval '10 minutes' then x.since else now() end;
    return jsonb_build_object('ok', false, 'reason', 'bad_code');
  end if;
  if maker not in (select public.club_household_of(p_user)) then
    if (select count(*) from public.club_household_of(p_user)) > 1 then return jsonb_build_object('ok', false, 'reason', 'in_family'); end if;
    if (select count(*) from public.club_household_of(maker)) >= 8 then return jsonb_build_object('ok', false, 'reason', 'full'); end if;
    fid := host.family_id;
    if fid is null then
      insert into public.club_families (shop_id, home) values (me.shop_id, maker) returning id into fid;
      update public.club_members set family_id = fid where user_id = maker;
    end if;
    perform public.club_shop_open(fid, maker);
    -- 念のため: ひとりだけの家族に残っていた人は、そのお店を自分のお店にしてから移る（ふつうは、下の club_family_tidy が先に片づけている）
    if me.family_id is not null then perform public.club_shop_take(me.family_id, p_user); end if;
    update public.club_members set family_id = fid where user_id = p_user;
    delete from public.club_families where id = me.family_id;
  end if;
  delete from public.club_family_codes where code = p_code;
  delete from public.club_family_tries where user_id = p_user;
  return jsonb_build_object('ok', true);
end $$;

-- ぬける（p_who を渡すと、家族のその人をはずす）。スタンプもごほうびの印も動かさない。残りが 1 人になったら、家族もおしまい
create or replace function public.club_family_leave(p_user uuid, p_who uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := coalesce(p_who, p_user);
  fid uuid := (select family_id from public.club_members where user_id = p_user);
  keeper uuid;
  rest uuid[];
begin
  -- スタンプの関数と同じ順番で、家族の行をつかんでから、もう一度見る
  perform 1 from public.club_members where family_id = fid order by user_id for update;
  if fid is null or not exists (select 1 from public.club_members where user_id = p_user and family_id = fid) or not exists (select 1 from public.club_members where user_id = who and family_id = fid) then
    return jsonb_build_object('ok', false, 'reason', 'no_family');
  end if;
  keeper := coalesce((select home from public.club_families where id = fid), (select user_id from public.club_members where family_id = fid order by member_no limit 1));
  rest := array(select user_id from public.club_members where family_id = fid and user_id <> who order by member_no);
  update public.club_members set family_id = null where user_id = who;
  -- ぬけた人が作った合言葉で、もう一度つながってしまわないように
  delete from public.club_family_codes where made_by = who;
  if keeper = who then perform public.club_shop_take(fid, who); end if;
  if cardinality(rest) < 2 then
    if keeper = any(rest) then perform public.club_shop_take(fid, keeper); end if;
    delete from public.club_families where id = fid;
  elsif keeper = who then
    -- 持ち主がぬけたら、いちばん前からの会員が、つぎの持ち主
    update public.club_families set home = rest[1] where id = fid;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.club_family_join(uuid, text), public.club_family_leave(uuid, uuid) from public, anon, authenticated;
grant execute on function public.club_family_join(uuid, text), public.club_family_leave(uuid, uuid) to service_role;

-- 退会で 1 人だけになった家族は、おしまいにする（残った人が、続きを受け取る）。だれもいなくなった家族も消す
create or replace function public.club_family_tidy() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  n integer;
  last uuid;
begin
  select count(*), (array_agg(m.user_id))[1] into n, last from public.club_members m where m.family_id = old.family_id;
  if n = 1 then
    perform public.club_shop_take(old.family_id, last);
    update public.club_members set family_id = null where user_id = last;
  end if;
  if n < 2 then delete from public.club_families where id = old.family_id; end if;
  return null;
end $$;
revoke execute on function public.club_family_tidy() from public, anon, authenticated;
drop trigger if exists club_family_tidy on public.club_members;
create trigger club_family_tidy after delete on public.club_members for each row when (old.family_id is not null) execute function public.club_family_tidy();

-- この更新の前にできていた家族にも、お店を用意する
update public.club_families f set home = (select m.user_id from public.club_members m where m.family_id = f.id order by m.member_no limit 1) where f.home is null;
select public.club_shop_open(f.id, f.home) from public.club_families f where not exists (select 1 from public.club_family_play p where p.family_id = f.id);

notify pgrst, 'reload schema';
