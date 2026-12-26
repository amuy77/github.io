-- お店でできた友だち ④: 伝言に、絵のスタンプを 1 つ（docs/friend-messages.md「絵のスタンプ」）
--
-- 伝言（20270110000000_club_friend_notes）に、絵の番号を 1 つ付けられるようにする。
--   - 言葉と同じで、覚えるのは番号だけ。絵そのものは、受け取った側のアプリが持っているものを出す（知らない番号は、出さない）
--   - 絵だけの伝言もいい（まだ字の読めない子のため）。言葉も絵も無いものは、受け取らない
--   - 文は、いまも入れられない（w・m・s のほかの項目があれば、断る）
--
-- 伝言の形: { "w": ["hi", "ate:<メニューの id>", …（0〜3 個）], "m": true（宮崎弁。無くてもよい）, "s": "smile"（絵。無くてもよい） }
-- 表（club_friend_notes）の形のチェックは、この関数を呼んでいるので、関数を入れかえるだけでいい。
-- 前の形（言葉が 1〜3 個・絵なし）は、そのまま通る
create or replace function public.club_friend_note_ok(n jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when n is null or jsonb_typeof(n) <> 'object' then false
    when jsonb_typeof(n -> 'w') is distinct from 'array' then false
    when (n - 'w' - 'm' - 's') <> '{}'::jsonb then false
    when n ? 'm' and jsonb_typeof(n -> 'm') <> 'boolean' then false
    when n ? 's' and jsonb_typeof(n -> 's') <> 'string' then false
    when n ? 's' and (n ->> 's') !~ '^[a-z0-9_]{1,24}$' then false
    when jsonb_array_length(n -> 'w') > 3 then false
    when jsonb_array_length(n -> 'w') = 0 and not (n ? 's') then false
    else not exists (select 1 from jsonb_array_elements(n -> 'w') e
      where jsonb_typeof(e) <> 'string' or (e #>> '{}') !~ '^[a-z0-9_]{1,24}(:[a-z0-9_-]{1,40})?$')
  end
$$;
revoke execute on function public.club_friend_note_ok(jsonb) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'club_member') then
    revoke execute on function public.club_friend_note_ok(jsonb) from club_member;
  end if;
end $$;
