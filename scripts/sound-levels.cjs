// LaRa の音の大きさを数字で確かめる: `node scripts/sound-levels.cjs`
// 本物の音のエンジン（src/features/home/sound/engine.ts）を、音を出さずに計算だけさせて、波形を測る。
// 音を足したり大きさを変えたりしたら、これで「波は後ろ、足音は少し前、ぽん・声・ウクレレがいちばん前」のままかを見る。
//   loud = いちばん大きい 0.05 秒の平均（dB。0 がいっぱい、-6 で半分。耳で感じる大きさに近い）
//   peak = 山のてっぺん（-3 より上なら割れそう）
//   low  = 300Hz より下の割合（%）。スマホのスピーカーではほぼ聞こえないので、ここが大半の音はスマホで鳴らない
// 入っている Chromium を使うときは CHROMIUM=/path/to/chromium を付ける
const { chromium } = require('@playwright/test')
const ts = require('typescript')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')

// エンジンと、エンジンが読むファイル（LaRa のうた）
const js = (name) => ts.transpileModule(readFileSync(join(__dirname, '../src/features/home/sound', `${name}.ts`), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
const code = { engine: js('engine'), songs: js('songs') }

;(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {})
  const page = await browser.newPage()
  await page.goto('about:blank')
  const rows = await page.evaluate(async (code) => {
    const SR = 48000
    /** エンジンを新しく 1 つ作り、fn で鳴らして、dur 秒ぶんの波形を計算する */
    const run = async (dur, fn) => {
      class Offline extends OfflineAudioContext {
        constructor() { super(1, SR * dur, SR) }
        get state() { return 'running' }
        resume() { return Promise.resolve() }
        suspend() { return Promise.resolve() }
      }
      window.AudioContext = Offline
      const exports = {}, songs = {}
      new Function('exports', code.songs)(songs)
      new Function('exports', 'require', code.engine)(exports, () => songs)
      const s = exports.sound
      s.activate(true); s.unlock()
      fn(s)
      return (await s.ctx.startRendering()).getChannelData(0)
    }
    const db = (x) => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : -Infinity)
    const rms = (d, a, b) => { let q = 0; for (let i = a; i < b; i++) q += d[i] * d[i]; return Math.sqrt(q / (b - a)) }
    /** 300Hz より下の割合（%）: 低い音だけ残して比べる */
    const lowShare = (d, a, b) => {
      const k = Math.exp((-2 * Math.PI * 300) / SR); let y1 = 0, y2 = 0, lo = 0, all = 0
      for (let i = a; i < b; i++) { y1 = (1 - k) * d[i] + k * y1; y2 = (1 - k) * y1 + k * y2; lo += y2 * y2; all += d[i] * d[i] }
      return all ? Math.round((100 * lo) / all) : 0
    }
    const stats = (d, from = 0, to = d.length / SR) => {
      const a = Math.floor(from * SR), b = Math.floor(to * SR), win = SR * 0.05
      let peak = 0, loud = 0
      for (let i = a; i < b; i++) peak = Math.max(peak, Math.abs(d[i]))
      for (let i = a; i + win <= b; i += win / 2) loud = Math.max(loud, rms(d, i, i + win))
      return { loud: db(loud), peak: db(peak), low: lowShare(d, a, b) }
    }
    const R = []
    const one = async (name, fn, dur = 2) => R.push({ name, ...stats(await run(dur, fn)) })
    for (const surface of ['wood', 'grass', 'sand']) await one(`足音 ${surface}`, (s) => s.play({ kind: 'step', surface }))
    await one('足音 友達', (s) => s.play({ kind: 'step', surface: 'wood', soft: true }))
    for (const kind of ['tap', 'mark', 'click']) await one(kind, (s) => s.play({ kind }))
    for (const ch of ['♪', '♡', '!', '☆']) await one(`気持ち ${ch}`, (s) => s.play({ kind: 'emote', ch }))
    await one('壁と屋根がかぶさる', (s) => s.play({ kind: 'shell', up: true }))
    await one('壁と屋根が外れる', (s) => s.play({ kind: 'shell', up: false }))
    await one('ウクレレ 下ろす', (s) => s.play({ kind: 'strum', n: 0 }))
    await one('ウクレレ 上げる', (s) => s.play({ kind: 'strum', n: 1 }))
    for (const kind of ['boing', 'sweep', 'gull', 'star']) await one(kind, (s) => s.play({ kind }))
    for (const kind of ['cast', 'plop', 'nibble', 'bite', 'reel', 'away']) await one(`釣り ${kind}`, (s) => s.play({ kind }))
    for (const kind of ['dig', 'bell']) await one(`小島 ${kind}`, (s) => s.play({ kind }))
    for (const kind of ['rustle', 'giggle']) await one(`かくれんぼ ${kind}`, (s) => s.play({ kind }))
    for (const kind of ['squeeze', 'munch']) await one(`おかし ${kind}`, (s) => s.play({ kind }))
    await one('お城 sand', (s) => s.play({ kind: 'sand' }))
    for (const n of [0, 12]) await one(`音あそび 貝 ${n}`, (s) => s.play({ kind: 'kai', n }))
    for (const h of ['tick', 'koro', 'kai', 'bell', 'boing', 'plop', 'in', 'out', 'goal']) await one(`ころころ ${h}`, (s) => s.play({ kind: 'roll', h, n: 0 }))
    for (const h of ['pour', 'line', 'pull', 'stamp', 'sip']) await one(`お絵かきラテ ${h}`, (s) => s.play({ kind: 'latte', h }))
    for (const h of ['cloth', 'line', 'stamp', 'wear', 'leap']) await one(`おようふくづくり ${h}`, (s) => s.play({ kind: 'clothes', h }))
    await one('音あそび fin', (s) => s.play({ kind: 'fin' }))
    for (const w of ['drum', 'bell', 'wave', 'clap']) {
      const t = { sec: 0.31, chords: [0, 2], with: w }
      await one(`音あそび 歌 ${w}`, (s) => s.play({ kind: 'tune', t: { ...t, notes: [0, 0, 7, 7, 9, 9, 7] } }), 3.5)
      await one(`音あそび 伴奏だけ ${w}`, (s) => s.play({ kind: 'tune', t: { ...t, notes: [null, null, null, null, null, null, null] } }), 3.5)
    }
    for (const n of [1, 10]) await one(`星 link ${n}`, (s) => s.play({ kind: 'link', n }))
    for (const n of [1, 6, 12]) await one(`おかし topping ${n}`, (s) => s.play({ kind: 'topping', n }))
    for (const kind of ['crank', 'capsule', 'open']) await one(`ガチャ ${kind}`, (s) => s.play({ kind }))
    for (const id of ['song-umi', 'song-oyatsu']) await one(`うた ${id}`, (s) => s.play({ kind: 'song', id }), 12)
    await one('声 LaRa', (s) => s.voice('おはよう、きょうもいいてんき！'))
    await one('声 友達', (s) => s.voice('おはよう、きょうもいいてんき！', 380))
    // 波は、立ち上がったあとの 24 秒の平均と、寄せたとき・引いたとき（1 秒ごとの平均の最大と最小）
    for (const [name, outside] of [['波 お店の中', 0], ['波 外', 1]]) {
      const d = await run(30, (s) => s.ambient({ outside, night: false }))
      const secs = []
      for (let t = 6; t < 30; t++) secs.push(db(rms(d, t * SR, (t + 1) * SR)))
      R.push({ name, ...stats(d, 6, 30), avg: db(rms(d, 6 * SR, 30 * SR)), swell: `${Math.min(...secs)} 〜 ${Math.max(...secs)}` })
    }
    // 雨の日（波 + 雨）: お店の中と外、小雨と本降り
    for (const [name, outside, rain] of [['雨 お店の中 小雨', 0, 0.3], ['雨 お店の中 本降り', 0, 1], ['雨 外 小雨', 1, 0.3], ['雨 外 本降り', 1, 1]]) {
      const d = await run(20, (s) => s.ambient({ outside, night: false, rain }))
      R.push({ name, ...stats(d, 6, 20), avg: db(rms(d, 6 * SR, 20 * SR)) })
    }
    // 全部が重なっても割れないか
    await one('全部いっぺんに', (s) => { s.ambient({ outside: 1, night: false }); s.play({ kind: 'strum', n: 0 }); s.play({ kind: 'step', surface: 'sand' }); s.play({ kind: 'tap' }); s.play({ kind: 'emote', ch: '☆' }); s.voice('わあ、きれい！') }, 8)
    return R
  }, code)
  console.table(Object.fromEntries(rows.map(({ name, ...r }) => [name, r])))
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
