import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { fileURLToPath, URL } from 'node:url'
import { readFileSync, rmSync } from 'node:fs'

// GitHub Pages のプロジェクトサイト: https://amuy77.github.io/github.io/
// 同じリポジトリから 2 つのアプリを作る。VITE_APP_ROLE=club のときは、お客さん用の「LaRa Club」（/github.io/club/）。
// 部品は共通、入口（src/club/main.tsx）・名前・アイコン・サービスワーカーは別。先にお店側（dist）、あとから Club（dist/club）を作る
const CLUB = process.env.VITE_APP_ROLE === 'club'
const BASE = CLUB ? '/github.io/club/' : '/github.io/'

/** 公開しているところ。独自のアドレスに引っこすときは、ここと BASE を替える */
const SITE = 'https://amuy77.github.io'
const CLUB_ABOUT = '子連れでもいける、本格的な cafe &amp; sweets lab。メニュー・ねだん・アレルギーが見られます。'
/** お客さんがアドレスを LINE などで送ったときに出る、絵と説明（絵は 1200×630。アドレスは https:// から書かないと出ない） */
const CLUB_SHARE = [
  ['og:type', 'website'], ['og:site_name', 'LaRa Cafe &amp; Sweets Lab'], ['og:locale', 'ja_JP'],
  ['og:title', 'LaRa Cafe &amp; Sweets Lab'], ['og:description', CLUB_ABOUT], ['og:url', SITE + BASE],
  ['og:image', `${SITE}${BASE}brand/club-share.jpg`], ['og:image:width', '1200'], ['og:image:height', '630'], ['og:image:alt', 'LaRa Cafe &amp; Sweets Lab のロゴ'],
].map(([k, v]) => `<meta property="${k}" content="${v}" />`).concat('<meta name="twitter:card" content="summary_large_image" />').join('\n    ')

/** public にあるが、Club では使わないもの */
const CLUB_UNUSED = [
  'tabs', 'push-sw.js',
  'brand/luru-comic.jpg', 'brand/logo-lara.png',
  'icons/pwa-192.png', 'icons/pwa-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon-180.png', 'icons/favicon.svg',
]

/** どちらのアプリも使わない、もとの絵（置いておくだけ）。配ると、入れるときに 3.8MB よけいに読む */
const SOURCE_ART = ['brand/logo-source.png', 'brand/character-source.png', 'brand/luru-lara.png', 'brand/luru-source.jpg']
const dropSourceArt = (): Plugin => ({
  name: 'lara-drop-source-art',
  writeBundle(options) { if (options.dir) for (const f of SOURCE_ART) rmSync(`${options.dir}/${f}`, { force: true }) },
})

/**
 * 開いた瞬間の画面（index.html の .boot）を、ほかの読み込みを待たずに出す:
 * ロゴは HTML に入れてしまい、アプリの CSS は .boot のあとに置く（head にあると、届くまで何も描かれない。あとに置いても、アプリの JS は CSS を待ってから動く）
 */
const firstPaint = (): Plugin => ({
  name: 'lara-first-paint',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (html) => {
      const css: string[] = []
      const rest = html.replace(/\s*<link rel="stylesheet"[^>]*href="[^"]*\/assets\/[^"]*\.css"[^>]*>/g, (l) => { css.push(l.trim()); return '' })
      const logo = readFileSync('public/brand/wordmark.png').toString('base64')
      return rest.replace(/src="[^"]*brand\/wordmark\.png"/, `src="data:image/png;base64,${logo}"`).replace('</body>', `  ${css.join('\n    ')}\n  </body>`)
    },
  },
})

/** Club のとき: index.html の入口・名前・アイコンを差し替え、使わないものを出力から外す */
const clubHtml = (): Plugin => ({
  name: 'lara-club-html',
  transformIndexHtml: {
    order: 'pre',
    handler: (html) => html
      .replace('/src/main.tsx', '/src/club/main.tsx')
      .replace(/<title>[^<]*<\/title>/, '<title>LaRa Club</title>')
      .replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*/, '$1LaRa Club')
      .replace(/(<meta name="description" content=")[^"]*/, `$1LaRa Cafe &amp; Sweets Lab。${CLUB_ABOUT}`)
      // お店のアプリは、検索に出さない（お店の名前で探したお客さんが、ログインの画面に来てしまう）。お客さんのほうは出す
      .replace('<meta name="robots" content="noindex" />', CLUB_SHARE)
      .replace('/icons/apple-touch-icon-180.png', '/icons/club-apple-touch-icon-180.png')
      .replace('/icons/favicon.svg', '/icons/club-favicon.svg'),
  },
  // Club が使わないもの（別アプリ・お店側のお知らせ・お店側のアイコン・LuRu の 4 コマ）は配らない。LuRu の立ち絵は、友だちを選ぶ画面で使う。お客さんの通信量を減らす
  writeBundle(options) {
    if (!options.dir) return
    for (const f of CLUB_UNUSED) rmSync(`${options.dir}/${f}`, { recursive: true, force: true })
  },
})

/**
 * 後読みの正規表現（iOS 16.4 から）は、1 つでもあると、古い iPhone でアプリごと止まって、まっ白になる。つくるときに古い書き方へ直すこともできない。
 * 自分たちの文は src/lib/oldPhones.test.ts が見ているので、ここでは使っている部品の中まで見て、入っていたら作るのを止める
 */
const oldPhones = (): Plugin => ({
  name: 'lara-old-phones',
  apply: 'build',
  generateBundle(_, bundle) {
    for (const f of Object.values(bundle)) if (f.type === 'chunk' && /\(\?<[!=]/.test(f.code)) this.error(`${f.fileName}: 後読みの正規表現が入っています（iOS 16.4 より前で、アプリが開かなくなる）`)
  },
})

export default defineConfig({
  base: BASE,
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwindcss(),
    dropSourceArt(),
    firstPaint(),
    ...(CLUB ? [clubHtml()] : []),
    VitePWA({
      registerType: 'prompt',
      // それぞれのアプリが使うアイコンだけを、オフライン用にしまう
      includeAssets: [...(CLUB ? ['icons/club-*', 'brand/luru.png'] : ['icons/pwa-*.png', 'icons/maskable-*.png', 'icons/apple-touch-icon-*.png', 'icons/favicon.svg', 'brand/logo-lara.png']), 'brand/lara*.png', 'brand/wordmark.png', 'brand/logo-full.png'],
      manifest: {
        id: BASE,
        name: CLUB ? 'LaRa Club' : 'LaRa 店主ノート',
        short_name: CLUB ? 'LaRa Club' : 'LaRa',
        lang: 'ja',
        description: CLUB ? 'LaRa Cafe & Sweets Lab の会員証。来店でスタンプがたまります' : 'LaRa Cafe & Sweets Lab の、ネタ帳・レシピ図鑑・メニュー記録',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#F5F0E8',
        theme_color: '#F5F0E8',
        icons: CLUB
          ? [
              { src: 'icons/club-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icons/club-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icons/club-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ]
          : [
              { src: 'icons/pwa-192.png', sizes: '192x192', type: 'image/png' },
              { src: 'icons/pwa-512.png', sizes: '512x512', type: 'image/png' },
              { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
            ],
      },
      workbox: {
        // LaRa からのお知らせ（プッシュ通知）を受け取る部分（public/push-sw.js）を、サービスワーカーに足す（お店側だけ）
        importScripts: CLUB ? [] : ['push-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // public/tabs/ は別アプリ「タブ置き場」、club/ はお客さん用アプリ（自分のサービスワーカーを持つ）。お店側の SW でキャッシュも横取りもしない
        globIgnores: ['tabs/**', 'club/**', ...(CLUB ? [] : ['icons/club-*'])],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: CLUB ? [] : [/\/tabs\//, /\/club\//],
        // 「古い置き場所の片づけ」は使わない: 名前に /github.io/ が入っている置き場所を消すので、お店のアプリを更新するたびに、LaRa Club（/github.io/club/）の中身まで消えて、
        // 同じスマホの会員証が圏外で開けなくなる。自分の置き場所の古いファイルは、これが無くても入れかわる
        cleanupOutdatedCaches: false,
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
            handler: 'CacheFirst',
            // フォントは別ドメイン（opaque）なので statuses に 0 が要る。無いと何もキャッシュされない
            options: { cacheName: 'lara-fonts', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/storage/v1/object/public/'),
            handler: 'CacheFirst',
            // <img> の写真は別ドメインで opaque になることがある
            options: { cacheName: 'lara-photos', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
          {
            // お店の地図（国土地理院の淡色地図）。一度見たところはオフラインでも出る。たまりすぎないよう件数で上限
            urlPattern: ({ url }) => url.hostname === 'cyberjapandata.gsi.go.jp',
            handler: 'CacheFirst',
            options: { cacheName: 'lara-map-tiles', cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
        ],
      },
    }),
    oldPhones(),
  ],
  build: {
    // お下がりの iPad（iPadOS 15.4 から）でも開けるように、新しすぎる書き方は、つくるときに古い書き方へ直す（src/lib/oldPhones.test.ts）
    target: ['es2022', 'safari15.4'],
    outDir: CLUB ? 'dist/club' : 'dist',
  },
})
