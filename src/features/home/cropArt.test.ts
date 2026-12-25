import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CROPS } from './farm'
import { CropArt } from './CropArt'
import { CROP_SHAPES } from './shop3d/farmPieces'

describe('はたけのやさいの絵', () => {
  it('どの野菜にも、ふつうの絵・おもしろい形の絵・3D の形がある', () => {
    const ids = CROPS.map((c) => c.id)
    expect(CROP_SHAPES).toEqual(ids)
    for (const c of CROPS) {
      const [a, b] = [false, true].map((odd) => renderToStaticMarkup(createElement(CropArt, { id: c.id, odd })))
      expect(a.length, c.name).toBeGreaterThan(300); expect(b.length, c.odd.name).toBeGreaterThan(300)
      expect(a, c.name).not.toBe(b)
      expect(renderToStaticMarkup(createElement(CropArt, { id: c.id, silhouette: true })), c.name).toContain('brightness(0)')
    }
  })
})
