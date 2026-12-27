import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { IsleArt } from './IsleArt'
import { RELICS } from './isle'
import { RELIC_SHAPES } from './shop3d/relicPieces'

describe('小島の宝ものの絵', () => {
  it('どれにも、絵と影絵と 3D の形がある', () => {
    expect([...RELIC_SHAPES].sort()).toEqual(RELICS.map((r) => r.id).sort())
    const all = RELICS.map((r) => renderToStaticMarkup(createElement(IsleArt, { id: r.id })))
    all.forEach((a, i) => expect(a.length, RELICS[i].name).toBeGreaterThan(300))
    expect(new Set(all).size).toBe(RELICS.length)
    for (const r of RELICS) expect(renderToStaticMarkup(createElement(IsleArt, { id: r.id, silhouette: true })), r.name).toContain('brightness(0)')
  })
})
