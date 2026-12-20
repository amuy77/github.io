import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ItemArt } from './ShopArt'
import { ITEMS } from './shells'

describe('ShopArt', () => {
  it('every catalog item has a drawing, and an unknown id renders an empty frame', () => {
    for (const i of ITEMS) {
      const html = renderToStaticMarkup(createElement(ItemArt, { id: i.id }))
      expect(html.length, i.id).toBeGreaterThan(300)
      expect(html, i.id).toContain(`data-item="${i.id}"`)
      expect(html, i.id).not.toMatch(/NaN|undefined/)
    }
    expect(renderToStaticMarkup(createElement(ItemArt, { id: 'nope' }))).toBe('<svg viewBox="0 0 120 96" aria-hidden="true" data-item="nope"></svg>')
  })
})
