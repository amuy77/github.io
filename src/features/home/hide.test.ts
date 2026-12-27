// @vitest-environment happy-dom
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { EMPTY_HIDE, HINTS, PAID, ROUND_SHELLS, SPOTS, findAt, hideCount, pickSpot, placeById, readHide, totalHide, whichWay, writeHide, type HideBook, type HideId } from './hide'
import { HideArt } from './HideArt'
import { HIDE_PALMS, HIDE_PROPS, HIDE_SPOTS, HIDE_X } from './shop3d/hideSpots'
import { FIELD, PIER, canStand, groundKind, nearestFree } from './shop3d/outside'
import { NEW_BONUS } from './shells'
import { LURU_FOUND } from './useHide'

const D = '2027-05-12', N = '2027-05-13', K = 'test.hide'
/** 決まった、でたらめな数 */
const dice = (seed: number) => { let v = seed; return () => { v = (v * 16807) % 2147483647; return (v - 1) / 2147483646 } }
const some = (n: number): HideBook => ({ day: D, n, got: { taru: { n, first: D } } })
beforeEach(() => localStorage.clear())

describe('かくれんぼの場所', () => {
  it('名前・手がかり・ひとこと・絵・3D の場所がそろっている。ひとことは 22 文字まで', () => {
    expect(SPOTS).toHaveLength(12)
    for (const key of ['id', 'name', 'line'] as const) expect(new Set(SPOTS.map((s) => s[key])).size, key).toBe(SPOTS.length)
    for (const s of SPOTS) { expect([...s.line].length, s.line).toBeLessThanOrEqual(22); expect(s.clue.length).toBeGreaterThan(0) }
    for (const l of LURU_FOUND) expect([...l].length, l).toBeLessThanOrEqual(22)
    const ids = SPOTS.map((s) => s.id).sort()
    expect(Object.keys(HIDE_SPOTS).sort()).toEqual(ids)
    const art = (found: boolean) => SPOTS.map((s) => renderToStaticMarkup(createElement(HideArt, { id: s.id, found })))
    expect(new Set(art(true)).size).toBe(SPOTS.length); expect(new Set(art(false)).size).toBe(SPOTS.length)
    art(true).forEach((a, i) => expect(a.length, SPOTS[i].name).toBeGreaterThan(art(false)[i].length))
  })
  it('カメラのとどくところ。とび出したところは、島の上。となりと近すぎない', () => {
    const at = Object.entries(HIDE_SPOTS)
    for (const [id, s] of at) {
      expect(s.at[0], id).toBeGreaterThan(HIDE_X[0] - 1); expect(s.at[0], id).toBeLessThan(HIDE_X[1] + 1)
      expect(groundKind(s.out[0], s.out[1]), id).not.toBe('water')
      const free = nearestFree(...s.out); expect(canStand(...free), id).toBe(true); expect(Math.hypot(free[0] - s.out[0], free[1] - s.out[1]), id).toBeLessThan(1.6)
      // 前（海の側）へ、とび出す
      expect(s.out[1], id).toBeGreaterThan(s.in[2] + 0.6)
    }
    for (const [a, s] of at) for (const [b, o] of at) if (a !== b) expect(Math.hypot(s.at[0] - o.at[0], s.at[2] - o.at[2]), `${a} ${b}`).toBeGreaterThan(1.8)
    for (const p of HIDE_PALMS) {
      expect(canStand(...nearestFree(...p.stand)), p.name).toBe(true); expect(groundKind(...p.stand), p.name).not.toBe('water')
      for (const [id, s] of at) expect(Math.hypot(s.at[0] - p.stand[0], s.at[2] - p.stand[1]), `${id} ${p.name}`).toBeGreaterThan(1.3)
    }
    // この遊びの間だけ出る物は、島の上。桟橋の入口をふさがない
    for (const [id, [x, z]] of Object.entries(HIDE_PROPS)) { expect(x, id).toBeGreaterThan(FIELD.x0); expect(x, id).toBeLessThan(FIELD.x1); expect(z, id).toBeLessThan(FIELD.z1); expect(x < PIER.x0 - 0.8 || x > PIER.x1 + 0.8, id).toBe(true) }
  })
})

describe('かくれるところのえらび方', () => {
  it('はじめの 2 回は、お店のすぐ前。そのあとは、どこにでも。つづけて同じところには、かくれない', () => {
    const r = dice(7), seen = new Set<HideId>()
    for (let i = 0; i < 200; i++) expect(['kanban', 'taru', 'gacha', 'shigemi']).toContain(pickSpot(EMPTY_HIDE, [], r))
    let last: HideId[] = []
    for (let i = 0; i < 400; i++) { const id = pickSpot(some(5), last, r); expect(last).not.toContain(id); seen.add(id); last = [id, ...last].slice(0, 2) }
    expect(seen.size).toBe(SPOTS.length)
  })
  it('まだ見つけていないところを、えらびやすい', () => {
    const r = dice(11), got = Object.fromEntries(SPOTS.slice(0, 11).map((s) => [s.id, { n: 1, first: D }]))
    let hit = 0
    for (let i = 0; i < 2000; i++) if (pickSpot({ day: D, n: 11, got }, [], r) === SPOTS[11].id) hit++
    expect(hit / 2000).toBeGreaterThan(0.17); expect(hit / 2000).toBeLessThan(0.27)
    // 12 か所ぜんぶ、30 回も遊べば、たいてい会える
    let sum = 0
    for (let k = 0; k < 60; k++) { let b: HideBook = EMPTY_HIDE, last: HideId[] = [], n = 0; while (hideCount(b).got < 12) { const id = pickSpot(b, last, r); b = findAt(b, D, id).book; last = [id, ...last].slice(0, 2); n++ } sum += n }
    expect(sum / 60).toBeLessThan(30)
  })
})

describe('見つけた', () => {
  it('貝がらは 1 日 3 回まで。はじめての場所は、いつでも多い。遊ぶのは何回でも', () => {
    let b = EMPTY_HIDE
    const go = (id: HideId, day = D) => { const f = findAt(b, day, id); b = f.book; return [f.isNew, f.shells] }
    expect(go('taru')).toEqual([true, ROUND_SHELLS + NEW_BONUS]); expect(go('taru')).toEqual([false, ROUND_SHELLS]); expect(go('fune')).toEqual([true, ROUND_SHELLS + NEW_BONUS])
    expect(PAID).toBe(3); expect(go('taru')).toEqual([false, 0]); expect(go('oka')).toEqual([true, NEW_BONUS])
    expect(b.got.taru).toEqual({ n: 3, first: D }); expect(totalHide(b)).toBe(5); expect(hideCount(b)).toEqual({ got: 3, all: 12 })
    // つぎの日は、また 3 回
    expect(go('taru', N)).toEqual([false, ROUND_SHELLS]); expect(b.got.taru).toEqual({ n: 4, first: D }); expect(b).toMatchObject({ day: N, n: 1 })
  })
  it('覚えて、読める。こわれていても、止まらない。知らない場所は、消さない', () => {
    let told = 0
    window.addEventListener('lara-hide', () => { told++ })
    const b = findAt(EMPTY_HIDE, D, 'kasa').book
    writeHide(K, b); expect(readHide(K)).toEqual(b); expect(told).toBe(1)
    for (const v of ['', '{', '[]', 'null', '3']) { localStorage.setItem(K, v); expect(readHide(K)).toEqual(EMPTY_HIDE) }
    localStorage.setItem(K, JSON.stringify({ day: 'きのう', n: 9, got: { taru: { n: -1 }, kasa: { n: 2.5 }, mirai: { n: 4, first: D }, x: 3 } }))
    expect(readHide(K)).toEqual({ day: null, n: 0, got: { kasa: { n: 2, first: '' }, mirai: { n: 4, first: D } } })
    expect(hideCount(readHide(K)).got).toBe(1); expect(placeById('mirai')).toBeUndefined()
  })
  it('手がかりは、だんだんはっきりする。どっちにいるかも、言える', () => {
    expect(HINTS.map(([h]) => h)).toEqual([1, 2, 3]); expect(HINTS.map(([, s]) => s)).toEqual([...HINTS.map(([, s]) => s)].sort((a, b) => a - b))
    expect([0.5, -2, 5, -5, 20, -20].map(whichWay)).toEqual(['near', 'near', 'right', 'left', 'farRight', 'farLeft'])
  })
})
