// アドレスを送ったときに出る絵（public/brand/club-share.jpg。1200×630）を作る: ロゴの元の絵の、まん中の部分 + ひとこと
// ロゴを替えたら、`node scripts/brand-cutout.mjs` → `npm run gen:icons` → これ、の順に流す
import { readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const b = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
const logo = readFileSync('public/brand/logo-source.png').toString('base64')
await p.setContent(`<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@700&display=block&text=${encodeURIComponent('子連れでもいける、本格的な cafe & sweets lab')}">
  <style>body{margin:0;background:rgb(254,244,236);width:1200px;height:630px;position:relative;overflow:hidden}
  .l{position:absolute;left:0;right:0;top:34px;margin:auto;width:393px;height:492px;overflow:hidden}
  .l img{position:absolute;width:565px;left:-86px;top:-177px}
  p{position:absolute;left:0;right:0;top:546px;margin:0;text-align:center;font:700 27px "Shippori Mincho B1",serif;letter-spacing:.02em;color:#42180a}</style>
  <div class="l"><img src="data:image/png;base64,${logo}"></div><p>子連れでもいける、本格的な cafe &amp; sweets lab</p>`)
await p.evaluate(() => document.fonts.ready)
console.log('字', await p.evaluate(() => document.fonts.check('700 27px "Shippori Mincho B1"')))
await p.screenshot({ path: 'public/brand/club-share.jpg', type: 'jpeg', quality: 88 }); await b.close()
