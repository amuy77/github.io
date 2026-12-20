import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FISH } from './fishing'
import { FishArt } from './FishArt'

describe('つり図鑑の絵', () => {
  it('釣れるものには、どれも絵がある（影絵も同じ絵から作る）', () => {
    for (const f of FISH) {
      const svg = renderToStaticMarkup(createElement(FishArt, { id: f.id }))
      expect(svg.length, `${f.id}（${f.name}）の絵が無い`).toBeGreaterThan(300)
      const shadow = renderToStaticMarkup(createElement(FishArt, { id: f.id, silhouette: true }))
      expect(shadow, f.id).toContain('brightness(0)')
    }
  })
  it('同じページにいくつ並べても、色の名前（グラデーション）がぶつからない', () => {
    const ids = (id: string) => [...renderToStaticMarkup(createElement(FishArt, { id })).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])
    const all = FISH.flatMap((f) => ids(f.id))
    expect(new Set(all).size).toBe(all.length)
  })
  it('知らない id は、からの絵（落ちない）', () => {
    expect(renderToStaticMarkup(createElement(FishArt, { id: 'nothing' }))).toContain('<svg')
  })
})
