import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ScopeArt } from './ScopeArt'
import { THINGS } from './scope'
import { SCOPE_SHAPES } from './shop3d/scopePieces'

describe('見はらし台で見えるものの絵', () => {
  it('どれにも、絵と影絵と 3D の形がある', () => {
    expect([...SCOPE_SHAPES].sort()).toEqual(THINGS.map((t) => t.id).sort())
    const all = THINGS.map((t) => renderToStaticMarkup(createElement(ScopeArt, { id: t.id })))
    all.forEach((a, i) => expect(a.length, THINGS[i].name).toBeGreaterThan(300))
    expect(new Set(all).size).toBe(THINGS.length)
    for (const t of THINGS) expect(renderToStaticMarkup(createElement(ScopeArt, { id: t.id, silhouette: true })), t.name).toContain('brightness(0)')
  })
})
