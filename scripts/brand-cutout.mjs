// 店主が用意した 2 枚の元の絵（どちらも 1024×1535。ちがうのは口だけ）から、アプリで使う絵を作る。
//   ロゴの絵（public/brand/logo-source.png。舌をぺろっと出している）
//     → logo-lara.png（LaRa だけ。アイコンとログイン画面）, wordmark.png, logo-full.png（ポスター・QR カード）
//   キャラクターの絵（public/brand/character-source.png。舌なしのにっこり）
//     → lara.png（ふつう）, lara-blink.png（まばたき）, lara-sleep.png（寝顔）, lara-worried.png（心配顔）
//   アイコンは、このあと `npm run gen:icons`。アドレスを送ったときの絵は `node scripts/gen-share.mjs`
// 使う人の画面の地の色はいろいろなので、ふちに紙の色が残らないように抜く: 線の色・紙の色・飾りのオレンジの混ざり具合を解いて、線の濃さだけを透明度にする。
// うしろの太陽・豆・弧・花は消す。右の、うずまきの太陽は LaRa のしっぽなので残す。
import sharp from 'sharp'

const OUT = 'public/brand'
const W = 1024, H = 1535, N = W * H
const INK = [66, 24, 4], ORANGE = [253, 161, 58]
/** LaRa のいる範囲（文字より上・弧の内側）、しっぽの範囲 */
const BODY = { x0: 240, y0: 360, x1: 760, y1: 1003 }, TAIL = { x0: 583, y0: 785, x1: 802, y1: 985 }
const inside = (r, x, y) => x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1

/** 元の絵 1 枚から、LaRa としっぽだけを抜く。紙の色と肌の色は、絵ごとに少しちがう */
async function cutout(file, PAPER, SKIN) {
  const src = await sharp(`${OUT}/${file}`).removeAlpha().raw().toBuffer()
  if (src.length !== N * 3) throw new Error(`${file} の大きさが ${W}×${H} ではない`)
  const lum = (p) => (src[p * 3] * 0.3 + src[p * 3 + 1] * 0.59 + src[p * 3 + 2] * 0.11) / 255

  // 1) 外の紙: 絵のはしから、線（こい色）に当たるまで広げる
  const open = new Uint8Array(N)
  const flood = (hit, seeds) => {
    const out = new Uint8Array(N), st = [...seeds]
    while (st.length) {
      const p = st.pop()
      if (out[p] || !hit(p)) continue
      out[p] = 1
      const x = p % W
      if (x > 0) st.push(p - 1)
      if (x < W - 1) st.push(p + 1)
      if (p >= W) st.push(p - W)
      if (p < N - W) st.push(p + W)
    }
    return out
  }
  const rim = []
  for (let x = 0; x < W; x++) rim.push(x, (H - 1) * W + x)
  for (let y = 0; y < H; y++) rim.push(y * W, y * W + W - 1)
  open.set(flood((p) => lum(p) > 0.6, rim))
  const reach = (m, r) => {
    const o = new Uint8Array(N)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (m[y * W + x]) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const xx = x + dx, yy = y + dy
      if (dx * dx + dy * dy <= r * r + 1 && xx >= 0 && yy >= 0 && xx < W && yy < H) o[yy * W + xx] = 1
    }
    return o
  }
  const closed = new Uint8Array(N); for (let p = 0; p < N; p++) closed[p] = open[p] ? 0 : 1
  const near = reach(closed, 2)           // 線から 2 画素より外は、まちがいなく紙
  const core = new Uint8Array(N); for (let p = 0; p < N; p++) core[p] = open[p] && !near[p] ? 1 : 0
  const edge = reach(core, 5)             // 線のふち: 混ざり具合を解くところ

  // 2) 混ざり具合: P = 線 + b(紙 − 線) + c(オレンジ − 線)
  const minus = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const U = minus(PAPER, INK), V = minus(ORANGE, INK), uu = dot(U, U), vv = dot(V, V), uv = dot(U, V)
  const inkShare = (p) => {
    const q = minus([src[p * 3], src[p * 3 + 1], src[p * 3 + 2]], INK), pu = dot(q, U), pv = dot(q, V)
    let b = (pu * vv - pv * uv) / (uu * vv - uv * uv), c = (pv * uu - pu * uv) / (uu * vv - uv * uv)
    if (c < 0) { c = 0; b = pu / uu } else if (b < 0) { b = 0; c = pv / vv }
    return Math.max(0, Math.min(1, 1 - b - c))
  }
  const O = minus(ORANGE, PAPER), oo = dot(O, O)
  const dark = new Uint8Array(N); for (let p = 0; p < N; p++) dark[p] = lum(p) < 0.35 ? 1 : 0
  const byInk = reach(dark, 5)            // 線のとなりの、混ざった色を、しっぽと見まちがえない
  const rgba = Buffer.alloc(N * 4)
  for (let p = 0; p < N; p++) {
    const x = p % W, y = (p / W) | 0, i = p * 4
    let c = [src[p * 3], src[p * 3 + 1], src[p * 3 + 2]], a = 0
    if (inside(BODY, x, y) && !core[p]) {
      if (edge[p]) { a = inkShare(p); if (a < 0.06) a = 0; c = INK } else { a = 1; if (Math.min(...c) > 229) c = SKIN }   // 線ぎわの白いにじみは、肌の色に
    }
    // 右上のすみは、うしろの弧のはし
    if (!a && open[p] && !byInk[p] && inside(TAIL, x, y) && !(x > 772 && y < 832)) {
      // しっぽ: 紙の上のオレンジの濃さ
      const t = Math.max(0, Math.min(1, dot(minus(c, PAPER), O) / oo))
      if (t > 0.08) { a = t; c = ORANGE }
    }
    rgba[i] = c[0]; rgba[i + 1] = c[1]; rgba[i + 2] = c[2]; rgba[i + 3] = Math.round(a * 255)
  }
  // はなれた小さな点（弧のはしなど）は消す
  {
    const lab = new Uint8Array(N)
    for (let s = 0; s < N; s++) {
      if (lab[s] || rgba[s * 4 + 3] < 8) continue
      const part = [], st = [s]; lab[s] = 1
      while (st.length) {
        const p = st.pop(), x = p % W; part.push(p)
        for (const q of [x > 0 ? p - 1 : p, x < W - 1 ? p + 1 : p, p - W, p + W]) if (q >= 0 && q < N && !lab[q] && rgba[q * 4 + 3] >= 8) { lab[q] = 1; st.push(q) }
      }
      if (part.length < 120) for (const p of part) rgba[p * 4 + 3] = 0
    }
  }

  let x0 = W, y0 = H, x1 = 0, y1 = 0
  for (let p = 0; p < N; p++) if (rgba[p * 4 + 3] > 8) { const x = p % W, y = (p / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  console.log(file, { x0, y0, x1, y1 }, 'からだが抜けていない:', rgba[(850 * W + 480) * 4 + 3] === 255)
  const PAD = 10, box = { left: x0 - PAD, top: y0 - PAD, width: x1 - x0 + 1 + PAD * 2, height: y1 - y0 + 1 + PAD * 2 }
  return { src, inkShare, box, base: await sharp(rgba, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer() }
}
const small = (img, box, name) => sharp(img).extract(box).resize({ height: 512 }).png({ palette: true, quality: 95, compressionLevel: 9 }).toFile(`${OUT}/${name}`)

const CHARACTER_SKIN = [254, 239, 224.5]
const chara = await cutout('character-source.png', [254, 242, 234], CHARACTER_SKIN)
const logo = await cutout('logo-source.png', [254, 244, 236], [254, 240.7, 226])
await small(logo.base, logo.box, 'logo-lara.png')

// 3) 表情: 目や口を肌の色でかくして、同じ太さの線を描きたす（元の絵の座標の SVG）
const skin = `rgb(${CHARACTER_SKIN.join(' ')})`, ink = `rgb(${INK.join(' ')})`
const line = (d, w = 6.6) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const EYES = [[418, 677], [531, 690]]
const cover = (s) => s.replaceAll('SKIN', skin)
const shut = EYES.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="20" fill="${skin}"/>` + line(`M${x - 17} ${y - 3} Q${x} ${y + 15} ${x + 17} ${y - 2}`)).join('')
/** 口をかくす。ほっぺと、あごの線にはかからない */
const noMouth = cover('<path d="M413 708 L436 716 L484 730 L500 718 L541 720 L544 744 L530 780 L500 782 L484 757 L440 757 L413 738 Z" fill="SKIN"/>')
const FACES = {
  'lara.png': '',
  'lara-blink.png': shut,
  // ねているときも、にっこり
  'lara-sleep.png': shut,
  // こまったとき: まゆ毛と、への字の口
  'lara-worried.png': noMouth + line('M398 652 Q414 640 434 639', 6) + line('M520 648 Q540 650 553 664', 6) + line('M448 746 Q470 727 497 750'),
}
for (const [name, extra] of Object.entries(FACES)) {
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${extra}</svg>`)
  const full = extra ? await sharp(chara.base).composite([{ input: svg }]).png().toBuffer() : chara.base
  await small(full, chara.box, name)
}

// 4) ワードマーク「LaRa」: 文字のところの、こい画素だけ（L のてっぺんの高さには、LaRa の足がある）
{
  const out = Buffer.alloc(N * 4)
  let a0 = W, a1 = 0, b0 = H, b1 = 0
  for (let y = 992; y < 1138; y++) for (let x = 290; x < 740; x++) {
    if (y < 1004 && (x < 350 || x > 412)) continue
    const p = y * W + x, a = logo.inkShare(p)
    if (a < 0.05) continue
    if (a > 0.4) { a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y) }
    out[p * 4] = INK[0]; out[p * 4 + 1] = INK[1]; out[p * 4 + 2] = INK[2]; out[p * 4 + 3] = Math.round(a * 255)
  }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } }).extract({ left: a0 - 10, top: b0 - 10, width: a1 - a0 + 21, height: b1 - b0 + 21 }).png({ palette: true, colours: 16, compressionLevel: 9 }).toFile(`${OUT}/wordmark.png`)   // HTML に入れるので、軽く
  console.log('ワードマーク', { a0, a1, b0, b1 })
}

// 5) ロゴ全体（お店の壁のポスター・QR カード用）
await sharp(`${OUT}/logo-source.png`).resize({ width: 640, height: 960, fit: 'fill' }).png({ palette: true, quality: 92, compressionLevel: 9 }).toFile(`${OUT}/logo-full.png`)
