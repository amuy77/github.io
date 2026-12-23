import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// 小さい字の色が、うすい地の上でも読めるか（WCAG の 4.5:1）。色を変えたときに、読みにくい組み合わせを見のがさない
const css = readFileSync('src/styles/index.css', 'utf8')
const hex = (name: string) => css.match(new RegExp(`--color-${name}: (#[0-9A-Fa-f]{6})`))![1]
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lum = (c: number[]) => { const [r, g, b] = c.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
/** 地の色: うすく重ねた色（bg-xxx/15 など）を、紙やページの地に重ねたもの */
const over = (name: string, alpha: number, under: string) => rgb(hex(name)).map((c, i) => c * alpha + rgb(hex(under))[i] * (1 - alpha))

describe('小さい字の色', () => {
  it.each([
    ['mustard-700', 'mustard-300', 0.4], ['brick-600', 'brick-500', 0.15], ['plum-600', 'plum-400', 0.15],
    ['green-700', 'green-600', 0.15], ['espresso-700', 'green-600', 0.1],
  ] as const)('%s は、%s のうすい地（%f）の上で読める', (text, bg, alpha) => {
    for (const under of ['paper', 'oat-50']) expect(ratio(rgb(hex(text)), over(bg, alpha, under))).toBeGreaterThanOrEqual(4.5)
  })
  it('ふつうの字・ひかえめな字は、どの地でも読める', () => {
    for (const t of ['espresso-900', 'espresso-700', 'muted']) for (const b of ['paper', 'oat-50', 'oat-100']) expect(ratio(rgb(hex(t)), rgb(hex(b)))).toBeGreaterThanOrEqual(4.5)
  })
  it('うすい地に、うすい色の字を使っていない（濃い色のほうを使う）', async () => {
    const { readdirSync } = await import('node:fs')
    const bad: string[] = []
    for (const f of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
      if (!f.endsWith('.tsx') || f.startsWith('features/dev')) continue
      readFileSync(`src/${f}`, 'utf8').split('\n').forEach((l, i) => { if (/text-mustard-500|text-plum-400|bg-brick-500\/\d+[^'"`]*text-brick-500/.test(l) && !/aria-hidden/.test(l)) bad.push(`${f}:${i + 1}`) })
    }
    expect(bad).toEqual([])
  })
})
