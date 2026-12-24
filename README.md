# LaRa 店主ノート

**LaRa Cafe & Sweets Lab**（宮崎市・2027 年 4 月オープン予定。子連れでもいける、本格的なカフェ & スイーツのお店）の管理アプリ。iPhone と Mac の両方で使える PWA（ホーム画面に追加できる Web アプリ）。

- 🏠 **3D のお店ホーム** — 小さなジオラマのお店。小物をタップして各機能へ。レシピや記録が増えるとお店が育つ。記録した日には、庭の花壇がひとつ育つ。記録を続けると、テラスに家具が届く。お店のとなりには、お客さんみんなの来店で育つ「LaRa の木」が立っている（育つたびに、ベンチやブランコがみんなに届く）。浜辺には 1 日 1 つ、たからものが落ちている。桟橋では釣りができて、釣った生きものは図鑑に並ぶ（時間・宮崎の本物の天気・季節で、釣れるものが変わる）。遊ぶと貝がらがたまって、日替わりのカタログから島の飾り（灯台・たき火・ボート など）や釣りのうきが選べる。お店の中の家具・かべ飾り・かべ紙・ゆか・ラグも買えて、「模様替え」で好きな場所に置ける（LaRa が、置いた家具を使う）。お店の前の草地には、毎日 1 ぴき島の住人（ウミガメ・おサル・子馬）が遊びに来て、今日のお願いをかなえると、なかよしになってお礼をくれる。夜は、本物の月の満ち欠け・流星群・夏の花火を LaRa と桟橋で見られて（宮崎の本物の天気で、晴れた夜だけ）、流れ星にねがいごともできる。お正月・七夕・お月見・ハロウィン・クリスマスはお店に飾りが出て、あらしのあとの浜辺には流木やガラスの浮き玉が流れつく（アルバムの「行事」にスタンプ）。指でなぞると、お店と島をぐるっと 360° 見まわせる（つまむと寄る・引く）
- 📌 **ネタ帳** — 気になったお店のメニュー写真、SNS の投稿、ワイン・ビール・コーヒーのメモ
- 📖 **レシピ図鑑** — ジャンル別のレシピカード。写真は AI（Claude Code の定期実行）がカード化して受信トレイに届ける
- 🗓️ **メニュー記録** — 日別のメニュー、週・月の構成比、AI 相棒の週次コメント

公開 URL: https://amuy77.github.io/github.io/

お客さん用の会員証アプリ **LaRa Club**（同じリポジトリから別アプリとして作る。LINE でログイン・来店スタンプ・LaRa のいる 3D のお店）: https://amuy77.github.io/github.io/club/ — 本番の準備が済むまでは「もうすぐ」とだけ出る（`docs/customer-app-plan.md`）

## 開発

```bash
npm ci
npm run dev        # http://localhost:5173/github.io/
npm run typecheck
npm run lint
npm test           # 単体テスト（日付・連続記録・服・セリフ・花壇・テラスの家具・レシピの読み取り・集計）。数秒
npm run gen:icons  # public/brand/lara.png から PWA アイコンを生成
npm run dev:club   # お客さん用アプリ LaRa Club（http://localhost:5173/github.io/club/）
npm run build && npm run build:club   # お店側（dist）→ Club（dist/club）。この順で（先に Club を作ると、お店側のビルドが消す）
npm run db:check   # データベースの「だれが何にさわれるか」を、手元の Postgres で確かめる（本番にはさわらない）
```

画面のスモークテスト（Playwright。Supabase は route でスタブするので、**スタブ用の URL でビルドする**こと）:

```bash
export VITE_SUPABASE_URL=https://lara-smoke.supabase.co VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_smoke VITE_LINE_CHANNEL_ID=1234567890
export VITE_CLUB_ADDRESS='宮崎県宮崎市ためし町 1-2-3' VITE_CLUB_OWNER='ためし 花子' VITE_CLUB_CONTACT=hello@lara-smoke.example VITE_CLUB_TERMS_SINCE=2027-04-01
export VITE_VAPID_PUBLIC_KEY=BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8
npm run build && npm run build:club   # お店側と LaRa Club の両方（どの値も作りもの）
npm run preview    # http://127.0.0.1:4173/github.io/ を別ターミナルで
npm run smoke      # phone / desktop の 2 プロジェクトで全部走る（1 台だと 1 時間ほど）。-g '<テスト名>' で絞れる
```

スモークテストのブラウザは GPU を使わず CPU で 3D を描く（SwiftShader）。そのままの細かさだと 1 コマに 0.3 秒以上かかるので、CPU 描画のときだけ 3D の画素の数を約 22 万に抑えている（`src/features/home/shop3d/renderBudget.ts`。GPU のある実機は画面のままの細かさ）。人に見せる画像を撮るときは、撮る前に `window.__lara.debugSharp()` を呼ぶと画面のままの細かさになる。

CI（`.github/workflows/deploy.yml`）は push のたびに typecheck・lint・単体テスト・ビルド、スモークテスト、データベースの権限の確認（`db:check`）を並行して走らせ、全部通ったときだけ `main` を公開する。スモークテストは 8 台に分けて同時に走らせる（`scripts/smoke-shard.ts` が、長いテストが 1 台に集まらないように 1 本ずつ順に配る）ので、テストは 1 本ずつ独立させておく（前のテストの続きをしない）。

## 構成

- `src/` — Vite + React 19 + TypeScript + Tailwind v4。`features/` に機能ごと、`components/ui/` に共通部品
- `src/features/home/shop3d/` — three.js のお店ジオラマ（`shopScene.ts` が絵と動き、`shopLayout.ts` が通り道・行動・時間割のデータ、`laraFigure.ts` が LaRa / LuRu の体、`outside.ts` がお店の外、`friendPlay.ts` が遊びに来た友達のすること、`lookAround.ts` が指で見まわすときの決まり（回せる範囲・どの壁を下げるか・お店が LaRa を隠す向きか）、`renderBudget.ts` が描く細かさと 1 コマの時間の決めごと）
- `src/features/home/fishing.ts` — 桟橋の釣り（釣れるもの・出やすさ・うきの動き・えさ・図鑑の決まり。単体テストつき）。`FishArt.tsx` が図鑑の絵、`useFishing.ts` が進め方、`FishingUI.tsx` が下のパネルと図鑑、3D の桟橋・竿・うきは `shop3d/shopScene.ts` の `stepFishing`。お店側のホームと LaRa Club で同じもの
- `src/features/home/shells.ts` — 貝がら（ゲームの中だけのお金）と日替わりのカタログの決まり（たまり方・今日の 4 つ・買う・しまう・えさのおかわり。単体テストつき）。`ShopArt.tsx` が品の絵、`useShells.ts` が進め方、`ShellsUI.tsx` が貝がらのボタンとカタログ、3D の飾りとうきは `shop3d/shopScene.ts`（`buildDecor`・`setDecor`・`showDecor`・`setFloat`）
- `src/features/home/room.ts` — 模様替えの決まり（置き場所・置く・しまう・かべ紙やゆかを替える。単体テストつき）。品は `shells.ts`（`dailyRoomCatalog`）、`useRoom.ts` が進め方、`RoomUI.tsx` が置き場所のボタンとえらぶシート、3D の家具と柄は `shop3d/roomPieces.ts`、置くのは `shop3d/shopScene.ts` の `setRoom`。お店側のホームと LaRa Club で同じもの
- `src/features/home/guests.ts` — 島のお客さん（3 びきの住人・だれが来るか・今日のお願い・なかよしのハート・お礼の品。単体テストつき）。`useGuest.ts` が進め方、`GuestUI.tsx` が話しかけるボタンとシート、3D の住人は `shop3d/guestFigures.ts`、立つ場所は `shop3d/outside.ts` の `GUEST_SPOTS`。お店側のホームと LaRa Club で同じもの
- `src/features/home/events.ts` — 季節と行事（月の満ち欠け・流星群・花火・天の川・行事の日・おくりもの・スタンプ・あらしのあとの浜辺。単体テストつき）。`useSeasons.ts` が進め方、`SeasonUI.tsx` が「夜空を見る」ボタン・夜空のパネル・スタンプ帳、夜空の絵は `shop3d/skyFx.ts`、行事の飾りと流れつくものは `shop3d/eventPieces.ts`。お店側のホームと LaRa Club で同じもの
- `src/club/` — お客さん用アプリ LaRa Club（入口 `main.tsx`・ようこそ・会員証・設定・「LaRa のお店」= お店側と共通の 3D の世界 `WorldPage.tsx`・会員でなくても見られる「LaRa のメニュー」`MenuPage.tsx`（会員は「食べたよ」を押して集められる = メニュー図鑑。`menuBook.ts`・`EatenList.tsx`）・家族で 1 枚のカード `FamilyPage.tsx`（合言葉でつながる。`family.ts`。LaRa のお店も家族で 1 つ: `PlaySyncProvider.tsx`）・お約束 `TermsPage.tsx`（文は `terms.ts`。お店のことが `.env` に入るまで出ない）・お店の人が設定から開く見本の会員証 `preview.ts`）。`src/features/publicMenu/` — お客さんのメニュー（お店側で品を出す・並べる。お客さんに見える 1 品の部品 `MenuItemCard.tsx` は Club と共通）。`src/features/club/` — お店側の「会員証を読む」。`supabase/functions/club-auth` — LINE ログインの受け口。`supabase/tests/` — データベースの権限のテスト
- `supabase/migrations/` — DB スキーマ（RLS 込み）。`supabase/functions/link-preview` — URL プレビュー取得、`wake-worker` — 待っている仕事があるときに裏方（定期処理）を起こす
- `src/features/shopBook/` — 同じお店の、ほかの人のレシピとネタ（見るだけ）。LaRa への相談・手元の検索・話しかけで使う（しくみは `docs/supabase-setup.md`）
- `src/features/planner/` — 兄弟アプリ Planner（予定・ToDo、https://planner-mu-lovat.vercel.app）との連携。ログイン中のアクセストークンで Planner の `GET /api/v1/agenda?date=` を読み、ホームのひとこと・案内カードと「今日の予定は？」の返事に使う（同じ Supabase・同じアカウントなので本人の分だけ読める。Planner 側は CORS で `https://amuy77.github.io` だけ許可）。届かないときは何も出さない
- `src/characters/` — キャラの名簿（LaRa と、幼なじみの LuRu）。友達は `role: 'friend'` で、設定の「LaRa の友達」に並び、昼間（10〜20 時）にホームの 3D のお店へ遊びに来る（LaRa を「わっ！」と驚かせて、「外で遊ぼう」とさそって、浜辺やテラスでいっしょに過ごして帰る。LaRa が外にいる日は、ヤシの木のかげから来る。外遊びの決まりは `shop3d/friendPlay.ts`、セリフは `luru/lines.ts`、宮崎弁）。3D の体は `laraFigure.ts` の `FigureKind`（体・仕草は共通で、頭・顔・しっぽだけ変える）。LuRu の透過画像は `node scripts/luru-cutout.mjs` で `public/brand/luru-source.jpg` から作る。新しい友達の足し方は `src/characters/index.ts` の先頭
- `routines/` — Claude Code Routine（AI 裏方）のプロンプト
- `.github/workflows/deploy.yml` — GitHub Pages への自動デプロイ

## 初回セットアップ（1 回だけ）

1. Supabase プロジェクトを作り、`.env` に `VITE_SUPABASE_URL` と `VITE_SUPABASE_PUBLISHABLE_KEY` を入れる
2. `supabase/migrations/20260927000000_init.sql` を適用（`allowed_emails` に登録したメールだけがサインアップできる）
3. GitHub → Settings → Pages → Source を **GitHub Actions** にする
4. `main` に push するとデプロイされる。iPhone の Safari で開いて「ホーム画面に追加」
