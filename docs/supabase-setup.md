# LaRa Supabase 本番セットアップ記録

実施日: 2026-09-27（JST 2026-09-28 未明）
対象プロジェクト: `bzwwprtctvwinkesdfks`（Region: Tokyo）
URL: `https://bzwwprtctvwinkesdfks.supabase.co`

すべて Supabase Management API（`curl`）と Supabase CLI（`npx supabase@latest`）だけで行いました。
Dashboard の手作業はゼロです。秘密の値（アクセストークン、`service_role` / `sb_secret_` キー）はどこにも書いていません。

## やったこと

| # | 作業 | 結果 |
|---|------|------|
| 1 | Management API 疎通確認（`GET /v1/projects/…`） | OK（200） |
| 2 | `supabase/migrations/20260927000000_init.sql` を `database/query` で一括適用 | OK。public に 8 テーブル、`photos` バケット（public / 5 MB / jpeg・png・webp）、全テーブル RLS 有効 |
| 3 | Auth 設定（`PATCH /config/auth`） | OK。`mailer_autoconfirm=true`、`site_url=https://amuy77.github.io/github.io/`、リダイレクト許可 = 公開 URL + `localhost:5173` + `127.0.0.1:4173` |
| 4 | Edge Function `link-preview` を `functions deploy --use-api` でデプロイ | OK。`ACTIVE`、`verify_jwt=true`、version 1 |
| 5 | API キー取得 | publishable キー（`sb_publishable_…`）を取得 |
| 6 | `.env` 更新 | `VITE_SUPABASE_URL` と `VITE_SUPABASE_PUBLISHABLE_KEY` を記入 |
| 7 | 本番プロジェクトでのスモークテスト（下記） | すべて OK。テストユーザーは削除済み |
| 8 | セキュリティ確認（Security Advisor + `pg_policies`） | WARN 3 件をマイグレーションに 3 行追記して解消。残りは想定内の INFO 1 件 |
| 9 | `npm ci` → `npm run typecheck` → `npm run build` | OK。バンドルに本番 URL が焼き込まれていることを確認 |

`.env` の中身（公開してよい値のみ）:

```
VITE_SUPABASE_URL=https://bzwwprtctvwinkesdfks.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_OOcz5nBTO7X8dVHrHtBizQ_DBia_AW-
```

## スモークテスト結果

テスト用メール `lara-smoke@example.com` を `allowed_emails` に一時登録して実施。オーナーのアカウントは作っていません。

| テスト | 期待 | 結果 |
|--------|------|------|
| 許可リストにあるメールでサインアップ | `access_token` と `user.id` が返る | OK（200） |
| 許可リストに無いメール（`nobody@example.com`）でサインアップ | 拒否される | OK（トリガーが `P0001 email not allowed` で拒否。HTTP は 500 で返る） |
| `POST /rest/v1/clips`（JWT 付き） | 201 | OK |
| `GET /rest/v1/genres` | 初期ジャンル 4 件（コーヒー / アメリカンサンド / クロワッサンサンド / ベバレッジ） | OK。順序も `sort_order` どおり |
| `POST /rest/v1/rpc/activity_days` (`since=2026-01-01`) | 今日の日付（JST） | OK（`2026-09-28`） |
| JWT なしで `GET /rest/v1/clips` | 何も見えない | OK（空配列） |
| Storage: 自分の prefix へ 1×1 PNG をアップロード | 200 | OK |
| Storage: 認証なしで public URL を取得 | 200 / `image/png` | OK |
| Storage: 他人の prefix へアップロード | 拒否 | OK（RLS 違反で `AccessDenied`） |
| Edge Function `OPTIONS`（`Origin: https://amuy77.github.io`） | 2xx + CORS ヘッダ | OK（200、`access-control-allow-origin` が Origin を返す） |
| Edge Function `POST` JWT なし | 401 | OK |
| Edge Function `POST` `{"url":"https://example.com"}` | 200 + `title` | OK（`"Example Domain"`） |
| Edge Function `POST` `{"url":"http://169.254.169.254/"}` | 400 系 `URL_BLOCKED` | OK（400） |
| `updated_at` トリガー（genres を PATCH） | `updated_at > created_at` | OK |
| 後片付け | `auth.users` 0 件、Storage 0 件、`allowed_emails` はオーナー 1 件 | OK |

## マイグレーションへの変更点（1 か所）

Security Advisor が WARN を 3 種類出したので、`supabase/migrations/20260927000000_init.sql` の末尾に次の 3 行を追記しました。動作は変わりません（トリガーの発火に EXECUTE 権限は不要）。追記後にファイル全体を再適用し、サインアップ・初期ジャンル投入・`updated_at` 更新が引き続き動くことを再テストしました。

```sql
alter function public.set_updated_at() set search_path = '';
revoke execute on function public.check_allowed_email() from public, anon, authenticated;
revoke execute on function public.seed_default_genres() from public, anon, authenticated;
```

- `function_search_path_mutable`（`set_updated_at`）→ 解消
- `anon/authenticated_security_definer_function_executable`（`check_allowed_email`, `seed_default_genres`）→ 解消。`/rest/v1/rpc/seed_default_genres` は 404 になることを確認
- 残る `rls_enabled_no_policy`（`allowed_emails`）は INFO で、設計どおり（API からは一切見えない）

Performance Advisor は INFO のみ（FK の未インデックス 3 件、未使用インデックス 4 件）。データが無い今は対応不要です。

## RLS ポリシー一覧（確認済み）

- `public.genres / clips / recipes / menu_logs / menu_log_items / ai_jobs / ai_insights`: それぞれ select / insert / update / delete の 4 本（`auth.uid() = user_id`）
- `public.allowed_emails`: RLS 有効・ポリシー無し（意図どおり）
- `storage.objects`: `photos_select_public`（誰でも読める）、`photos_insert_own` / `photos_update_own` / `photos_delete_own`（自分の UUID prefix のみ）

## 困ったこと・気づき

- 許可リスト外のサインアップは、Auth サーバーがトリガーの例外をそのまま 500 で返します。拒否自体は確実ですが、UI 側で「このメールは使えません」と出したい場合は 500 も拒否として扱う必要があります。
- `activity_days` は JST 基準なので、UTC の深夜に実行すると翌日の日付が返ります（今回がそれ。仕様どおり）。
- それ以外は SQL・Edge Function・設定ともに一発で通りました。

## オーナーが次にやること

**注意: 2026-09-27 時点で LaRa はまだ公開されていない。** 公開 URL `https://amuy77.github.io/github.io/` には、以前作った「タブ置き場」（ブランチ `claude/safari-page-manager-gardrk` の `index.html`）が表示される。
`.github/workflows/deploy.yml` は feature ブランチではビルドだけ行い、Pages へのデプロイは `main` に push されたときだけ実行する設計。LaRa のブランチはまだ `main` にマージされていない。

オーナーの選択で **A: LaRa をこの URL で公開し、タブ置き場は `/github.io/tabs/` に同居させる** ことにした。

- タブ置き場の `index.html` と `icon.png` を `public/tabs/` にコピーした。ビルド後は `https://amuy77.github.io/github.io/tabs/` で開ける。データは `localStorage`（同じオリジン）なので、そのまま引き継がれる
- LaRa の Service Worker がタブ置き場をキャッシュしたり画面を横取りしたりしないよう、`vite.config.ts` の workbox に `globIgnores: ['tabs/**']` と `navigateFallbackDenylist: [/\/tabs\//]` を追加した
- `claude/lara-management-app-ny75zm` を `main` にマージすると、Actions が `dist/` を Pages にデプロイする。リポジトリの Settings → Pages の Source が「Deploy from a branch」のままだとデプロイが失敗するので、その場合は「GitHub Actions」に切り替える
- iPhone のホーム画面にタブ置き場を追加していた場合、そのアイコンは LaRa を開くようになる。タブ置き場は `/github.io/tabs/` から追加し直す

公開できたら:

1. 公開 URL を開き、`take2it4easy5@gmail.com` とパスワードでサインアップする（メール確認は不要。すぐログインできる）
2. 初回ログイン時に初期ジャンル 4 件が自動で入っている
3. 他のメールアドレスは `allowed_emails` に無い限りサインアップできない。追加したいときは SQL で `insert into public.allowed_emails (email) values ('…')`

Dashboard で確認したい場合: <https://supabase.com/dashboard/project/bzwwprtctvwinkesdfks>

## 追加（2026-12-26）: お店側の LaRa の島を、お店で 1 つに — **本番にはまだ入れていない（店主の OK が要る）**

- `20270115000000_shop_play.sql` を流すだけ（表を 1 つ `shop_play` と、日付だけを返す関数を 1 つ `shop_activity_days`）。LaRa Club の SQL とは関係なく、いつでも流せる。今ある表・データは変えない
- 流す前の版のアプリも、流したあとも、そのまま動く（表が無い間は、今まで通りスマホごと）
- 流したあと: ふたりがそれぞれ 1 回ずつホームを開くと、島がひとつになる。**部屋の置き方は、先に開いたほうが残る**（持ちものは、どちらの分も残る）
- 確かめたこと: `supabase/tests/shop_play_access.sql`（よそのお店・お客さん・ログインなしは読めない・書けない。番号は書きかえられない。消せない）
- やめるとき: `drop table public.shop_play; drop function public.shop_activity_days(date);`（スマホには、合わせたあとの島が残る）

## 追加（2026-12-19）: LaRa Club（お客さん用アプリ）— **本番にはまだ入れていない**

お客さん用の会員証アプリ（`/github.io/club/`）。LINE でログインして、会員証の QR をお店で見せると、来店のスタンプが 1 日 1 個たまる。
決めたこと・全体の考え方は `docs/customer-app-plan.md`。ここは、データベースと受け口の中身と、本番に入れる手順。

しくみ:

- **お客さんは、データベースの別の役割 `club_member` で入る**。お店の表・Planner（`planner` スキーマ）・写真置き場は「ログインした人（`authenticated`）」にしか許していないので、お客さんははじめから何もさわれない。
  お客さんに許しているのは: 自分の `club_members` の行を読む・呼び名（`display_name`）を変える、自分の `club_member_secrets` を読む、自分の `club_visits` を読む、自分の `club_play`（遊んだ記録・2026-12-23）を読む・書く、LaRa の木の大きさ（`club_trees` の `grown` だけ・2026-12-24）を読む、自分が受け取ったごほうび（`club_rewards` のカードの番号と時刻だけ・2026-12-24）を読む。それだけ。
  **家族とつながっている人**（`20261231000000_club_family.sql`・2026-12-24）は、家族の会員の行（呼び名・会員番号）・家族のスタンプの日・家族のごほうびも読める。だれが来た日かの列は読めない。会員証の合言葉のもとと、自分の遊んだ記録（`club_play`。「食べたよ」が入っている）は、家族にも見えない。
  家族でいっしょのお店の記録（`club_family_play`・`20261231010000_club_family_play.sql`）は、家族だけが読める・中身だけ書ける（スタッフにも見えない）
  スマホのない子（`club_kids`・`20270101000000_club_kids.sql`）は、入れた人とその家族だけが読める・呼び名と「食べたよ」と、選んだ友だち（`20270102000000_club_buddy.sql`）だけ書ける・消せる。入れられるのは、自分の子として、呼び名だけ（スタッフにも見えない）
- **いちばん先に要る `20261220010000_atomic_writes_catchup.sql` は、流してある**（2026-12-26、店主の OK で）。会員証の SQL は、レシピ削除や記録の保存の関数を名指しで使うので、これが先に無いと途中で止まる（2026-12-26 に、本番と同じ状態を手元に作って予行練習して見つけた）
- 表（マイグレーション `20261221000000_club.sql`）: `club_members`（会員。会員番号は 1001 から）、`club_member_secrets`（LINE のだれか・会員証の合言葉のもと。本人だけが読める）、`club_visits`（来店 = スタンプ。1 人 1 日 1 行）、`club_signup_tickets`（登録の通行証。サーバーだけがさわる）
- 登録の門（`check_allowed_email`）は「許可リストの人、**または** 通行証がある人」に変わる。通行証は受け口（`club-auth`）が LINE で確かめたあとにだけ作り、登録が済んだらすぐ消す。だから、ふつうのメール登録の窓口から勝手にお客さんにはなれない
- スタンプを押すのは関数 `club_checkin(会員番号, 6 けた)`。お店のメンバー（`shop_members`）だけが呼べる。会員証の 6 けた（30 秒ごとに変わる・RFC 6238）が合っているかを確かめて、今日の分を 1 個だけ足す
- お客さんと LaRa の会話（`20270103000000_club_talk.sql`・Edge Function `club-chat`。**本番にはまだ入れていない**）:
  表 `club_talk_usage`（使った分。数だけ）・`club_reply_heard`（もう聞いた、ためた返事の印）。**話の中身を入れる表は無い。** どちらの表も、お客さんにもお店のメンバーにも見せない。
  さわるのは受け口だけ（サーバーの鍵で、関数 `club_talk_state`・`club_talk_replies`・`club_talk_heard`・`club_talk_used` を呼ぶ）。お店のメンバーが呼べるのは、今月の合計を返す `club_talk_month` だけ。
  入れる順番: ほかの club の SQL を全部当ててから、この SQL → `npx supabase functions deploy club-chat --use-api --remote=bzwwprtctvwinkesdfks --yes`（鍵は `lara-chat` と同じ `ANTHROPIC_API_KEY`）。
  入れる前に確かめること: `docs/lara-village.md` の「公開の前に確かめること」（数を増やした試し・専門の人の目・電話番号・お約束への書き足し）
  LuRu を選んだ人の会話（`20270104000000_club_luru_talk.sql`・`20270104000100_club_luru_replies_seed.sql`。**本番にはまだ入れていない**）:
  表 `luru_replies`（LuRu のためた返事 240 個。LaRa の `lara_replies` とは分けてある: まぜると、お店の LaRa が LuRu の言葉を話してしまう）・`club_luru_heard`（もう聞いた印。家族ごと）。関数 `club_luru_topics`・`club_luru_replies`・`club_luru_heard_mark`（サーバーの鍵だけ）。
  入れる順番: `club_talk` → `club_luru_talk` → `club_luru_replies_seed` → `club-chat` を置く。**LuRu の 2 つを入れずに `club-chat` を置くと、LuRu を選んだ人は、ためた返事が出ない**（毎回 Sonnet が答えるので、回数が早くへる。こわれはしない）
  画面を出すのは、いちばん最後: SQL と受け口を入れて、上の確かめが済んでから、`.env` に `VITE_CLUB_TALK=1` を足す（足すまでは、お客さんのアプリは何も変わらない）
  上限の知らせ（`20270106000000_club_talk_alert.sql`。**本番にはまだ入れていない**）:
  表 `club_talk_alerts`（お店・月・段階ごとの「もう知らせた」印）と、関数 `club_talk_alert_claim(もうすぐの金額, 上限の金額)`（サーバーの鍵だけ。いま知らせるお店を返して、同時に印を付ける）。
  送るのは `lara-push`（15 分ごとの定期の中で確かめる。日本時間 7〜21 時だけ。お知らせをオンにしている、お店のメンバーの端末へ）。金額は `_shared/laraRules.ts` の 1 か所（SQL には数字を書いていない）。
  入れる順番: `club_talk` → この SQL → `lara-push` を置きなおす。**SQL より先に `lara-push` を置きなおしても、こわれない**（関数が無いあいだは、上限の知らせだけ何もしない。朝のお知らせは、いままでどおり）
  お店でできた友だち ①（`20270109000000_club_friends.sql`。**本番にはまだ入れていない**）:
  表 `club_friends`（だれとだれが友だちか、だけ）・`club_friend_codes`（合言葉。10 分で消える）・`club_friend_tries`（まちがえた回数）。**3 つとも、お客さんにも、お店のメンバーにも読めない**（読むのも書くのも、関数だけ）。
  関数 `club_friends()`（お客さんが直接呼ぶ。受け取るものは無い。自分と、家族のカードにいる子の友だちの、つながりの id と相手の呼び名だけを返す）と、`club_friend_code`・`club_friend_join`・`club_friend_remove`（サーバーだけ。受け口 `club-auth` が、ログインした本人を確かめてから呼ぶ）。
  入れる順番: `club_family`・`club_kids` のあと。**入れたら、受け口 `club-auth` も入れ直す**（古い受け口は、友だちの頼みごとを知らない）。入れると、お客さんの設定に「お店の友だち」が出る。お約束のページを出す前に、「お店の友だち」の行（`docs/opening-todo.md`）も見てもらう
  お店でできた友だち ②・伝言（`20270110000000_club_friend_notes.sql`。**本番にはまだ入れていない**）:
  表 `club_friend_notes`（友だち 1 人につき、向きごとに 1 通。中身は言葉の番号だけ）。**お客さんにも、お店のメンバーにも読めない**。
  関数 `club_friend_note`（伝言を残す・取り消す。サーバーだけ）と、形を確かめる `club_friend_note_ok`。`club_friend_list` を、伝言も返す形に作り直す（`club_friends()` は、そのまま）。
  入れる順番: `club_friends` のすぐあと（**いっしょに当てる**）。**入れたら、受け口 `club-auth` も入れ直す**。お客さんに出す前に、届出のこと（`docs/lara-village.md` の「作る前に確かめること」）を、もう一度考える
  お店でできた友だち ③・「今いるよ」「行くよ」（`20270111000000_club_friend_signs.sql`。**本番にはまだ入れていない**）:
  表 `club_friend_shows`（見せる友だちの印）・`club_friend_signs`（いま出している知らせ。1 人につき「今いるよ」「行くよ」を 1 つずつ）。**お客さんにも、お店のメンバーにも読めない**。
  関数 `club_friend_show`（見せる・見せない）・`club_friend_sign`（出す・取り消す）。`club_friend_list` は、知らせも返す形に作り直す。**読むたびに、時間のすぎた知らせを消す**（記録を残さない）ので、`club_friends()` は「読むだけ」の印をはずしてある。
  入れる順番: `club_friend_notes` のすぐあと（**友だちの 3 つは、いっしょに当てる**）。**入れたら、受け口 `club-auth` も入れ直す**
  お店でできた友だち ④・絵のスタンプ（`20270112000000_club_friend_stamps.sql`。**本番にはまだ入れていない**）:
  表は足さない。伝言の形を確かめる `club_friend_note_ok` を入れかえて、絵の番号（`s`）を 1 つ受け取れるようにする（絵だけの伝言もいい。言葉も絵も無いものは断る）。
  入れる順番: `club_friend_signs` のあと（**友だちの 4 つは、いっしょに当てる**）。**入れたら、受け口 `club-auth` も入れ直す**
  お客さんのようす（`20270108000000_club_stats.sql`。**本番にはまだ入れていない**）:
  関数 `club_stats()`（お店のメンバーだけが呼べる）。来店（`club_visits`）と「食べたよ」を、名前なしの数にまとめて返す（表は足さない・新しく集めるものも無い）。
  入れる順番: `club_play`・`club_family`・`club_kids`・公開メニューのあとなら、いつでもよい。入れると、設定の LaRa Club に「お客さんのようす」が出る
  「お店の人に教える」（`20270107000000_club_taste_share.sql`。**本番にはまだ入れていない**）:
  表 `club_taste_share`（お客さんが選んだ印。行があるあいだだけ見える。お客さんは、自分の分と家族の子の分を、付ける・消すだけ。お店のメンバーは読めない）と、関数 `club_taste(会員番号)`（お店のメンバーだけ。その家族の会員証を今日読んでいるときだけ、選んだ人の「よく食べる品の名前 3 つまで」と子どもの呼び名を返す）。
  入れる順番: `club_play`・`club_family`・`club_kids`・公開メニューのあとなら、いつでもよい。入れると、お客さんの設定に「お店の人に教える」が出る。お約束のページを出す（お店の情報を入れる）前に、入れておくこと（お約束に、この話が書いてあるので）
  名前なしの人気（`20270105000000_club_menu_popular.sql`。**本番にはまだ入れていない**）:
  関数 `club_menu_popular()`（お店のメンバーだけが呼べる。お客さん・ログインしていない人は呼べない）。お客さんの「食べたよ」（`club_play`・`club_kids` の `menu`）から、品ごとの「何家族が食べたか」と、同じ日にいっしょに食べた 2 品を数えて返す。さいきん 90 日・5 家族より少ないものは返さない・会員の id や名前や日付は返さない。表は足さない（足すのは関数 1 つだけ）。
  入れる順番: `club_play`・`club_family`・`club_kids`・公開メニューのあとなら、いつでもよい（会話とは関係ない）。入れると、お店のアプリの「お客さんのメニュー」の下に「みんなの人気」が出る。**入れる前に、お客さんのアプリ（「食べたもの」の下の言葉と、お約束）が新しい版になっていること**（古い版は「お店のアプリには出ないよ」と言っている）
- Edge Function `club-auth`（`verify_jwt = false`。入口で自分で確かめる）
  - `{ action: 'line', … }`: LINE に code を渡して本人を確かめる → 会員を用意する → ログイン用の 1 回きりの合言葉を返す。**役割が `club_member` になっていることを確かめてからでないと、合言葉を返さない**（うまく付かなかったら、だれもログインさせない）
  - `{ action: 'leave' }`: 退会。ログインした本人の、お客さんのアカウントだけを消す（会員・スタンプも一緒に消える。お店のメンバーのアカウントは、この入口では消せない）
  - `{ action: 'family_code' }`・`{ action: 'family_join', code }`・`{ action: 'family_leave', who? }`: 家族で 1 枚のカード。合言葉を作る・入る・ぬける（`who` で、家族のその人をはずす）。だれが頼んだかは、ログインの証明で確かめる
- **お店側の受け口（`lara-chat`・`link-preview`・`lara-push`）は、お店のメンバーだけが使える**ようにした（`_shared/auth.ts` の `requireStaff`）。
  今までは「ログインしていれば通す」だった。お客さんも「ログインした人」になるので、そのままだとお客さんのログインで「LaRa に聞く」（AI の利用料がかかる）などを呼べてしまう。
  役割がお店のメンバー（`authenticated`）のときだけ通す。**お客さんを入れる前に、この 3 つを入れ替えておくこと**（下の手順 3）
- 受け取るのは LINE の名前（呼び名の初期値）と、同じ人だと分かるための番号（LINE の `sub`）だけ。メールアドレスは受け取らない（Supabase の決まりでメールの欄が要るので、`line-<番号>@amuy77.github.io` という送り先のない名前を入れる）

手元で確かめたこと（2026-12-19。本番にはさわっていない）:

- `npm run db:check`: 本物の Postgres（16）に Supabase のふり（`supabase/tests/00_stub.sql`）とマイグレーション全部を入れて、`supabase/tests/club_access.sql` を流す。
  お客さんがお店の表（全部）・Planner・写真置き場・`auth.users` を読めない・書けない／ほかの会員が見えない／自分のスタンプを足せない・消せない／`club_checkin` を呼べない／お店のメンバーは押せて、同じ日は 1 個だけ／通行証なしでは登録できない／退会で全部消える。
  わざと権限をゆるめる（お客さんに `recipes` を読ませる・`my_shop_ids()` を呼ばせる）と、テストが落ちることも確かめた
- 6 けたの計算は、データベース側（`club_code`）もアプリ側（`src/club/code.ts`）も、RFC 6238 の見本の値と同じ
- 受け口の中身（`_shared/clubAuth.ts`）は単体テスト 8 本。画面は、LINE も Supabase も作りものに差し替えたスモークテスト（`scripts/club.smoke.spec.ts` と `scripts/smoke.spec.ts` の「club scan」）で、ログインの行き帰り・会員証・スタンプ・退会・カメラでの読み取りまで

**本番でしか確かめられないこと**（入れたあとに、本物の LINE アカウントで 1 回ログインして見る）:

- Supabase が、作ったアカウントに役割 `club_member` を付けて、その役割でデータベースに入れること（付かなければログインできないだけで、お店のデータが見えることはない）
- 送り先のないメールの名前（`line-…@amuy77.github.io`）でアカウントを作れること
- LINE とのやりとり（`api.line.me` の token / verify）。書いたのは LINE の決まり（v2.1）どおりだが、作業場からは LINE に届かないので、本物では動かしていない
- iPhone で「ホーム画面に追加」した Club から LINE でログインしたとき、LINE アプリから Club に戻ってこられるか（Safari に戻ってしまうようなら、LINE アプリを経由しない設定に変える）
- 本番のデータベースは Postgres 17（手元の確認は 16）

本番を読むだけで調べたこと（2026-12-19。何も変えていない）:

- 「だれでも使えるもの」（= 何も許していない役割でも届くもの）は、`public` スキーマでは関数 `activity_days`（中で読む表に許可が無いので、お客さんが呼んでも失敗する）と `set_updated_at`（トリガー専用）だけ。表は 1 つも無い。SECURITY DEFINER の関数も無い
- `planner`・`storage`・`auth`・`vault`・`cron`・`graphql_public` は、だれでもには開いていない（お客さんの役割では入れない）
- `net`（Supabase の pg_net）だけは、だれにでも開いている（もとからの作り）。API に出しているスキーマではないので、アプリのログインからは届かない
- マイグレーションを当てたあとは、`supabase/tests/club_inventory.sql`（読むだけ）で「お客さんにさわれるもの」の一覧を出して、ファイルの頭に書いた「こうなっているはず」と見くらべる

本番に入れる手順（**まだやっていない**。上から順に）:

1. **LINE のチャネルを作る**（店主がやる。無料）: LINE Developers コンソール → プロバイダーを作る → 「LINE ログイン」のチャネルを作る（アプリタイプは「ウェブアプリ」）。
   「LINE ログイン設定」の**コールバック URL** に `https://amuy77.github.io/github.io/club/` を入れる（最後の `/` まで同じに）。チャネルを「公開」にする（「開発中」のままだと、自分しかログインできない）
2. **チャネルの秘密を Supabase に入れる**: Supabase のダッシュボード → Edge Functions → Secrets に、`LARA_LINE_CHANNEL_ID`（チャネル ID・数字）と `LARA_LINE_CHANNEL_SECRET`（チャネルシークレット）を足す。
   **チャネルシークレットは、チャットにもファイルにも書かない**（ダッシュボードに直接入れる）
3. **お店側の受け口を、お店のメンバーだけが使える版に入れ替える**（お客さんを入れる前に）: `lara-chat`・`link-preview`・`lara-push` をデプロイし直す。
   入れ替えたあと、お店のアプリで「LaRa に聞く」・リンクのプレビュー・お知らせの「ためしに送ってみる」が今まで通り動くことを見る
   - **`lara-chat` は入れ替え済み（2026-12-21、店主の OK で）**: `npx supabase functions deploy lara-chat --use-api --remote=bzwwprtctvwinkesdfks --yes` → v5（`ACTIVE`・`verify_jwt = true`）。
     新しい LaRa の自己紹介（LaRa Cafe & Sweets Lab）も一緒に入った。前の本番は 2026-10-04 の v4 で、ほかの違いは「ネタのジャンル名を読む」（本番に `clips.genre_id` があるのを確かめた）と「記録を 1000 件より多く読む」だけ。
     確かめたこと: ログインなし → 401（入口で断る）／ログインしていない鍵（anon）→ 関数が起動して 401「ログインが必要です」。
     このとき（12-22 の昼）Edge Function Secrets に `ANTHROPIC_API_KEY` はまだ無かったので、お店のメンバーが呼ぶと今まで通り 503 `NO_API_KEY` → アプリが相談を預けて、AI ワーカー（定期処理）が答える
   - `link-preview`・`lara-push` は、まだ（お客さんを入れる前にやる）
4. マイグレーション `20261221000000_club.sql`・`20261225000000_club_play.sql`（遊んだ記録）・`20261228000000_club_undo.sql`（スタンプの取り消し）・`20261229000000_club_tree.sql`（LaRa の木）・`20261230000000_club_rewards.sql`（スタンプのごほうび）・`20261231000000_club_family.sql`（家族で 1 枚のカード）・`20261231010000_club_family_play.sql`（家族で 1 つのお店。**上の 1 つと、いっしょに当てる**）・`20270101000000_club_kids.sql`（スマホのない子の呼び名。「だれ？」）・`20270102000000_club_buddy.sql`（LaRa か LuRu を、ひとりずつ選ぶ。**上の 1 つと、いっしょに当てる**）を、この順に当てる → `supabase/tests/club_inventory.sql` を流して、お客さんにさわれるものが想定どおりか見る
5. `npx supabase functions deploy club-auth --use-api --remote=bzwwprtctvwinkesdfks --yes`
6. `.env` に `VITE_LINE_CHANNEL_ID=<チャネル ID>` を書く（公開してよい値。これが入ると、Club に「LINE でログイン」、お店側の設定に「会員証を読む」が出る）→ main に入れて公開。
   いっしょに、「お約束」に出すお店のこと（`VITE_CLUB_ADDRESS`・`VITE_CLUB_OWNER`・`VITE_CLUB_CONTACT`・`VITE_CLUB_TERMS_SINCE`。`docs/opening-todo.md` の「お約束の下書き」）も入れる
7. 本物の LINE でログインして確かめる: 会員証が出る／ログインの証明の役割が `club_member` ／その証明で `recipes` などお店の表を読もうとしても読めない・`lara-chat` を呼んでも断られる／お店側「会員証を読む」でスタンプが押せて、2 回目は「今日はもう押してあるよ」

`.env` に `VITE_LINE_CHANNEL_ID` が無い間は、Club は「もうすぐ使えるようになるよ」とだけ出し、お店側の設定にも「会員証を読む」は出ない（押しても動かないものは見せない）。

メモ:

- **Planner（兄弟アプリ）への申し送り**: Planner は同じ Supabase のログインを使っている。お客さんのログインも「正しいログイン」に見えるので、Planner の API 側でも、役割が `authenticated` の人だけを通すようにしておくと安心（Planner の表そのものは、お客さんの役割では読めない）。Planner は別の担当なので、こちらからは触っていない
- 新しい Edge Function を足すときの決まり: お店側のものは `requireStaff` を使う。`requireUser` は「お客さんも通す」入口（いまは `club-auth` の退会と家族のカード、`club-chat`。`club-chat` は、役割が `club_member` の人だけを通す）
- やめたいとき: `.env` から `VITE_LINE_CHANNEL_ID` を消して公開し直せば、入口が閉じる（表と会員は残る）。お客さんを全員消すなら、`auth.users` から `role = 'club_member'` の行を消す（会員・スタンプも一緒に消える）
- お店が 2 つ以上になったら: いまは「最初のお店」の会員として作る。`club_members.shop_id` があるので、そのとき選べるようにする
- スタンプを取り消したいとき（押しまちがい）: 押したあとの「今日のスタンプを取り消す」（関数 `club_checkin_undo`。お店の人だけ・今日の 1 個だけ）。前の日までの分は画面からは消えないので、`delete from club_visits where id = …`（サーバーの鍵で）
- ごほうびを渡した印を消したいとき: その日のうちは「渡した印を取り消す」（関数 `club_reward_undo`）。前の日までの分は `delete from club_rewards where id = …`（いちばん新しいカードの分から）。`club.sql`・`club_undo.sql`・`club_rewards.sql` のどれかを流しなおしたら、そのあとの分（`club_rewards.sql`・`club_family.sql`・`club_family_play.sql`）も順に流しなおす（スタンプの関数と、お客さんが読めるものを、あとの分が作り直しているため）
- 家族のカードをほどきたいとき（サーバーの鍵で）: `select public.club_family_leave('<会員の user_id>')`。スタンプもごほうびの印も動かない。お店は、アプリでぬけたときと同じに分かれる
- 家族の続きを受け取って、自分のお店が変わってしまったと言われたとき: 受け取る前の姿が `club_play.before` に 1 つだけ残っている（`update club_play set data = before where user_id = …` で戻せる。本人に確かめてから）

## 追加（2026-12-21）: お客さんのメニュー（公開メニュー）— **本番に入れた（2026-12-21）**

LaRa Club に「LaRa のメニュー」を出す。**会員でなくても（ログインしなくても）見られる**（会員になる前の入口）。
お店側は、お店のメニューのレシピの画面の「お客さんのメニューに出す」から 1 品ずつ出して、設定 › お客さんのメニュー（お店のメニューの一覧のいちばん上からも行ける）で並べ替え・直す・外す。

しくみ（マイグレーション `20261221010000_public_menu.sql`）:

- **レシピ（`recipes`）そのものは、お客さんに見せない**（材料・作り方・原価・メモ・試作の名前が入っているから）。
  お客さんに見せるものは、別の表 `menu_items` に、お店の人が選んで書いたものだけ: 名前（レシピとは別。30 字まで）・ひとこと（80 字まで）・値段（税込）・分け（スイーツ／ドリンク／サンドイッチ／そのほか）・アレルギー・写真・見せるかどうか・並び順
- だれが何にさわれるか:
  - お店のメンバー（`authenticated`）: 自分のお店の品を、読む・足す・直す・外す（`my_shop_ids()`）
  - ログインしていない人（`anon`）とお客さん（`club_member`）: **見せている品（`visible`）の、見せる列だけ**読める（`id, shop_id, name, blurb, price, section, allergens, photo, sort, updated_at`）。
    もとのレシピ（`recipe_id`）・書いた人（`created_by`）・見せるかどうか（`visible`）は読めない。書くことはできない
  - 表の権限は列ごとに許している（`grant select (列…)`）。`select *` はお客さんには断られる（アプリは列を名指しで読む）
- 1 つのレシピから 1 品（`recipe_id` は 1 回だけ）。レシピを消すと、メニューからも消える
- レシピの値段を変えると、メニューの値段も同じになる（原価率に使う値段と、お客さんに見せる値段がずれないように）。レシピの写真を替えると、写真を「出す」にしている品だけ替わる（トリガー `recipes_menu_items`）
- アレルギーは特定原材料 9 品目（えび・カシューナッツ・かに・くるみ・小麦・そば・卵・乳・落花生。カシューナッツは 2026-04-01 から。`20261226010000_menu_allergen_cashew.sql`）。**「まだ確かめていない」（null）と「どれも使っていない」（空）を分けて持つ**。
  確かめていない品は、お客さんには「アレルギーは、お店の人に聞いてね」と出す。材料からの当て推量（`guessAllergens`）は、お店の人が確かめるまで、お客さんには出さない
- **レシピに新しい材料が入ると、「確かめた」がはずれる**（`20261227010000_menu_allergen_recheck.sql`）。材料の名前が 1 つでも増えたら `allergens` を null にもどして、前の印を `allergens_before`（お客さんには読めない列）に残す（トリガー `recipes_menu_allergens`）。
  確かめ直すと `allergens_before` は空になる（トリガー `menu_items_allergens_done`）。このマイグレーションの前でも、アプリはそのまま動く（見直しの知らせが出ないだけ）
- 写真は、レシピの写真と同じ置き場所（`photos` バケット。もともと URL を知っていれば見られる）を指すだけ。新しい置き場所は作っていない
- LaRa Club のマイグレーション（`20261221000000_club.sql`）とは別に当てられる（`club_member` の役割が無ければ作る）。**どちらを先に当ててもよい**

手元で確かめたこと（2026-12-21。本番にはさわっていない）:

- `npm run db:check` に `supabase/tests/menu_access.sql` を足した: 同じお店の 2 人が足せる・直せる／ほかのお店の人は見えない・書けない／ログインしていない人とお客さんは、見せている品の見せる列だけ読めて、`recipe_id`・`visible`・`*` は断られる・書けない・レシピは 1 行も見えない／
  値段と写真がレシピについてくる（写真を出していない品には出ない）／名前はレシピと別／レシピを消すとメニューからも消える／トリガーの関数は外から呼べない
- `supabase/tests/club_access.sql` の「お客さんが読める表」に `menu_items` が増えたことも、テストで固定した（増えたり減ったりしたら落ちる）
- 画面は、作りものの Supabase でスモークテスト（`scripts/smoke.spec.ts` の「public menu」と、`scripts/club.smoke.spec.ts` の「club menu」）

本番に入れた手順（2026-12-21。店主の OK をもらってから）:

1. 読むだけで前提を確かめた: `menu_items` はまだ無い・`shops`（1 件）・`my_shop_ids()`・`set_updated_at()`・`recipes.price`／`hero_image` がある・`club_member` の役割はまだ無い（このマイグレーションで作られる）。Postgres 17.6
2. マイグレーション `20261221010000_public_menu.sql` を当てた（`database/query`）
3. `supabase/tests/club_inventory.sql` を流した: `public` の表でお客さんにさわれるのは `menu_items`（`select（一部の列）`）だけ。ほかは前から分かっているもの（`net.*`、だれでも呼べる `activity_days`・`set_updated_at`）だけ。トリガーの関数 `menu_items_follow_recipe` は出ない
4. 公開の鍵（ログインしていない人）で本物の API から: 見せる列を名指しすると読める（品が 0 なので空）／`*`・`recipe_id`・`visible` は 42501 で断られる／足そうとしても断られる／`recipes` は 1 行も見えない

まだ見ていないこと: お店のアプリで 1 品出して、ログインしていないブラウザで `https://amuy77.github.io/github.io/club/#/menu` を開いて見えること（アプリを公開したあとに）

表が無い間（当てる前）は、お店側の 設定 › お客さんのメニュー は「もうすぐ使えるようになるよ」とだけ出て、レシピの画面とお店のメニューの一覧の入口は出ない。LaRa Club のメニューは「いま準備しているよ」と出る（こわれない）。

## 追加（2026-12-19）: LaRa からのお知らせ（プッシュ通知）

朝、決めた時刻に「今日の宮崎の天気と仕込みのひとこと」がスマホに届く。月曜は「手紙が届いたよ」も。設定 › お知らせ で端末ごとにオン・オフと時刻を決める。

しくみ（外のサービスは使わない。Supabase と、端末の通知の窓口だけ）:

- アプリ: 端末の宛先（endpoint と鍵）を `push_subscriptions` に本人の行として入れる。サービスワーカー（`public/push-sw.js`）が受け取って表示する
- Edge Function `lara-push`（`verify_jwt = false`。入口で自分で確かめる）
  - 定期（合言葉 `x-lara-cron` 付き）: 朝の時刻になった端末に送る。同じ日に 2 回は送らない（`push_log`）。届かなくなった宛先は消す
    同じ定期の中で、お客さんとの会話が今月の上限の 8 割をこえた・上限をこえたお店の人にも、月に 1 回ずつ知らせる（日本時間 7〜21 時だけ。`club_talk_alert_claim`。関数が無いあいだは何もしない）
  - アプリから（ログインした本人）: `{ action: 'test' }` で自分の端末にためしの 1 通
- 15 分ごとの呼び出し: `pg_cron` → `pg_net`（マイグレーション `20261220000100_push_cron.sql`）。合言葉は Vault の `lara_push_cron` から読む
- 送り方は Web Push の決まり（RFC 8291 / 8292）そのまま。`supabase/functions/_shared/webpush.ts`（決まりの見本と 1 バイトも違わないことをテストで確かめてある）
- 送り先は通知の窓口だけ（Google・Apple・Mozilla・Microsoft）。それ以外の宛先には送らない
- 同じプロジェクトで Planner も自分の通知を動かしている（cron の `planner-reminders`、Vault の `planner_*`）。LaRa のものは名前を分けてある（cron `lara-push`、Vault `lara_push_cron`、Secrets `LARA_*`）ので、互いに触らない

本番に入れた手順（**2026-12-19 に全部済み**。もう一度やるのは、鍵を作り直したいときだけ）:

1. マイグレーション `20261220000000_push.sql`（表 2 つ）を当てる
2. `SUPABASE_ACCESS_TOKEN=… node scripts/push-setup.mjs` … 鍵の組と合言葉をその場で作って、Edge Function Secrets（`LARA_VAPID_PUBLIC_KEY` / `LARA_VAPID_PRIVATE_KEY` / `LARA_PUSH_CRON_SECRET`）と Vault（`lara_push_cron`）に入れる。秘密の値は画面にもファイルにも出ない。表示されるのは公開鍵だけ
3. 表示された公開鍵を `.env` の `VITE_VAPID_PUBLIC_KEY` に書く（公開してよい値。これが入るとアプリに「お知らせ」の行が出る）
4. `npx supabase functions deploy lara-push --use-api --remote=bzwwprtctvwinkesdfks --yes`
5. マイグレーション `20261220000100_push_cron.sql`（15 分ごとの呼び出し）を当てる
6. iPhone は Safari で開いて「ホーム画面に追加」→ そのアイコンから開く → 設定 › お知らせ → オン →「ためしに送ってみる」

確かめたこと（2026-12-19）:

- 表: `push_subscriptions` 13 列・RLS あり・ポリシー 4 つ・トリガー 1 つ。`push_log` 4 列・RLS あり・ポリシーなし（ログインした人からは読めない。サーバーの鍵だけが読み書きできる）
- 関数 `lara-push`: `verify_jwt = false` で動いている。ログインなし → 401、合言葉ちがい → 401、GET → 405
- 定期: `cron.job` に `lara-push`（`*/15 * * * *`）。同じ呼び方で 1 回呼んで 200 `{"due":0,"sent":0}`（まだ端末が無いので 0）
- **まだ確かめられていないこと**: 本物のスマホに届くところ。作業場のブラウザは通知を受け取れないので、main に入ったあと iPhone で「ためしに送ってみる」を押して確かめる

メモ:

- iPhone・iPad は、ホーム画面に追加したアプリでしか通知を受け取れない（iOS 16.4 以降）。Safari のタブのままでは届かない
- 鍵を作り直す（手順 2 をもう一度）と、前の鍵でオンにした端末には届かなくなる。アプリを開いて、お知らせをもう一度オンにすれば直る
- ログアウトすると、その端末のお知らせはオフになる（同じ端末で次にログインした人に、前の人のお知らせが届かないように）。もう一度ログインしたら、設定 › お知らせ でオンにし直す
- 止めたいとき: `select cron.unschedule('lara-push');`（表と関数は残してよい）
- 5 回つづけて届かなかった端末には送らなくなる（アプリでもう一度オンにすると戻る）。`push_log` は 40 日で片づく

## 追加（2026-12-19）: 本物の天気（宮崎）と、きろくに付く天気

- 天気は **気象庁ホームページ**（`www.jma.go.jp/bosai/…` の公開データ。無料・キー不要）をアプリが直接読む。Supabase は通らない。
  場所は宮崎（府県 `450000` ・地域 `450010` ・アメダス `87376`）。変えるときは `src/features/weather/jma.ts` の `SHOP_PLACE`。
  出典は設定の「天気」と分析の「天気と売れ方」に書いてある（気象庁の利用規約で必要）。設定の「天気」をオフにすると、読みに行かない。
- `20261219000000_day_weather.sql` は **適用済み**（2026-12-19。Management API の `database/query` で流し、列 12・RLS 有効・ポリシー 4 つ・REST から見えることを確認）。
  `day_weather`（日付・空・予報のことば・最高/最低・雨量・日照）を追加。データは人ごと。
  アプリを開いたときに、今日のぶん（途中の値）と、過ぎた日（気象庁の観測から決めた確かな値。さかのぼれるのは 10 日ほど）を 1 行ずつ残す。
  表が無くても、お店の天気・今日の天気は出る（出ないのは「過ぎた日の天気」と分析の「天気と売れ方」だけ）。何度流しても同じ結果。DELETE はしない。

## 更新（2026-10-12）: 住所からお店の場所を探す

- iPhone の共有リンクの行き先は `maps.google.com/?q=〒番号 住所 店名&ftid=…` の形で、座標が入っていない。アプリで店名と住所を分けて読み、住所から場所を探してピンを置く。
- Edge Function `link-preview` に `{ geocode: "住所" }` の使い方を追加（国土地理院の住所検索 `msearch.gsi.go.jp/address-search/AddressSearch` を引いて `{ lat, lng, title }` を返す。無料・キー不要）。
  国土地理院いわく「主に地理院地図用・ずっと使えるとは限らない」ので、使えなくなったら「地図を押してピン」で保存できる。CLI でデプロイし直した。SQL は無し。

## 更新（2026-10-12）: link-preview が Google マップの短縮リンクをたどる

- `maps.app.goo.gl` はブラウザに見えるアクセスだと転送（302）ではなく中継ページを返すので、店名も場所も読めなかった。
  短縮リンクだけは User-Agent を付けずに転送をたどり、Google マップの URL に着いたらそれを `final_url` で返す（お店のページなら og:title・og:image も読む）。ほかの URL の動きは同じ。
- Edge Function `link-preview` を Supabase CLI（`functions deploy link-preview --use-api`）でデプロイし直した。SQL は無し。

## 追加（2026-10-12）: ノートの「📍 お店」（お気に入りのお店）

- `20261012000000_places.sql` を **SQL エディタで実行する**。
  `places`（店名・Google マップのリンク・場所・住所・エリア・ジャンル・価格帯・★・また行きたい・メモ・写真・行った日）を追加。データは人ごと。
  流す前は「お店リストの準備がまだです」と出るだけ（ほかの画面は今まで通り動く）。何度流しても同じ結果。DELETE はしない。
- 地図は国土地理院の淡色地図（無料・キー不要）。リンクから店名と場所を読むのは、今ある Edge Function `link-preview` をそのまま使う（デプロイし直し不要）。

## 追加（2026-10-11）: 新しい人のジャンルは空から

- `20261011000000_fresh_start_genres.sql` を **SQL エディタで実行する**。
  これから登録する人には最初のジャンル（コーヒーなど 4 つ）を入れない。侑磨以外（今は彩加さん）のジャンルと昔のカテゴリを消して空にする（ネタやレシピは消えない。侑磨のデータには触らない）。

## 追加（2026-10-10）: 2 人ともオーナーに

- `20261010000000_both_owners.sql` を **SQL エディタで実行する**。今いるお店のメンバー（侑磨・彩加）を全員オーナーにする。これから登録する人はスタッフのまま。

## 追加（2026-10-09）: 材料の仕入れ値（原価・粗利）

- マイグレーション `20261009000000_ingredient_prices.sql` を **SQL エディタで実行する**。
  `ingredient_prices`（材料名・仕入れの量と単位・値段）を追加。データは人ごと。レシピの原価・原価率・粗利と、分析の粗利に使う。
  流す前は原価の欄が出ないだけ（アプリは今まで通り動く）。

## 追加（2026-10-08）: 段階 1（価格・お店とメンバー）

- マイグレーション `20261008000000_stage1_price_shop.sql` を **SQL エディタで実行する**（アプリの更新より先に）。
  - `recipes.price`（税込・円）を追加。お店のメニューの編集画面で入れると、分析に売上が出る。
  - `shops` / `shop_members` を追加し、いまいる人を 1 つのお店（LaRa）のメンバーに（許可リストで「オーナー」の人がオーナー）。データ（ネタ・レシピ・記録）は今まで通り人ごとに別々。
  - これから登録する人（許可リストにいる人）も自動でそのお店に入る。
- 何度流しても同じ結果。DELETE はしない。

## 追加（2026-10-07）: レシピの種類に「アイデア」

- マイグレーション `20261007000000_recipe_purpose_idea.sql` を **SQL エディタで実行する**（アプリの更新より先に）。
  `recipes.purpose` に `'idea'` を足すだけ（データは変えない）。お店のメニューはノートの「メニュー」タブに、図鑑は アイデア／参考／未分類 になる。
  当てる前に「アイデア」で保存すると「SQL の実行がまだみたい」と出る。

## 追加（2026-10-06）: ネタ帳のカテゴリを「ジャンル」に統一

- マイグレーション `20261006000000_clip_genres.sql` を **SQL エディタで実行する**（アプリの更新より先に）。
  ネタに `genre_id` が付き、今までのネタ帳のカテゴリ（その他を除く）がジャンルに移る（同じ名前はまとめる）。各ネタも同じ名前のジャンルに付け替わる。
  `clip_categories` と `clips.category` は消さずに残してある（使わなくなるだけ）。何度流しても同じ結果。
- Edge Function `lara-chat` も更新あり（ネタのジャンル名を読む）: SQL を流した **あとで** `supabase functions deploy lara-chat`（任意。しなくても今まで通り動く）

## 追加（2026-10-05）: 書き込みを DB 関数に・他人の行を指せないように

- **済み（2026-12-26、店主の OK で）**: 本番に入っていないと分かったので、**`20261220010000_atomic_writes_catchup.sql`** を流した（関数 8 つと、他人の行を指せないチェック 4 つ。ログインなし・公開の鍵だけでは呼べない）。
  **下のファイルは、もう流さない**（そのまま流すと、あとで新しくした関数が昔に戻る）
- マイグレーション `20261005000000_atomic_writes.sql` を **SQL エディタで実行する**。
  メニュー記録の保存・レシピ削除・採用中の切り替え・カテゴリ削除・並び替えが DB 関数 1 回になる（途中で止まって不整合、が無くなる）。
  当てる前でもアプリは今までのやり方で動く（関数が無ければ自動で戻る）。
  同時に、他人のレシピやジャンルを自分の行から指せないチェック（2 人目を迎える準備）と、`activity_days` の日付のずれも直る。
- Edge Function `link-preview` と `lara-chat` も更新あり（DNS の検査強化、エラー文面）: `supabase functions deploy link-preview` / `lara-chat`

## 2 人目を足す（彩加さん）

データは最初から「ログインした本人の分しか見えない」（RLS）ので、同じアプリ・同じプロジェクトのまま、アカウントを足すだけでよい。

1. SQL エディタで許可リストに入れる: `insert into public.allowed_emails (email, note) values ('<彩加さんのメール>', '彩加') on conflict do nothing;`
2. 本人が公開 URL を開いて「はじめての登録」→ ジャンル・カテゴリ入りの空っぽのお店ができる（ネタ帳・図鑑・記録の一覧は別。LaRa に相談するときだけ、同じお店のみんなのレシピとネタを見て答える）
3. Planner も同じメールで登録すれば、ホームの「今日の予定」も本人の分が出る
4. AI の裏方（Routine）はジョブの `user_id` ごとに処理するので、本人の写真も届く（`routines/ai-worker.md`）
5. 店名やキャラは共通。本人用に変えたくなったら「プロフィール設定」として別途

## 追加（2026-10-04）: 写真バケットの一覧を非公開に

- マイグレーション `20261004000000_photos_select_own.sql` を **SQL エディタで実行する**（Dashboard → SQL Editor に貼り付けて Run）。
  `photos_select_public`（誰でも `storage.list()` で全パスが取れていた）を外し、本人の prefix だけ SELECT できるようにする。
  写真の URL（`/object/public/…`）は public バケットなので今まで通り見える。当てるまでアプリは今まで通り動く。
- Edge Function `lara-chat` も更新あり（レシピを新しい順に読む）: `supabase functions deploy lara-chat`

## 追加（2026-12-24）: ログインしていない人の権限を、本当に使うものだけに — **本番に入れた**

本番の表の「かぎ」を読むだけで点検した（2026-12-24）。全部の表で RLS がオンで、ログインしていない人に見えるのは公開メニューの「見せる」品だけ。穴は無かった。
ただ、Supabase は新しい表に、ログインしていない人（`anon`）の権限を自動で付ける。この先どこかで RLS を書き忘れると、その表だけ外から見えてしまうので、もともとの権限も外しておく（二重のかぎ）。

- マイグレーション: `20261227000000_lock_anon.sql`。`anon` から全部の表・連番・関数を外して、公開メニューの読める列だけ付け直す。これから作る表にも、自動では付かない
- お店の人・お客さん・裏方の権限は変えない。アプリの動きも変わらない（ログインの前に読んでいるのは、公開メニューだけ）
- **これから、ログインしていない人に見せる表を足すとき**は、そのマイグレーションで `grant select (列) … to anon` を名指しで書く
- 確かめたこと: `supabase/tests/anon_access.sql`（公開メニューのほかは断られる・お店の人は今まで通り・新しい表は、はじめから見えない）。お客さん用の表（`club.sql`・`club_play.sql`）より先に入れても、後に入れても同じ
- **済み（2026-12-24、店主の OK で）**。`anon` の権限は `menu_items` の 10 列だけになった（前は 16 の表に全部の権限と、関数 2 つ）。外から公開の鍵だけで読んで、メニューは 200・レシピ／ネタ／覚えたこと／登録メール／関数は 401。お店の人の役割では、レシピ 131・ネタ 169 が今まで通り読める
- 戻し方: `grant all on all tables in schema public to anon;`（RLS はそのままなので、戻しても中身は見えない）

## 追加（2026-09-28）: 確認画面・★評価・レシピの版・LaRa に聞く

- マイグレーション `20260928010000_review_rating_versions.sql` を適用済み（`clips.rating` / `clips.needs_review`、`recipes.rating` / `family_id` / `variant_label` / `is_main`、`ai_jobs.kind` に `consult`）
- Edge Function `lara-chat` をデプロイ済み（`verify_jwt = true`）。Claude API で、呼び出した本人のレシピとネタだけを読んで答える（いまの作りは、下の「追加（2026-12-22）」）
- **リアルタイムの「LaRa に聞く」には Claude API キーが必要（2026-12-23 0:08 に店主が入れた）。** キーが無い・残高が無いあいだは、アプリが相談を `ai_jobs`（`consult`）に預け、定期処理（8:00〜23:00 の毎時）が答えて受信トレイに返す
- キーを入れる手順: Claude Console（https://platform.claude.com）で API キーを作る → Supabase ダッシュボード → Edge Functions → Secrets に `ANTHROPIC_API_KEY` を追加。再デプロイ不要
  - 料金の用意（2026-12-22 に公式ページで確認）: Claude の Max / Ultra プランには、毎月の API クレジットが付く（Max 100 ドル・Ultra 200 ドル。Pro と無料には付かない）。Claude の 設定 › Billing の「API credits」で Console の組織をつなぐ（つなぎ先は自分では変えられない。入って 7 日たってから）。使い切ると止まるだけで、請求はされない。付かないプランは、Console の Billing でクレジットを買う（1 年で期限切れ・返金なし）
  - 参考: https://platform.claude.com/docs/en/about-claude/api-credits-for-subscribers
- 料金の目安: 下の「追加（2026-12-22）」。Console で月の上限を設定しておくと安心

## 追加（2026-12-22）: LaRa との会話（Opus 5.6・目次方式）と、話すほど育つしくみ

### 節約（答えの質は落とさない）

- モデルは `claude-opus-5-6`（effort medium）。決めているのは `supabase/functions/_shared/laraChat.ts` の `MODEL`
- 前は、レシピとネタの中身を毎回まるごと送っていた（約 10 万字。しかもネタのメモは 300 字で切れていて、168 件のうち 104 件が途中までだった）。
  いまは**目次**（約 3 万字）だけを送って、LaRa が要るものだけを道具 `look` で開く。**開いたものは切らずに全部読む**ので、送る量は減って、読める中身は増えた（`_shared/laraBook.ts`）
- 変わらないもの（LaRa の決まりごと → 目次）を前に、変わるもの（おぼえたこと → 今日の日付や、いま見ているレシピ）を後ろに置く。続けて話す（5 分以内）と、前の部分はキャッシュから 1/20 の値段で読まれる
- 目次の番号は作った順。ネタを足しても、前の番号はずれない
- 「覚えて」「なに覚えてる？」「あれ、どうなった？」は、アプリの中だけで返す（Claude を呼ばないので 0 円）
- なんでもない話には、目次も渡さない（2026-12-23。下の「なんでもない話も、LaRa が自分で考えて答える」）
- 使った分は 1 回ごとに `lara_chat_usage` に数だけ残して（会話の中身は残さない）、設定に「LaRa と話した分　約◯円」と出す

料金の目安（**見積もり**。1 字 = 1 トークン、1 ドル = 150 円として計算。本物の請求で確かめたものではない）:

| | 前の作り + Opus 5 | いまの作り + Opus 5.6 |
|---|---|---|
| 話しはじめの 1 回 | 約 100 円 | 約 33〜37 円 |
| 続けて話す（5 分以内） | 10〜25 円 | 約 8〜12 円 |
| 月 30 回くらい相談 | 2,000〜3,500 円 | 約 1,350 円 |

- 前払いの残高が無くなると、受け口は 503 `NO_CREDIT` を返す。アプリはキーが無いとき（`NO_API_KEY`）と同じに、相談を預けて、AI ワーカーが答える
- Opus 5.6 は、送った内容が Anthropic に 30 日間保管される設定でないと使えない（保管しない契約だとエラーになる）

### 話すほど育つ — LaRa は、お店のふたりの家族（1 匹だけ）

- 表（マイグレーション `20261222000000_lara_memories.sql`）: `lara_memories`（おぼえたこと。お店ごとに 120 個まで）と `lara_chat_usage`（使った分）
- **だれと話しても、同じ LaRa。おぼえたことは全部、同じお店の人みんなに見える**（店主の希望。2026-12-22）。お客さん（LaRa Club）と、ほかのお店の人には見えない（データベースの RLS が止める）

| 種類（`kind`） | 中身 |
|---|---|
| `shop` お店のこと | 決めたこと・仕入れ・設備・試した結果 |
| `plan` やりかけ | これからやること |
| `person` ふたりのこと | 好み・苦手・誕生日など |
| `moment` 思い出 | うれしかったこと・はじめてできたこと |

- **ないしょの話は、おぼえない**（ふたりとも見えるので）。「ないしょ」「秘密」「サプライズ」「言わないで」が入った話のときは、Claude が書いても受け口が捨てる（`isPrivateTalk`）
- LaRa は、設定の「あなたの名前」で呼ぶ（会話でも、お店でのひとことでも。決めていなければ「店主さん」）
- おぼえるのに Claude をもう 1 回呼ばない。返事の最後に、店主には見えない `<memo>` を書いてもらい、受け口が読み取って外す（`_shared/laraMemory.ts`）。1 回の返事で 3 つまで。パスワード・電話番号・リンクのようなものは、書かれても捨てる
- おぼえたら、返事の下に「おぼえたよ「…」」と出す。ちがっていたら「元に戻す」で 1 回で戻せる。全部の一覧は 設定 › LaRa が覚えたこと（書き直す・忘れさせる・自分で足す）
- おぼえたことは、次の相談から LaRa が踏まえて答える。やりかけは、次の日以降に話しかけたとき LaRa のほうから「あれ、どうなった？」と聞く（1 日 1 つまで・同じことは 7 日あける）
- 写真を読むときのルール（`ai_preferences`）は、別のもの。今まで通り
- 表が無いあいだは、アプリはおぼえるしくみごと出さない（受け口も、おぼえずに答えるだけ）

### ひとりごとも育つ（新しいことば）

- 表（マイグレーション `20261222010000_lara_lines.sql`）: `lara_lines`。ホームの 3D のお店で、LaRa がひとりでつぶやく言葉が増えていく
- 増え方は 2 つ
  - **話したついで**（`source = talk`）: 会話の `<memo>` に「ひとりごと: …」を 1 つ書いてもらう。その話をした日のうちに、お店でつぶやく
  - **毎日**（`source = daily`）: 定期処理の AI ワーカー（一次）が 1 日 1 回、8 個書く。おぼえたこと・最近のメニュー・増えたレシピ・季節から。API キーは使わない（プランの中）
- 1 つの吹き出しは 22 文字まで、1〜3 個。決まりに合わないものは、アプリも受け口も言わせない（`_shared/laraLines.ts` の `goodSay`）
- 増えるほど、もとのセリフよりよく言うようになる（`laraVoice.ts` の `learned.*`）。お店で言うのは新しいほうから 300 個。気に入らない言葉は、設定 › LaRa が覚えたこと › 新しいことば で忘れさせる
- お店の中の話が入るので、LaRa Club（お客さん）では言わない

### 本番に入れる手順

1. **済み（2026-12-22、店主の OK で）** マイグレーション `20261222000000_lara_memories.sql` を当てる（表を 2 つ足すだけ。今ある表には触らない。2 回流しても大丈夫）。RLS が効いていて、お客さんとログインなしの役割には何の許可も無いことを確かめた
2. **済み（2026-12-22）** `npx supabase functions deploy lara-chat --use-api --remote=bzwwprtctvwinkesdfks --yes` → v6（`ACTIVE`・`verify_jwt = true`）。ログインなし・公開の鍵だけ → 401
3. **済み（2026-12-22）** 定期処理（AI ワーカー 一次・精読）のプロンプトを、`routines/ai-worker.md` の新しい版に入れ替える（API キーが無いあいだの相談でも、おぼえる・思い出すようになる）
4. **済み（2026-12-22、店主の OK で）** マイグレーション `20261222010000_lara_lines.sql` を当てる（表を 1 つ足すだけ）。当てた日から、ひとりごとが増え始める
5. **済み（2026-12-22）** アプリを公開する（main に入れる。PR #18 はマージ後の画面テストが落ちて公開が飛ばされ、テストを直した PR #19 といっしょに公開された）。1〜4 と順番が前後しても、アプリは壊れない

### なんでもない話も、LaRa が自分で考えて答える（2026-12-23）

キーを入れて最初に話しかけた「昨日は何してたの？」が、決まった返事（使い方の案内）になった。ホームの「聞く」は、15 文字より短い雑談を Claude に渡していなかったため。

- **アプリの中だけで返すもの（0 円）**: あいさつだけ・お礼・件数・予定・今日やること・記録・おすすめ・手元の検索・「覚えて」。その言葉「だけ」のとき（`localLara.ts` の `only`）。「おはよう、昨日は何してたの？」のように続きがあれば Claude へ
- **Claude に渡すもの**: 相談、なんでもない話（`talk: chat`）、手元で見つからなかった探しもの（`talk: find`）。Claude が使えないときは今まで通り（相談は預かる・雑談は決まったひとこと）
- **雑談には目次を渡さない**（`light`）。レシピの話になれば、LaRa が `look` で探す。5 分以内に目次を渡していたら（相談のつづきなど）、渡したまま続ける
- **LaRa 自身の毎日**（`_shared/laraLife.ts`）: 島の暮らし・昨日と今日の本物の天気（`day_weather`）・最近のひとりごと（`lara_lines` の新しい 12 個）と、その端末の島であったこと（釣り・浜辺・花壇・服・遊びに来た友だち。`lifeNotes.ts`）を渡す。作り話にしてよいのは LaRa と島のことだけで、お店の本当のことは作らない。AI かとまじめに聞かれたら、正直に答える
- 料金の目安（**見積もり**。本番のノートの大きさで計算、1 ドル = 157 円）: 話しはじめ 約 5〜6 円、つづき（5 分以内）約 2 円。目次つきのままだと、話しはじめが約 24〜36 円だった

本番に入れる手順: `npx supabase functions deploy lara-chat --use-api --remote=bzwwprtctvwinkesdfks --yes`（データベースは変えない）と、アプリの公開。どちらが先でも壊れない。**受け口は済み（2026-12-23、店主の OK で。v12。ログインなし・公開の鍵だけ → 401）**。版の番号は、秘密の値を入れ直したときにも進む（入れ替える前に、本番の中身が元の版と同じことを確かめた）

### タップするとそのまま話せて、さそうと本当にいっしょに遊ぶ（2026-12-23）

- **LaRa をタップすると、ひとこと言うのと同時に会話が始まる**（カメラもそばへ寄る）。そのひとことに返事ができる（LaRa が言ったことも、会話としていっしょに渡す）。
  キーボードは入力欄にさわるまで出さない。ほかの所をタップするとしまう（30 分は続きから）。何もしなければ、少しして LaRa は自分のことに戻る。
  タップしただけなら Claude もデータも使わない（0 円）。ボタンの名前は「聞く」から「話す」に変えた（この文書の、これより前の日付の「聞く」は同じボタン）
- **さそうと、本当に始める**: 外で遊ぶ・お店に帰る・釣り・夜空・たからもの・LuRu を呼ぶ・おどる（名前の一覧は `_shared/laraActs.ts`）
  - 「釣りしよう」のような決まった言い回しは、アプリの中だけで分かる（`src/features/home/chat/acts.ts`。0 円）
  - 自由な言い回し（「どこか連れてって」など）は Claude が受けて、返事の最後に `<do>名前</do>` を書く。`lara-chat` がそれを外して `act` で返し、アプリが始める。
    アプリが送った「いまできること」（`can`）に無いものは、書かれていても捨てる。データを変えたり、外へ送ったりすることは、一覧に無い
  - さそわれている間は、もう届いている郵便を見に行くのはあと（帰ってから見に行く）

本番に入れる手順: `lara-chat` を入れ直す（データベースは変えない）と、アプリの公開。どちらが先でも壊れない（受け口が前の版のあいだは、決まった言い回しのさそいだけが動く）。**受け口は済み（2026-12-23、店主の OK で。v13。ログインなし・公開キーだけの呼び出しは 401 になることを確認）。**

### LaRa のほうからさそう・なでる・かけよってくる（2026-12-23）

アプリの中だけのこと（Claude もデータベースも使わない。0 円。`lara-chat` も変えない）。

- **LaRa のほうから「つり、しない？」とさそう**: 吹き出しに「いいよ！」「あとでね」が付いて、ひと押しで本当に始まる。会話の中なら「うん」「あとでね」と書いてもいい（`src/features/home/chat/askOut.ts`）
  - ひとりごとのかわりに、または LaRa をタップしたときに、ときどき。1 日 4 回まで・8 分あける・「あとでね」と言われたら 1 時間は言わない（この端末だけの記録 `lara.home.ask`）
  - さそうのは、いま本当にできることだけ。時間と天気に合わせる（晴れた夜は星、雨の日は外にさそわない）。前と同じことは続けない
  - 答えなくてもいい。少しすると消えるだけで、何も減らない。断っても、すねない
- **なでる**: 指で LaRa をこすると、目を細めてよろこぶ。指が乗っている間は、歩いている途中でも立ち止まって待つ。寝ているときは起こさず、寝たまま、むにゃむにゃ言う。
  指が LaRa から離れたら、そこからはいつもの見まわし（360°）。LaRa Club の LaRa も、なでられる
- **かけよってくる**: 1 時間以上たってから開くと、お店の手前までかけよってきて手をふる（寝ている時間と、記録してきた直後は、しない）

### LaRa とボールで遊ぶ

お店のバランスボールをつつくと、LaRa が小走りでやってきて、こっち（画面の手前）へけってくれます。手前に来たボールをまたつつくと LaRa に返って、続けるとラリーになります（2 回目からは、頭の上に回数）。

- LaRa は 9 秒ほど次を待っています。つつかなければ自分のしていたことに戻り、ボールはひとりでに置き場所へ戻ります。何も減りません
- 寝ているとき・外にいるときは、ボールがその場ではずむだけです。届いていた郵便は、遊びおわってから見に行きます
- いちばん続いた回数はこの端末に覚えて、記録を抜いたときに LaRa が教えてくれます（`lara.home.ballBest`・LaRa Club は会員ごとに `lara.club.ball:会員番号`）
- LaRa のほうから「ボールしない？」とさそってくることもあります（雨の日は多め）。「ボールで遊ぼう」と話しかけても始まります。もっと自由な言い回しでも始まるようにするには、`lara-chat` の入れ替えが要ります（`_shared/laraActs.ts` に `ball` を足しただけ。入れ替えなくても、ほかの動きは変わりません）
- しくみ: 道すじと動きは `src/features/home/shop3d/ballPlay.ts`、絵は `shopScene.ts` の `tapBall` / `stepBall`。データベースは使いません

### LaRa が家族のことを知りたがる（2026-12-23）

- **1 日 1 つ「くだもの、いちばんは、どれ？」のように聞いてくる**（LaRa をタップして話し始めたとき。「話す」ボタンからと、もう書きはじめているときは聞かない）。
  ひと押しで答えると覚えて、「元に戻す」で取り消せる。「ひみつ」でも、答えなくてもいい（`src/features/memory/quiz.ts`。20 問ちょっと。Claude は使わない。0 円）
- 覚える所は、今ある `lara_memories`（表は変えない）。1 問ごとに 1 件ふやさず、「侑磨のこと: 朝型・海派」と、人ごとの 1 件に書き足す。
  だから、相談の返事にも、毎日の新しいひとりごとにも、そのまま使われる
- 次の日から、本人には「波の音、◯◯もすきなんだよね」、もう 1 人の家族には「◯◯はね」「海派なんだって」とつぶやく。設定の「LaRa が覚えたこと」で忘れさせると、言わなくなる
- 自分の言葉で答えたとき（ボタンに無いこと）は、ふつうの会話になる（Claude が受けて、覚えることがあれば覚える）
- やりかけの「あれ、どうなった？」があるときは、そちらを先に聞く。呼び名（設定の「あなたの名前」）が空のときと、覚えたことが多いとき（90 件をこえたら）は聞かない

### だれが相談しても、家族みんなのノートから答える

- LaRa は 1 匹なので、だれが聞いても、同じお店のみんなのレシピとネタを見て答える。図鑑・ネタ帳・記録の一覧は、今まで通り自分の分だけ。直す・消すも、書いた人だけ
- しくみ（マイグレーション `20261223000000_lara_shop_book.sql`）: 読むだけの関数を 4 つ足す（`shop_recipes`・`shop_clips`・`shop_genres`・`shop_last_served`）。今ある表・行・RLS は変えない。お客さんとログインなしの人は呼べない
- **見せたくないもの**は、名前かメモに「ないしょ」「内緒」「サプライズ」「言わないで」のどれかを書いておくと、ほかの人には出ない（関数が返さない。本人には出る）。「秘密」は「秘密のソース」のような料理名に使うので、ここでは止めない
- 目次は、だれが相談しても同じ文字になるように作る（片方が話したすぐあとなら、もう片方の相談も安くなる）。だれが書いたかは、少ないほうの人のものだけに付ける（`_shared/laraBook.ts`）
- アプリ: 「LaRa に聞く」の手元の検索と、ホームの話しかけでも、ほかの人の分が見つかる（だれのものかを添える）。開くと見るだけの画面（`SharedRecipe`・`SharedClip`）。作るモードと、そのレシピの相談は使える
- お店の人を増やすと（`allowed_emails` に足すと）、その人にも、みんなのレシピとネタが LaRa から見えるようになる。アルバイトの人を入れる前に、見せる範囲を決める

本番に入れる手順（上から順に。1〜3 は店主の OK で済み）:

1. **済み（2026-12-22）** マイグレーション `20261223000000_lara_shop_book.sql` を当てる。確かめたこと: お店の 2 人とも同じ件数が読める・関係ない人は 0 件・ログインなしは 401・呼べるのは `authenticated`（と管理用の役）だけ
2. **済み（2026-12-22）** `npx supabase functions deploy lara-chat --use-api --remote=bzwwprtctvwinkesdfks --yes`（1 の関数を使うので、必ず 1 のあと）→ v7（`ACTIVE`・`verify_jwt = true`・ログインなしは 401）
3. **済み（2026-12-22）** 定期処理（AI ワーカー 一次・精読）のプロンプトを、`routines/ai-worker.md` の新しい版に入れ替える（変わるのは、相談のところと、ひとりごとで使わない言葉。入れたあと、ファイルと 1 文字ずつ照合して同じだった）
4. **済み（2026-12-22、PR #19）** アプリを公開する（1 より先に公開しても壊れない。ほかの人の分が見つからないだけ）

手元で確かめたこと: `supabase/tests/lara_access.sql`（同じお店の 2 人は全部見える・直せる・忘れさせられる／ほかのお店・お客さん・ログインなしからは何も見えない）、単体テスト（`src/features/ask/lara*.test.ts`・`src/features/memory/*.test.ts`・`src/features/home/voice.test.ts`）、画面のテスト（`LaRa grows`・`home voice`）、受け口をにせものの Supabase と Claude につないで通しで動かす。**本物の Claude とは、まだ 1 回もつないでいない**（API キーがまだ無い）

## 追加（2026-12-22）: 送ったらすぐ、LaRa の裏方が起きる — **本番で動いている**

今までは、写真を送っても、次の毎時の回まで待っていた（調べたら、待ち時間の真ん中の値は 74 分。読むのにかかるのは 2 分くらい）。定期処理は 1 時間より短くできない（Claude の決まり）ので、間隔を縮めるかわりに、仕事が来たら起こす。

- しくみ: データベースが 1 分ごとに、待っている仕事があるかだけを見る（cron `lara-wake` → `public.wake_ai_workers()`）。**あるときだけ** Edge Function `wake-worker` を呼び、`wake-worker` が Claude の定期処理を 1 回動かす（[API トリガー](https://platform.claude.com/docs/en/api/claude-code/routines-fire)）。仕事が無ければ Claude は動かないので、プランの使用量は減らない
- 起きるのは、写真・メモ・相談・「直してもらう」・「もう一度」・一次から精読へ回ったもの。一次の仕事なら一次だけ、精読の仕事なら精読だけを起こす
- **起こしすぎない**: 新しい仕事でも 3 分はあける（Claude の決まりは、定期処理 1 つにつき 1 時間 30 回まで）。起こしたのに片づかない仕事は、10 分・30 分・60 分と間をあける。同じ仕事を 2 人が同時に読むことはない（先に `processing` にできたほうだけが進める。`routines/ai-worker.md`）
- 起こせたかどうかは `ai_worker_wakes`（`ok`・`status`）に残る。アプリはこれを見て、起こせているあいだだけ「数分くらいで」、そうでなければ今まで通り「15:00 ごろ」と言う。20 分たっても読まれない仕事があるときも、時刻のほうを言う
- 動かしているのは Claude のプランの使用量（API の料金ではない）。試験中の機能なので、決まりが変わることがある。止まっても、定期の回が拾う
- 合言葉: `wake-worker` は `verify_jwt = false`。入口で `x-lara-cron`（`lara-push` と同じ `LARA_PUSH_CRON_SECRET`）を確かめる。アプリからは呼べない

本番に入れる手順（1〜4 は済み）:

1. **済み（2026-12-22）** マイグレーション `20261224000000_wake_workers.sql` を当てる（表と関数だけ。まだ何も動かない）
2. **済み（2026-12-22）** 店主が、Claude の定期処理の画面（https://claude.ai/code/routines）で `LaRa AI ワーカー` と `LaRa AI ワーカー（じっくり読む係）` に API トリガーを足し（エージェントが作った定期処理は、一覧の下の「非表示のスケジュール済みタスク ・ 表示」の中にある）、出てきた合言葉（1 回しか出ない）を Supabase の Edge Functions › Secrets に入れる: `LARA_WORKER_FIRST_TOKEN`（一次）・`LARA_WORKER_DEEP_TOKEN`（精読）。チャットや GitHub には貼らない
3. **済み（2026-12-22）** 宛先（秘密ではない）を同じ場所に入れる: `LARA_WORKER_FIRST_URL`・`LARA_WORKER_DEEP_URL`（`https://api.anthropic.com/v1/claude_code/routines/<trig_…>/fire`）。続けて `npx supabase functions deploy wake-worker --use-api --remote=bzwwprtctvwinkesdfks --yes`
4. **済み（2026-12-22）** マイグレーション `20261224000100_wake_workers_cron.sql` を当てる。確かめたこと: 1 分ごとに動いている・データベースから呼ぶと `NO_TOKEN` が記録される・合言葉なし／ちがいは 401・GET は 405・`wake_ai_workers()` は API の役からは呼べない
   - **済み（2026-12-22 23:43）**: 店主が写真を 1 枚送って確かめた。39 秒で一次が読み始め → 値札が読みにくくて精読へ → 精読もすぐ起きて、**送ってから 2 分 43 秒で** トレイに届いた（毎時の回が終わったあとの時間で、前なら翌朝 8 時まで待っていた）
5. アプリを公開する（1〜4 より先に公開しても、後でも、壊れない）
6. しばらく動いているのを見てから、定期の回を 1 日数回に減らす（一次の「毎日のひとりごと」があるので、一次は 1 日 1 回は残す）。減らすときは `src/features/ai/api.ts` の時刻の案内もいっしょに直す

- `status` の読み方: `NEVER` まだ起こしていない／`OK` 受け付けた／`NO_TOKEN` 合言葉か宛先が無い／`BAD_TOKEN` 合言葉ちがい／`REFUSED` 定期処理が止めてある など／`TOO_MANY` 起こしすぎ／`NO_ANSWER`・`HTTP_…` Claude 側の不調／`CALL_FAILED` `wake-worker` を呼べなかった
- 止めたいとき: `select cron.unschedule('lara-wake');` と `update public.ai_worker_wakes set ok = false;`（アプリの案内が時刻に戻る）
- `lara-push` は、合言葉を確かめる部分を `_shared/server.ts` に移しただけ（動きは同じ）。入れ替えはお客さんを入れる前のデプロイのときでよい

手元で確かめたこと: `supabase/tests/wake_access.sql`（仕事が無ければ起こさない・間のあけ方・だれを起こすか・アプリからは呼べない）、単体テスト（`src/features/ai/wake.test.ts`・`workerTime.test.ts`）、画面のテスト（`wake:`）、受け口をにせものの Claude につないで動かす。**本物の定期処理が起きるところは、まだ**（手順 4 で確かめる）

## 追加（2026-12-24）: お店の LaRa を、お客さんの LaRa と同じ仕様にする — 受け口と表は**本番に入れた**（アプリの公開は PR のマージ待ち）

お客さんが LaRa Club で話す LaRa と、同じ性格・同じ返事の流れ・同じ回数にする。お店の 2 人が毎日使って、困るところに先に気づくため（店主の決めたこと。中身の決まりは `docs/lara-village.md`）。

- **返事の流れ**（`supabase/functions/_shared/laraTalk.ts`）: 話しかけられたら、いつも先に Haiku 5.5 が見る
  - あぶない・気になる話 → Opus 5.6 が答える（数えない）。見張り番が見られなかったときも、ここ
  - お店の相談（レシピ・ネタ・買い出し・予定）→ Opus 5.6 がノートを見て答える（数えない）。「LaRa に相談」の画面は、見張り番が見ているあいだに、ここが考えはじめる（あぶない・気になる話だったら、上と同じ LaRa が答えなおす）
  - よくある話しかけ → ためておいた返事（数えない）
  - そのほか → Sonnet 5.6（**1 日 10 往復、お店に来た日は 30 往復まで**。お店の 2 人の合計）
  - 使いきった → ためておいた「また明日」の返事
- **性格**は `_shared/laraPersona.ts`、見張り番の決まりは `_shared/laraRoute.ts`、回数・モデルの名前・電話の窓口は `_shared/laraRules.ts`、あぶない言葉の見つけ方は `_shared/laraDanger.ts`
- **あぶない話のそなえ**: LaRa が答えられなくても（安全判定で止まる・電波が無い・キーが無い）、電話できるところは必ず出す。返事に出た番号は、押すとかけられる。あぶない話は、何もおぼえない・つぶやかない
  - **見張り番だけにたよらない。** はっきりあぶない言葉（「シ ニ タ イ」のような書き方も）は、見張り番が「なんでもない」と言っても、ためた返事や「また明日」では返さない。Sonnet が答えられなければ Opus、Opus も答えられなければ、決まった文と電話の窓口
  - **アプリの中だけの返事で済ませない。** 「〜したい」「覚えて」「おすすめ」「予定」などに見えても、気になる言葉があれば、遊び・メモ・探しものにせず、まっすぐサーバーの LaRa へ。あぶない話のつづき（「うん」「ありがとう」）も同じ。遊びのさそいのボタンも、そのあいだは出さない
  - あぶない話は、端末にも残さない（画面を閉じたら消える）
  - 広めにひろうので、なんでもない話も見張り番に回ることがある（1 回 0.05 円ほど）。見落とすよりよい。言葉を足すときは `src/features/ask/laraDanger.test.ts` に例を足す
- **ためた返事**（表 `lara_replies`）: はじめの分は 59 の話しかけに 717 個（全部、人が読む前提の下書きを読んで直したもの）。まだ使っていないものから出し、使ったものは 30 日あける。設定 › LaRa が覚えたこと › ためてある返事 で、見る・忘れさせる
- **増え方**: 定期処理の AI ワーカー（一次）が 1 日 1 回、よく聞かれるもの・残りが少ないものから 12 個足す（`routines/ai-worker.md`）。よく聞かれる話しかけは `lara_topics` に名前と回数だけ残る（だれが・いつ話したかは残さない）
- **試すためのスイッチ**（設定 › LaRa が覚えたこと のいちばん上）: 今日話した回数・「今日はお店に来た日にする」・「返事の出どころを見る」
- LaRa は、自分のことを「ララ」と言う（画面の名前や店名は「LaRa」のまま）

### 本番に入れる手順

1. **済み（2026-12-24、店主の OK で）** マイグレーション `20261226000000_lara_replies.sql`（表を 2 つと関数を 2 つ足すだけ）→ `20261226000100_lara_replies_seed.sql`（はじめの返事）。どちらも、何度流しても同じ。入れたあと: 717 個・59 の話しかけ、RLS が効いていて、お客さんとログインなしの役割には何の許可も無い
2. **済み（2026-12-24、店主の OK で。v14。ログインなし・公開の鍵だけ → 401）** `npx supabase functions deploy lara-chat --use-api --remote=bzwwprtctvwinkesdfks --yes`。**アプリの公開より先に**（新しいアプリは、レシピの話も「どんな話か見て」と送る。前の版の受け口だと、ノートの目次なしで答えてしまう）。前の版のアプリから呼ばれても動く
   - **もう一度入れ替え済み（2026-12-24、v15。`ACTIVE`・`verify_jwt = true`・ログインなし・公開の鍵だけ → 401）**: あぶない話を聞きのがさないようにした版（`_shared/laraDanger.ts`）。データベースは変えていない
3. アプリを公開する
4. **済み（2026-12-24、店主の OK で）** 定期処理（一次）のプロンプトを、`routines/ai-worker.md` の新しい版に入れ替える
5. **済み（2026-12-26、店主の OK で）** 前にいた島の動物の友だち（ナギさん・コウくん・ミサキちゃん）を、LaRa の話から外す: `20270113000000_lara_replies_animal_friends.sql`（ためた返事のうち、名前の出てくる 37 個を消す。
   残りは 704 個。どの話しかけにも 8 つ以上残る）→ `lara-chat` を置きなおす（`_shared/laraLife.ts` の材料から外した）。入れたあと: 704 個・名前の出てくる返事は 0
6. **済み（2026-12-26、店主の OK で。`lara-chat` は v16）** 公式設定（`docs/characters.md`）に合わせる: `20270114000000_lara_replies_ruru.sql`（ためた返事の中の「LuRu」を「ルル」に）→ `lara-chat` を置きなおす（性格の文を直した。5 といっしょに 1 回）

手元で確かめたこと: 受け口をにせものの Supabase と Claude につないで通しで動かす（19 とおり。あいさつ・使いきった日・来た日・あぶない話・相談の画面でのつらい話・Claude が断ったとき・落ちているとき など）、`supabase/tests/lara_access.sql`、単体テスト（`src/features/ask/laraTalk.test.ts`・`laraRoute.test.ts`・`laraStock.test.ts` ほか）、画面のテスト（`LaRa talks like the customers' LaRa`・`home talk`）、受け口の型。**本物の Claude とは、本番に入れてから確かめる**

## データの控え（バックアップ）

- **いま、データベースの自動の控えは 1 つも無い**（2026-12-24 に、読むだけで確かめた）。Supabase の無料プランには毎日の控えが付かない。Pro（月 25 ドル〜）にすると、毎日・7 日ぶん残る（[Database Backups](https://supabase.com/docs/guides/platform/backups)・[Pricing](https://supabase.com/pricing)）
- それまでは、アプリの 設定 › データ › 「データを保存する」が控えになる。月に 1 回くらい、**2 人それぞれ**で押す（ネタ帳・レシピ・記録は、自分のぶんだけが入る）。前に保存した日が、その端末に出る
- **消えたときの戻し方は [restore.md](restore.md)**（ファイルから、元どおりに戻す道具がある）
- 入る表は `src/features/settings/backup.ts` の `BACKUP_TABLES`。新しい表を足して書き忘れると、単体テスト（`backup.test.ts`）が落ちる。お客さんの情報（`club_*`）は、スマホに書き出さない
- 途中で読めない表があったら、足りないまま保存せずに止まる（まだ SQL を流していない表だけ、空で入る）
- **LaRa Club でお客さんのスタンプを預かりはじめる前に、Pro にするのがおすすめ**。お客さんのスタンプは、上の「データを保存する」には入らないので、消えたら戻せない
