-- LaRa のためた返事（lara_replies）の中で、LaRa が幼なじみを呼ぶ名前を「ルル」にそろえる（店主の公式設定・docs/characters.md）。
--
-- 変えるのは、LaRa が言う文（say）だけ。話しかけの見出し（topic の「LuRuってだれ？」）は、見張り番が選ぶときの目じるしなので、そのまま。
-- 何度流しても同じ結果になる。

update public.lara_replies set say = replace(say, 'LuRu', 'ルル') where say like '%LuRu%';
