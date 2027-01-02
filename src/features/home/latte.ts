/**
 * お絵かきラテ。お店側のホームと LaRa Club の「LaRa のお店」で同じ遊び。
 * - カウンターのコーヒーマシンから始まる。のみもの（DRINKS）をえらんで、カップの泡に、指で自由に絵をかく
 * - **しっぱいが無い**。時間の決まり・点数・お手本も無い。くるくる（6 つに回る）・のばす で、らくがきでも、きれいなもようになる
 * - できあがると、LaRa が「これ、な〜に？」と聞く。えらんだ答え（WHATS）が、そのラテの名前になって、LaRa が返事をする
 * - かき方しだいで「ひみつのラテ」（SECRETS）も見つかる
 * - **かいた絵は、カウンターにのこる**: マシンの前の小さなカップは、いちばんあたらしい絵のまま
 * - 貝がらは 1 日 PAID 回まで。はじめての「ひみつのラテ」は、いつでも少し多い
 * 絵は、線の通り道だけを、短い文字（LatteCode）で覚える。記録ぜんぶで 60KB の決まりがあるので、1 まい MAX_CODE・ぜんぶで ROOM 文字まで（play/playBook.ts の lattes）。
 * だれかに見せる・送る仕組みは無い（自分のスマホに、絵として残すことはできる）。
 * 絵の具は lattePaint.ts、指の動きは lattePad.ts、3D は shop3d/lattePieces.ts と shopScene.ts（setLatteOn）、進め方は useLatte.ts、画面は LatteUI.tsx
 */
import { NEW_BONUS } from './shells'

export type DrinkId = 'milk' | 'cocoa' | 'ichigo' | 'matcha' | 'coffee'
export interface Drink {
  id: DrinkId
  /** 覚えておくときの 1 文字（変えない） */
  c: string
  name: string
  /** えらぶボタンの、短い名前 */
  short: string
  /** 泡の色・ふちの色 */
  foam: string
  rim: string
}
export const DRINKS: readonly Drink[] = [
  { id: 'milk', c: 'a', name: 'ミルク', short: 'ミルク', foam: '#fff4e0', rim: '#ecd2a6' },
  { id: 'cocoa', c: 'b', name: 'ココア', short: 'ココア', foam: '#c4926a', rim: '#7c4a2c' },
  { id: 'ichigo', c: 'c', name: 'いちごミルク', short: 'いちご', foam: '#fbcfd4', rim: '#e88c9f' },
  { id: 'matcha', c: 'd', name: 'まっちゃミルク', short: 'まっちゃ', foam: '#cfdda2', rim: '#8dab5a' },
  { id: 'coffee', c: 'e', name: 'カフェラテ', short: 'コーヒー', foam: '#e2bd90', rim: '#9c6436' },
]
export type SauceId = 'choco' | 'ichigo' | 'lemon' | 'melon' | 'soda' | 'milk'
export interface Sauce { id: SauceId; name: string; color: string; dark: string }
/** 並びは変えない（番号で覚えている） */
export const SAUCES: readonly Sauce[] = [
  { id: 'choco', name: 'チョコ', color: '#5c3422', dark: '#3a1e12' },
  { id: 'ichigo', name: 'いちご', color: '#ea4f6e', dark: '#b42c4b' },
  { id: 'lemon', name: 'レモン', color: '#f9c431', dark: '#cf931a' },
  { id: 'melon', name: 'メロン', color: '#5fb955', dark: '#3a8a37' },
  { id: 'soda', name: 'ソーダ', color: '#3f9fe0', dark: '#2272ad' },
  { id: 'milk', name: 'ミルク', color: '#fffdf8', dark: '#d9bf98' },
]
export type StampId = 'heart' | 'star' | 'moon' | 'flower' | 'paw' | 'clover'
export interface Stamp { id: StampId; name: string; color: string; dark: string }
/** こな（かたの上から、ふるったみたいな絵）。並びは変えない（番号で覚えている） */
export const STAMPS: readonly Stamp[] = [
  { id: 'heart', name: 'ハート', color: '#ea4f6e', dark: '#b42c4b' },
  { id: 'star', name: 'ほし', color: '#f9c431', dark: '#cf931a' },
  { id: 'moon', name: 'つき', color: '#ffe07a', dark: '#c9982e' },
  { id: 'flower', name: 'お花', color: '#a988e4', dark: '#7657b5' },
  { id: 'paw', name: 'ねこ', color: '#5c3422', dark: '#3a1e12' },
  { id: 'clover', name: 'はっぱ', color: '#5fb955', dark: '#3a8a37' },
]
/** かきかた: ふつう / かがみ（左右に同じ）/ くるくる（6 つに回る） */
export const MODES = [{ name: 'ふつう', n: 1 }, { name: 'かがみ', n: 2 }, { name: 'くるくる', n: 6 }] as const
export type Mode = 0 | 1 | 2

export const drinkById = (id: DrinkId): Drink => DRINKS.find((d) => d.id === id)!

// ---------- 絵の覚え方 ----------
/** 覚えるのに使う文字（JSON の中で、1 文字のまま書けるもの。並びは変えない） */
const ABC = Array.from({ length: 94 }, (_, i) => String.fromCharCode(33 + i)).filter((c) => c !== '"' && c !== '\\').join('').slice(0, 91)
/** 点は 91 × 91 のマス目（カップの左上が 0,0。まん中は、ちょうど 45）。1 つの点が、2 文字で済む。p は x, y, x, y… */
export const GRID = ABC.length
/** ソースの線（1 点だけなら、てん）・のばす（つまようじで引っぱる）・こな */
export type Op = { k: 'line'; c: number; m: Mode; p: readonly number[] } | { k: 'pull'; m: Mode; p: readonly number[] } | { k: 'stamp'; s: number; m: Mode; p: readonly number[] }
export interface Latte { drink: DrinkId; ops: readonly Op[] }
/** カップのまん中を 0、ふちを 1 とした場所 ⇄ マス目 */
export const toGrid = (v: number) => Math.max(0, Math.min(GRID - 1, Math.round(((v + 1) / 2) * (GRID - 1))))
export const fromGrid = (q: number) => (q / (GRID - 1)) * 2 - 1

const SHIFT = SAUCES.length   // 6。のばすは 18〜20、こなは 21〜38
/** 覚えておく形: のみもの 1 文字 + ひとつずつ（なにを 1 文字 + 点の数 2 文字 + 点 2 文字ずつ。こなは点が 1 つなので、数は書かない） */
export type LatteCode = string
export function encodeOps(ops: readonly Op[]): string {
  let out = ''
  for (const o of ops) {
    const pts = o.p.map((q) => ABC[q]).join('')
    if (o.k === 'stamp') out += ABC[21 + o.s + SHIFT * o.m] + pts
    else out += ABC[o.k === 'line' ? o.c + SHIFT * o.m : 18 + o.m] + ABC[Math.floor(o.p.length / 2 / GRID)] + ABC[(o.p.length / 2) % GRID] + pts
  }
  return out
}
export const encode = (l: Latte): LatteCode => drinkById(l.drink).c + encodeOps(l.ops)
/** ひとつの、文字の長さ */
export const costOf = (o: Op) => (o.k === 'stamp' ? 3 : 3 + o.p.length)
export function decode(s: LatteCode): Latte | null {
  const drink = DRINKS.find((d) => d.c === s[0]), ops = decodeOps(s.slice(1))
  return drink && ops ? { drink: drink.id, ops } : null
}
/** かいたものだけを、もとにもどす（こわれていたら null。おようふくづくりの絵も、同じ覚え方） */
export function decodeOps(s: string): Op[] | null {
  const v = [...s].map((c) => ABC.indexOf(c)), ops: Op[] = []
  if (v.includes(-1)) return null
  for (let i = 0; i < v.length;) {
    const h = v[i++]
    if (h >= 21) {
      const n = h - 21, m = Math.floor(n / SHIFT)
      if (m > 2 || i + 2 > v.length) return null
      ops.push({ k: 'stamp', s: n % SHIFT, m: m as Mode, p: v.slice(i, i += 2) })
      continue
    }
    const n = v[i] * GRID + v[i + 1], from = i + 2
    if (!(n > 0) || from + n * 2 > v.length) return null
    i = from + n * 2
    const p = v.slice(from, i)
    ops.push(h >= 18 ? { k: 'pull', m: (h - 18) as Mode, p } : { k: 'line', c: h % SHIFT, m: Math.floor(h / SHIFT) as Mode, p })
  }
  return ops
}
/** 線の長さ（カップの、まん中からふちまでが 1） */
export function lengthOf(p: readonly number[]): number {
  let d = 0
  for (let i = 2; i < p.length; i += 2) d += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])
  return (d * 2) / (GRID - 1)
}

// ---------- ひみつのラテ ----------
export type SecretId = 'suppin' | 'mienai' | 'niji' | 'hoshizora' | 'hanabatake' | 'heart' | 'sanpo' | 'yotsuba' | 'mizutama' | 'hitofude' | 'mangekyo' | 'marble'
export interface Secret {
  id: SecretId
  name: string
  /** 図かんの手がかり */
  hint: string
  /** 図かんの絵（ひとつの例） */
  sample: Latte
  line: string
  is: (l: Latte) => boolean
}
const xy = (...v: number[]) => v.map(toGrid)
const line = (c: SauceId, m: Mode, ...v: number[]): Op => ({ k: 'line', c: SAUCES.findIndex((s) => s.id === c), m, p: xy(...v) })
const pull = (m: Mode, ...v: number[]): Op => ({ k: 'pull', m, p: xy(...v) })
const stamp = (s: StampId, x: number, y: number, m: Mode = 0): Op => ({ k: 'stamp', s: STAMPS.findIndex((t) => t.id === s), m, p: xy(x, y) })
/** 円の線（n 点。はじめと終わりが重なる） */
const ring = (c: SauceId, r: number, n = 18, x = 0, y = 0): Op => line(c, 0, ...Array.from({ length: n + 1 }, (_, i) => [x + Math.sin((i / n) * Math.PI * 2) * r, y - Math.cos((i / n) * Math.PI * 2) * r]).flat())
/** 見える数（かがみは 2 つ、くるくるは 6 つに見える） */
const seen = (l: Latte, s: StampId) => { const i = STAMPS.findIndex((t) => t.id === s); return l.ops.reduce((n, o) => n + (o.k === 'stamp' && o.s === i ? MODES[o.m].n : 0), 0) }
const lines = (l: Latte) => l.ops.filter((o) => o.k === 'line')
const colors = (l: Latte) => new Set(l.ops.flatMap((o) => (o.k === 'line' ? [o.c] : []))).size
const pulls = (l: Latte) => l.ops.filter((o) => o.k === 'pull').length
const only = (l: Latte, k: Op['k']) => l.ops.length > 0 && l.ops.every((o) => o.k === k)
/** 上から順に見て、はじめに合ったもの（まだ見つけていないものが、先） */
export const SECRETS: readonly Secret[] = [
  { id: 'suppin', name: 'すっぴんラテ', hint: 'なにもかかずに、できあがり', sample: { drink: 'milk', ops: [] }, line: 'なんにもない。…きれい〜', is: (l) => l.ops.length === 0 },
  { id: 'mienai', name: '見えない絵のラテ', hint: 'ミルクに、ミルクのソースだけ', sample: { drink: 'milk', ops: [ring('milk', 0.6), line('milk', 0, -0.25, -0.15), line('milk', 0, 0.25, -0.15), line('milk', 0, -0.3, 0.2, 0, 0.34, 0.3, 0.2)] }, line: 'あるよ。ララには、見える〜', is: (l) => l.drink === 'milk' && only(l, 'line') && l.ops.every((o) => o.k === 'line' && SAUCES[o.c].id === 'milk') },
  { id: 'niji', name: 'にじいろラテ', hint: 'ソースを、6 色ぜんぶ', sample: { drink: 'coffee', ops: (['ichigo', 'lemon', 'melon', 'soda', 'milk', 'choco'] as const).map((c, i) => { const r = 0.82 - i * 0.12; return line(c, 0, ...Array.from({ length: 9 }, (_, j) => [-Math.cos((j / 8) * Math.PI) * r, 0.36 - Math.sin((j / 8) * Math.PI) * r]).flat()) }) }, line: 'にじって、のめるんだねぇ', is: (l) => colors(l) === SAUCES.length },
  { id: 'hoshizora', name: '星空のラテ', hint: 'ココアに、つきと、ほしが 5 つ', sample: { drink: 'cocoa', ops: [stamp('moon', 0.02, 0.02), ...[[-0.55, -0.42], [0.1, -0.68], [0.6, -0.28], [0.5, 0.45], [-0.45, 0.5]].map(([x, y]) => stamp('star', x, y))] }, line: 'のんだら、夜になっちゃう？', is: (l) => l.drink === 'cocoa' && seen(l, 'moon') >= 1 && seen(l, 'star') >= 5 },
  { id: 'hanabatake', name: 'お花ばたけのラテ', hint: 'まっちゃに、お花が 5 つ', sample: { drink: 'matcha', ops: [stamp('flower', 0, 0), stamp('flower', 0, -0.6, 2)] }, line: 'ここで、おひるねしたい〜', is: (l) => l.drink === 'matcha' && seen(l, 'flower') >= 5 },
  { id: 'heart', name: 'ハートいっぱいラテ', hint: 'ハートが、8 つ', sample: { drink: 'ichigo', ops: [stamp('heart', -0.2, 0.02), stamp('heart', 0.24, 0.02), stamp('heart', 0, -0.64, 2)] }, line: 'こんなに、もらっちゃった', is: (l) => seen(l, 'heart') >= 8 },
  { id: 'sanpo', name: 'ねこのさんぽラテ', hint: 'こなの、ねこだけで、4 つ', sample: { drink: 'milk', ops: [[-0.55, 0.5], [-0.12, 0.28], [-0.02, -0.2], [0.42, -0.42]].map(([x, y]) => stamp('paw', x, y)) }, line: 'だれ〜？ここ、歩いたの', is: (l) => only(l, 'stamp') && seen(l, 'paw') >= 4 && l.ops.every((o) => o.k === 'stamp' && STAMPS[o.s].id === 'paw') },
  { id: 'yotsuba', name: 'しあわせのラテ', hint: 'こなの、はっぱを、1 まいだけ', sample: { drink: 'milk', ops: [stamp('clover', 0, 0)] }, line: 'あった！…もらっていい？', is: (l) => l.ops.length === 1 && seen(l, 'clover') === 1 },
  { id: 'mizutama', name: '水玉のラテ', hint: 'ソースの点だけで、10 こ', sample: { drink: 'cocoa', ops: [line('milk', 0, 0, 0), line('milk', 2, 0, -0.42), line('milk', 2, 0.36, -0.66)] }, line: 'ぽつ、ぽつ…。かさ、いる？', is: (l) => only(l, 'line') && l.ops.every((o) => o.p.length === 2) && l.ops.reduce((n, o) => n + MODES[o.m].n, 0) >= 10 },
  { id: 'hitofude', name: 'ひとふでラテ', hint: '1 本の線だけで、なが〜く', sample: { drink: 'coffee', ops: [line('milk', 0, ...Array.from({ length: 37 }, (_, i) => { const a = (i / 36) * Math.PI * 6, r = 0.08 + (i / 36) * 0.72; return [Math.sin(a) * r, -Math.cos(a) * r] }).flat())] }, line: 'ゆび、くたびれてない？', is: (l) => l.ops.length === 1 && l.ops[0].k === 'line' && l.ops[0].m === 0 && lengthOf(l.ops[0].p) >= 6 },
  { id: 'mangekyo', name: 'まんげきょうラテ', hint: 'くるくるの線で、3 色いじょう', sample: { drink: 'milk', ops: [line('soda', 2, 0, 0, 0.3, -0.42, 0, -0.82, -0.3, -0.42, 0, 0), line('ichigo', 2, 0.32, -0.62), line('lemon', 2, 0, -0.45)] }, line: 'くるくる…ねむくなってきた', is: (l) => new Set(l.ops.flatMap((o) => (o.k === 'line' && o.m === 2 ? [o.c] : []))).size >= 3 },
  { id: 'marble', name: 'マーブルラテ', hint: 'のばすを、8 回', sample: { drink: 'ichigo', ops: [ring('choco', 0.78), ring('milk', 0.54), ring('choco', 0.3), ...[0, 1, 2, 3].flatMap((i) => { const a = (i / 4) * Math.PI, x = Math.sin(a), y = -Math.cos(a); return [pull(0, 0, 0, x * 0.45, y * 0.45, x * 0.95, y * 0.95), pull(0, 0, 0, -x * 0.45, -y * 0.45, -x * 0.95, -y * 0.95)] })] }, line: 'まぜまぜ…なに色だっけ？', is: (l) => lines(l).length > 0 && pulls(l) >= 8 },
]
/** got: もう見つけたもの。合うものが 2 つあるときは、まだのほうを先に */
export function secretOf(l: Latte, got: Readonly<Record<string, unknown>> = {}): Secret | null {
  const hit = SECRETS.filter((s) => s.is(l))
  return hit.find((s) => !got[s.id]) ?? hit[0] ?? null
}
export const secretById = (id: string): Secret | undefined => SECRETS.find((s) => s.id === id)

// ---------- 「これ、な〜に？」 ----------
export type WhatId = 'lara' | 'luru' | 'me' | 'kazoku' | 'tomo' | 'doubutsu' | 'norimono' | 'hana' | 'oyatsu' | 'obake' | 'moyou' | 'naisho'
export interface What { id: WhatId; c: string; name: string; line: string }
export const WHATS: readonly What[] = [
  { id: 'lara', c: 'a', name: 'ララ', line: 'ララ、こんなにかわいかった？' },
  { id: 'luru', c: 'b', name: 'ルル', line: 'ルルに見せたら、てれるよ〜' },
  { id: 'me', c: 'c', name: 'じぶん', line: 'あ、にてる。ここのところ' },
  { id: 'kazoku', c: 'd', name: 'かぞく', line: 'みんないる〜。ララは、どこ？' },
  { id: 'tomo', c: 'e', name: 'ともだち', line: 'なかよしだねぇ。いいなぁ' },
  { id: 'doubutsu', c: 'f', name: 'どうぶつ', line: 'なんて鳴くの？…もぅ〜？' },
  { id: 'norimono', c: 'g', name: 'のりもの', line: 'のせて〜。まどのほうがいい' },
  { id: 'hana', c: 'h', name: 'お花', line: 'くんくん…ミルクのにおい〜' },
  { id: 'oyatsu', c: 'i', name: 'おやつ', line: 'のみながら、食べられる〜' },
  { id: 'obake', c: 'j', name: 'おばけ', line: 'こ、こわくない…おいしい' },
  { id: 'moyou', c: 'k', name: 'もよう', line: 'じ〜っ…目が、まわってきた' },
  { id: 'naisho', c: 'l', name: 'ないしょ', line: 'え〜。のんだら、わかる？' },
]
export const whatOf = (c: string): What | undefined => WHATS.find((w) => w.c === c)

// ---------- おまかせ ----------
/** のみものの上で、よく見えるソース */
const CLEAR: Record<DrinkId, readonly SauceId[]> = {
  milk: ['choco', 'ichigo', 'soda', 'melon'], cocoa: ['milk', 'lemon', 'soda'], ichigo: ['choco', 'milk', 'ichigo', 'soda'], matcha: ['choco', 'milk', 'ichigo'], coffee: ['choco', 'milk', 'ichigo', 'soda'],
}
/** おまかせのもよう（本物のラテアートの、かき方）。輪の花・花びら・にじ・葉っぱ・お日さま・かざぐるま */
const PATTERNS: readonly ((a: SauceId, b: SauceId) => Op[])[] = [
  // 輪をかいて、まん中から外へ引っぱると、花になる
  (a, b) => [ring(a, 0.78), ring(b, 0.55), ring(a, 0.32), pull(2, 0, 0, 0, -0.5, 0, -0.96), pull(2, 0.48, -0.83, 0.25, -0.43, 0.02, -0.04)],
  (a, b) => [line(a, 2, 0, -0.1, 0.24, -0.45, 0, -0.84, -0.24, -0.45, 0, -0.1), line(b, 2, 0.41, -0.71), line(b, 2, 0, -0.48), line(b, 0, 0, 0)],
  () => (['ichigo', 'lemon', 'melon', 'soda'] as const).map((c, i): Op => { const r = 0.74 - i * 0.13; return line(c, 0, ...Array.from({ length: 9 }, (_, j) => [-Math.cos((j / 8) * Math.PI) * r, 0.24 - Math.sin((j / 8) * Math.PI) * r]).flat()) }).concat([line('milk', 1, 0.72, 0.36), line('milk', 1, 0.6, 0.29), line('milk', 1, 0.48, 0.36), line('milk', 1, 0.5, 0.39, 0.7, 0.39)]),
  // よこに行ったり来たりして、まん中を下から上へ引っぱると、葉っぱになる
  (a) => [line(a, 0, ...Array.from({ length: 13 }, (_, i) => { const y = -0.62 + i * 0.1, w = 0.16 + Math.sin(((i + 1) / 14) * Math.PI) * 0.46; return [i % 2 ? w : -w, y] }).flat()), pull(0, 0, 0.92, 0, 0.4, 0, -0.2, 0, -0.88)],
  // にっこりの、お日さま
  () => [line('ichigo', 2, 0, -0.62, 0, -0.84), line('lemon', 2, 0.32, -0.55, 0.42, -0.73), ring('lemon', 0.42, 16), ring('lemon', 0.31, 12), ring('lemon', 0.2, 8), ring('lemon', 0.1, 6), line('choco', 1, 0.17, -0.1), line('choco', 0, -0.17, 0.12, 0, 0.2, 0.17, 0.12)],
  (a, b) => [line(a, 2, 0, -0.2, 0.1, -0.5, 0.42, -0.62), line(b, 2, 0, -0.66), stamp('star', 0, 0)],
]
/** おまかせ。いまの絵のつぎのもようを、のみものに合う色で */
export function randomOps(drink: DrinkId, r: () => number = Math.random): Op[] {
  const all = CLEAR[drink], i = Math.min(all.length - 1, Math.floor(r() * all.length)), a = all[i], b = all[(i + 1 + Math.min(all.length - 2, Math.floor(r() * (all.length - 1)))) % all.length]
  return PATTERNS[Math.min(PATTERNS.length - 1, Math.floor(r() * PATTERNS.length))](a, b)
}
export const PATTERN_COUNT = PATTERNS.length
/** 自分でかいた絵に、おまかせのかざり: ふちに、ぐるっと 6 つ（絵は、そのまま） */
export function trimmings(l: Latte, r: () => number = Math.random): Op[] {
  const all = CLEAR[l.drink], c = all[Math.min(all.length - 1, Math.floor(r() * all.length))], i = Math.floor(r() * 4)
  if (i < 2) return [stamp((['star', 'heart', 'flower'] as const)[Math.min(2, Math.floor(r() * 3))], 0, -0.74, 2)]
  return i === 2 ? [line(c, 2, 0, -0.82), line(c, 2, 0.41, -0.71)] : [line(c, 2, -0.16, -0.8, 0, -0.68, 0.16, -0.8)]
}

// ---------- 帳面 ----------
/** かいたラテ 1 まい。id は、かいた順（あとのほうが大きい）。w: 「これ、な〜に？」の答え（まだなら無い） */
export interface LatteRow { id: string; day: string; s: LatteCode; w?: string }
type Seen = Record<string, { n: number; first: string }>
export interface LatteBook {
  /** さいごに遊んだ日と、その日に作った数（貝がらがもらえるのは PAID 回まで） */
  day: string | null
  n: number
  /** かいた絵（古い順） */
  list: readonly LatteRow[]
  /** ひみつのラテ → 作った回数と、はじめての日 */
  got: Seen
}
export const EMPTY_LATTES: LatteBook = { day: null, n: 0, list: [], got: {} }
/** しまっておける数と、ぜんぶの絵の文字の合計・1 まいの長さ */
export const KEEP = 24, ROOM = 7000, MAX_CODE = 900
/** 1 日に貝がらがもらえる回数・1 回の貝がら */
export const PAID = 3, LATTE_SHELLS = 3
const newId = (now: number, r: () => number) => now.toString(36).padStart(9, '0') + Math.floor(r() * 1296).toString(36).padStart(2, '0')
/** はじめに、カウンターにおいてあるラテ */
export const FIRST_LATTE: Latte = { drink: 'coffee', ops: [ring('milk', 0.74), stamp('heart', 0, 0.02)] }

export interface Served { book: LatteBook; row: LatteRow; secret: Secret | null; isNew: boolean; shells: number }
/** できあがり！（ここで記録する。答えは、あとから name で） */
export function serve(b: LatteBook, day: string, l: Latte, now = Date.now(), r: () => number = Math.random): Served {
  const secret = secretOf(l, b.got), isNew = !!secret && !b.got[secret.id], n = b.day === day ? b.n : 0
  // スマホの時計がずれていても、いまある中でいちばんあたらしくなるように
  const last = parseInt(b.list[b.list.length - 1]?.id.slice(0, 9) ?? '0', 36) || 0
  const row: LatteRow = { id: newId(Math.max(now, last + 1), r), day, s: encode(l) }
  return {
    book: { day, n: n + 1, list: tidyRows([...b.list, row]), got: secret ? { ...b.got, [secret.id]: { n: (b.got[secret.id]?.n ?? 0) + 1, first: b.got[secret.id]?.first || day } } : b.got },
    row, secret, isNew, shells: (n < PAID ? LATTE_SHELLS : 0) + (isNew ? NEW_BONUS : 0),
  }
}
/** 「これ、な〜に？」の答えを、書いておく */
export const nameRow = (b: LatteBook, id: string, w: What): LatteBook => ({ ...b, list: b.list.map((x) => (x.id === id ? { ...x, w: w.c } : x)) })
/** 絵の名前 */
export function latteName(row: Pick<LatteRow, 's' | 'w'>): string {
  const w = whatOf(row.w ?? ''), l = decode(row.s)
  return w ? `${w.name}のラテ` : l && !l.ops.length ? SECRETS[0].name : l ? drinkById(l.drink).name : 'お絵かきラテ'
}
/** LaRa のひとこと: はじめてのひみつ・なにもかいていないとき → ひみつの言葉。ほかは、答えへの返事 */
export function remarkOf(secret: Secret | null, isNew: boolean, what: What | null): { key: string; line: string } {
  if (secret && (isNew || !what)) return { key: `latte.${secret.id}`, line: secret.line }
  const w = what ?? WHATS[WHATS.length - 1]
  return { key: `latte.what.${w.id}`, line: w.line }
}
/** 夜、LaRa が寝ているとき（起こさない） */
export const ASLEEP = { key: 'latte.asleep', line: 'むにゃ…。おかわり〜' }
/** カウンターの小さなカップの絵（いちばんあたらしいもの） */
export const latteOf = (b: LatteBook): Latte => decode(b.list[b.list.length - 1]?.s ?? '') ?? FIRST_LATTE
export const lattesCount = (b: LatteBook) => ({ got: SECRETS.filter((s) => b.got[s.id]).length, all: SECRETS.length })

// ---------- 端末に覚える ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/, CODE = /^[a-z][!#-[\]-~]*$/, ID = /^[0-9a-z]{6,20}$/, WHAT = /^[a-z]$/
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : 0)
const str = (v: unknown, re: RegExp) => (typeof v === 'string' && re.test(v) ? v : null)
/** 絵の列を整える: こわれたものを外して、かいた順に。あたらしいほうから、KEEP まい・ROOM 文字に入るだけ（どのスマホで合わせても、同じ結果に） */
export function tidyRows(rows: unknown): LatteRow[] {
  const seen = new Map<string, LatteRow>()
  for (const x of Array.isArray(rows) ? rows : []) {
    const o = obj(x), id = str(o.id, ID), day = str(o.day, DAY), s = str(o.s, CODE), w = str(o.w, WHAT)
    if (id === null || day === null || s === null || s.length > MAX_CODE) continue
    const was = seen.get(id)
    if (was && (was.w ?? '') >= (w ?? '')) continue   // 同じ絵なら、答えがあるほう
    seen.set(id, w ? { id, day, s, w } : { id, day, s })
  }
  const all = [...seen.values()].sort((a, b) => (a.id < b.id ? 1 : -1)).slice(0, KEEP)
  let sum = 0
  const fit = all.findIndex((x) => (sum += x.s.length) > ROOM)
  return (fit < 0 ? all : all.slice(0, fit)).reverse()
}
export function readLattes(key: string): LatteBook {
  try {
    const v = obj(JSON.parse(localStorage.getItem(key) ?? '{}')), day = str(v.day, DAY)
    const got = Object.fromEntries(Object.entries(obj(v.got)).flatMap(([k, g]): [string, { n: number; first: string }][] => { const { n, first } = obj(g); return num(n) ? [[k, { n: num(n), first: str(first, DAY) ?? '' }]] : [] }))
    return { day, n: day ? num(v.n) : 0, list: tidyRows(v.list), got }
  } catch { return EMPTY_LATTES }
}
export function writeLattes(key: string, b: LatteBook) {
  try { localStorage.setItem(key, JSON.stringify(b)) } catch { /* 覚えられなくても、遊べる */ }
  window.dispatchEvent(new Event('lara-lattes'))
}
