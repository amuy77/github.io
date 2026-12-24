-- LaRa Club: いちばんの友だち（LaRa か LuRu を、ひとりずつ選ぶ）
--   20270101000000_club_kids.sql のあとに当てる。何度流しても同じ結果になる
--
-- 決まり:
--  - 選んだ友だちは、遊んだ記録の buddy（{"id":"lara"} か {"id":"luru"}）に覚える。合わせ方は src/features/play/playBook.ts
--  - 会員の分は club_play（自分の 1 行）。表は変えない
--  - スマホのない子の分は club_kids の data。入れられるのは「食べたよ」（menu）と、これ（buddy）だけ
--  - 家族でいっしょのお店（club_family_play）には入れない。ひとりずつ選ぶものなので
alter table public.club_kids drop constraint if exists club_kids_data_check;
alter table public.club_kids add constraint club_kids_data_check
  check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 60000 and (data - 'v' - 'by' - 'menu' - 'buddy') = '{}'::jsonb);

alter table public.club_family_play drop constraint if exists club_family_play_data_check;
alter table public.club_family_play add constraint club_family_play_data_check
  check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 60000 and not (data ? 'menu') and not (data ? 'buddy'));
