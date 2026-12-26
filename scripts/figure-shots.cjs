// LaRa フィギュアの見た目確認: `npm run dev` を起動した状態で `node scripts/figure-shots.cjs`
// screenshots/figure-*.png に 4 面（正面・俯瞰・斜め・横）を書き出す。一部だけ撮るなら FIGURE_ONLY=rose,glass-lie（名前の頭で絞る）、FIGURE_ZOOM=1 で寄って撮る。CHROMIUM=/path/to/chrome でブラウザを指定できる
const { chromium } = require('@playwright/test')
const { mkdirSync } = require('node:fs')

const BASE = process.env.FIGURE_BASE_URL || 'http://127.0.0.1:5173/github.io/scripts/figure-preview.html'
const VARIANTS = [
  ['idle', 'still=1'],
  // 幼なじみの LuRu（キャップ・ヤシの葉のえり・ココナッツのしっぽ）
  ['luru-idle', 'kind=luru&still=1'],
  ['luru-worried', 'kind=luru&ex=worried&still=1'],
  ['luru-sleep', 'kind=luru&ex=sleep&still=1'],
  ['luru-walk', 'kind=luru&motion=walk'],
  ['luru-wave', 'kind=luru&motion=wave'],
  ['luru-hop', 'kind=luru&pose=hop'],
  ['luru-around', 'kind=luru&still=1&around=1'],
  ['worried', 'ex=worried&still=1'],
  ['sleep', 'ex=sleep&still=1'],
  ['walk', 'motion=walk'],
  ['wave', 'motion=wave'],
  // うれしくてはねるときだけ、舌がぺろっと出る
  ['hop', 'pose=hop'],
  // 黒猫パーカーの日
  ['hoodie-idle', 'outfit=hoodie&still=1'],
  ['hoodie-sleep', 'outfit=hoodie&ex=sleep&still=1'],
  ['hoodie-walk', 'outfit=hoodie&motion=walk'],
  // かぼちゃ（10 月）
  ['pumpkin-idle', 'outfit=pumpkin&still=1'],
  ['pumpkin-walk', 'outfit=pumpkin&motion=walk'],
  ['pumpkin-rest', 'outfit=pumpkin&pose=rest&prop=cup'],
  // しろくてふわふわ（くも）
  ['fuwafuwa-idle', 'outfit=fuwafuwa&still=1'],
  ['fuwafuwa-sleep', 'outfit=fuwafuwa&ex=sleep&still=1'],
  ['fuwafuwa-walk', 'outfit=fuwafuwa&motion=walk'],
  // まんまるお月さま（立つ・寝る・歩く・座る・寝ころぶ・ウクレレ・ボール）
  ['marumaru-idle', 'outfit=marumaru&still=1'],
  ['marumaru-sleep', 'outfit=marumaru&ex=sleep&still=1'],
  ['marumaru-walk', 'outfit=marumaru&motion=walk'],
  ['marumaru-rest', 'outfit=marumaru&pose=rest&prop=cup'],
  ['marumaru-lie', 'outfit=marumaru&pose=lie'],
  ['marumaru-strum', 'outfit=marumaru&pose=strum&prop=ukulele'],
  ['marumaru-around', 'outfit=marumaru&still=1&around=1'],
  // プリンセスのドレス 5 着（立つ・歩く・座る・寝ころぶ・ウクレレ）
  ...['rose', 'mermaid', 'blossom', 'apple', 'glass'].flatMap((o) => [
    [`${o}-idle`, `outfit=${o}&still=1`],
    [`${o}-walk`, `outfit=${o}&motion=walk`],
    [`${o}-rest`, `outfit=${o}&pose=rest&prop=cup`],
    [`${o}-lie`, `outfit=${o}&pose=lie`],
    [`${o}-strum`, `outfit=${o}&pose=strum&prop=ukulele`],
  ]),
  // バランスボール（座ってぽよんぽよん・おなかでゆらゆら・バランス・転がす）。at= で仕草の途中の時刻を固定
  ['ball-bounce', 'pose=ballBounce&prop=ball&at=0.3&r=3&ty=0.72'],
  ['ball-bounce-low', 'pose=ballBounce&prop=ball&at=0.72&r=3&ty=0.72'],
  ['ball-belly', 'pose=ballBelly&prop=ball&at=1&r=3&ty=0.72'],
  ['ball-balance', 'pose=ballBalance&prop=ball&at=1&r=3&ty=0.72'],
  ['ball-balance-wobble', 'pose=ballBalance&prop=ball&at=4.3&r=3&ty=0.72'],
  ['ball-roll-push', 'pose=ballRoll&prop=ball&at=0.4&r=4&ty=0.5'],
  ['ball-roll-chase', 'pose=ballRoll&prop=ball&at=1.8&r=4&ty=0.5'],
  ['ball-roll-pull', 'pose=ballRoll&prop=ball&at=4.8&r=4&ty=0.5'],
  ['ball-rose-belly', 'outfit=rose&pose=ballBelly&prop=ball&at=1&r=3&ty=0.72'],
  ['ball-glass-balance', 'outfit=glass&pose=ballBalance&prop=ball&at=4.3&r=3&ty=0.72'],
  ['ball-hoodie-bounce', 'outfit=hoodie&pose=ballBounce&prop=ball&at=0.3&r=3&ty=0.72'],
  // 暮らしの仕草
  ['pose-read', 'pose=read&prop=book'],
  ['pose-rest', 'pose=rest&prop=cup'],
  ['pose-water', 'pose=water&prop=watering'],
  ['pose-sweep', 'outfit=hoodie&pose=sweep&prop=broom'],
  ['pose-stretch', 'pose=stretch'],
  ['pose-wipe', 'pose=wipe&prop=cloth'],
  ['pose-write', 'pose=write&prop=chalk'],
  ['pose-browse', 'pose=browse'],
  ['pose-peruse', 'pose=peruse&prop=book'],
  ['pose-dance', 'pose=dance'],
  ['pose-wake', 'pose=wake'],
  ['pose-yawn', 'pose=yawn'],
  // 来店ガチャの、身につけるもの（着せ替えの日でも、うもれないか）
  ['wear-lara', 'wear=wear-ribbon,wear-pochette&still=1&r=3.4&ty=0.6'],
  ['wear-hoodie', 'outfit=hoodie&wear=wear-ribbon,wear-pochette&still=1&r=3.4&ty=0.6'],
  ['wear-glass', 'outfit=glass&wear=wear-ribbon,wear-pochette&still=1&r=3.4&ty=0.6'],
  ['wear-luru', 'kind=luru&wear=wear-kazaguruma&still=1&r=3.6&ty=0.75'],
  // 雨の日の傘（立つ・歩く・着せ替えの日でも頭に当たらないか）
  ['umbrella-idle', 'prop=umbrella&still=1&r=5.4&ty=0.9'],
  ['umbrella-walk', 'prop=umbrella&motion=walk&r=5.4&ty=0.9'],
  ['umbrella-gaze', 'pose=gaze&prop=umbrella&r=5.4&ty=0.9'],
  ['umbrella-hoodie', 'outfit=hoodie&prop=umbrella&still=1&r=5.4&ty=0.9'],
  ['umbrella-glass', 'outfit=glass&prop=umbrella&still=1&r=5.4&ty=0.9'],
]

;(async () => {
  mkdirSync('screenshots', { recursive: true })
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const page = await browser.newPage({ viewport: { width: 1420, height: 470 }, deviceScaleFactor: 1 })
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message))
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text()) })
  const only = (process.env.FIGURE_ONLY || '').split(',').filter(Boolean)
  for (const [name, qs] of VARIANTS.filter(([n]) => !only.length || only.some((o) => n.startsWith(o)))) {
    await page.goto(`${BASE}?mode=shots&${qs}${process.env.FIGURE_ZOOM ? '&r=2.3&ty=0.62' : ''}`)
    await page.waitForFunction(() => (window.__frames || 0) > 20, null, { timeout: 30_000 })
    await page.waitForTimeout(400)
    await page.screenshot({ path: `screenshots/figure-${name}.png` })
    console.log('wrote', `screenshots/figure-${name}.png`)
  }
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
