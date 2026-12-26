-- お客さんの役割（club_member）が「さわれるもの」の一覧を出す。読むだけ（何も変えない）。
-- 本番に LaRa Club のマイグレーションを当てたあと、SQL エディタで流して、下の「こうなっているはず」と見くらべる。
--
-- こうなっているはず（2026-12-19 に本番の「だれでも使えるもの」を調べた結果から）:
--   schema   public                … 入ってよい（中の表は、下に並べたものしか読めない）
--   schema   net                   … Supabase の pg_net がだれにでも開けているもの。API からは届かない（API に出しているスキーマではない）
--   table    public.club_members        select, update（update は display_name の列だけ）
--   table    public.club_member_secrets select
--   table    public.club_visits         select … 家族のカード（20261231000000）を当てたあとは「一部の列」（id・来た日・時刻だけ。だれが来た日かは読めない）
--   table    public.club_play           select, insert, update（insert は user_id と data、update は data の列だけ）… 遊んだ記録（20261225000000）を当てたあと。自分の 1 行だけ
--   table    public.club_trees          select（一部の列）… LaRa の木（20261229000000）を当てたあと。grown の列だけ・自分のお店の 1 行だけ
--   table    public.club_family_play    select・update（data の列だけ）… 家族でいっしょのお店の記録。家族の 1 行だけ（20261231010000 を当てたあと）
--   table    public.club_kids           select・insert・update・delete（insert は user_id と name、update は name と data の列だけ）… スマホのない子の呼び名と「食べたよ」。自分の家族の分だけ（20270101000000 を当てたあと）
--   table    public.club_taste_share    select・insert・delete（insert は user_id と kid_id の列だけ。update は無い）… 「お店の人に教える」の印。自分の分と、家族の子の分だけ（20270107000000 を当てたあと）
--   table    public.club_rewards        select（一部の列）… スタンプのごほうび（20261230000000）を当てたあと。自分の分の、カードの番号と渡した時刻だけ
--   table    public.menu_items          select（一部の列）… 公開メニュー（20261221010000）を当てたあと。見せている品の、見せる列だけ
--   table    net.*                 … 上と同じ理由で出る。API からは届かない
--   function public.club_uid            … 自分の id を読むだけ
--   function public.club_household      … SECURITY DEFINER。自分の家族の id を返すだけ（受け取るものは無い）。家族のカード（20261231000000）を当てたあと
--   function public.club_friends        … SECURITY DEFINER。自分と、家族のカードにいる子の友だち（つながりの id と、相手の呼び名）を返すだけ（受け取るものは無い）。お店でできた友だち（20270109000000）を当てたあと。public の関数は、この 3 つだけ
--   function net.*                 … 上と同じ。API からは届かない
-- 上限の知らせ（20270106000000_club_talk_alert）を当てても、行は増えない（表 club_talk_alerts も、関数 club_talk_alert_claim も、サーバーだけ）。
-- 「お店の人に教える」（20270107000000_club_taste_share）を当てると、上の club_taste_share の 1 行だけが増える（関数 club_taste はお店のメンバーだけ、club_taste_top はだれも呼べない）。
-- お客さんのようす（20270108000000_club_stats）を当てても、行は増えない（関数 club_stats は、お店のメンバーだけ）。
-- 名前なしの人気（20270105000000_club_menu_popular）を当てても、行は増えない（関数 club_menu_popular は、お店のメンバーだけ）。
-- LuRu との会話（20270104000000_club_luru_talk）を当てても、行は増えない（表 luru_replies・club_luru_heard も、関数 club_luru_* も、サーバーだけ）。
-- お客さんと LaRa の会話（20270103000000_club_talk）を当てても、行は増えない（表 club_talk_usage・club_reply_heard も、関数 club_talk_* も、サーバーだけ）。出たら止めて調べる。
-- お店でできた友だち（20270109000000_club_friends）を当てると、上の club_friends の 1 行だけが増える（表 club_friends・club_friend_codes・club_friend_tries も、関数 club_friend_* も、サーバーだけ）。
-- 「今いるよ」「行くよ」（20270111000000_club_friend_signs）を当てても、行は増えない（表 club_friend_shows・club_friend_signs も、関数 club_friend_show・club_friend_sign・club_friend_side も、サーバーだけ）。
-- 伝言（20270110000000_club_friend_notes）を当てても、行は増えない（表 club_friend_notes も、関数 club_friend_note・club_friend_note_ok も、サーバーだけ）。
-- これ以外の行（とくに public の表、club_household・club_friends のほかの SECURITY DEFINER の関数、planner / storage / auth / vault のもの）が出たら、公開を止めて調べる。
with sch as (
  select n.oid, n.nspname from pg_namespace n
  where n.nspname not in ('pg_catalog', 'information_schema') and n.nspname !~ '^pg_' and has_schema_privilege('club_member', n.oid, 'usage')
)
select 'schema' as kind, s.nspname as schema, '' as name, '' as detail from sch s
union all
select 'table', s.nspname, c.relname,
  concat_ws(', ',
    case when has_table_privilege('club_member', c.oid, 'select') then 'select' when has_any_column_privilege('club_member', c.oid, 'select') then 'select（一部の列）' end,
    case when has_any_column_privilege('club_member', c.oid, 'insert') then 'insert' end,
    case when has_any_column_privilege('club_member', c.oid, 'update') then 'update' end,
    case when has_table_privilege('club_member', c.oid, 'delete') then 'delete' end,
    case when has_table_privilege('club_member', c.oid, 'truncate') then 'truncate' end)
from pg_class c join sch s on s.oid = c.relnamespace
where c.relkind in ('r', 'v', 'm', 'p', 'S')
  and (has_any_column_privilege('club_member', c.oid, 'select') or has_any_column_privilege('club_member', c.oid, 'insert') or has_any_column_privilege('club_member', c.oid, 'update')
    or has_table_privilege('club_member', c.oid, 'delete') or has_table_privilege('club_member', c.oid, 'truncate'))
union all
select 'function', s.nspname, p.proname, case when p.prosecdef then 'SECURITY DEFINER' else 'invoker' end
from pg_proc p join sch s on s.oid = p.pronamespace
where has_function_privilege('club_member', p.oid, 'execute')
order by 1, 2, 3;
