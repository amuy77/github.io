import { createElement as h, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { softNodes } from './softNodes'

const html = (node: Parameters<typeof softNodes>[0]) => renderToStaticMarkup(h('p', null, softNodes(node))).replace(/\u200b/g, '|').replace(/\u00a0/g, '_')

describe('softNodes', () => {
  it('とぎれた文字と数は、つなげてから分ける', () => {
    expect(html(['あと ', 7, ' 個で、いっぱいだよ'])).toBe('<p>あと 7_個で、|いっぱいだよ</p>')
  })
  it('太字のようなかざりの中も分けて、ボタンの中はさわらない', () => {
    expect(html([h('b', { key: 'b', id: 'x' }, '花だんに、たねをまく'), h('button', { key: 'c' }, 'お店に、もどる')])).toBe('<p><b id="x">花だんに、|たねを|まく</b><button>お店に、もどる</button></p>')
  })
  it('出さないもの（false・null）は、そのまま出さない', () => {
    expect(html([false, null, 'あ', undefined] as unknown as ReactElement[])).toBe('<p>あ</p>')
  })
})
