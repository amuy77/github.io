import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// iPhone は、文字が 16px より小さい入力欄を押すと画面を勝手に拡大して、閉じてもそのまま戻さない（右端が切れる）
describe('入力欄の文字は 16px 以上', () => {
  it('src のどの input・textarea・select にも、小さい文字を付けていない', () => {
    const small: string[] = []
    for (const f of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
      if (!f.endsWith('.tsx') || f.includes('node_modules')) continue
      const s = readFileSync(`src/${f}`, 'utf8')
      for (const m of s.matchAll(/<(?:input|textarea|select|Input|Textarea|Select)\b/g)) {
        // タグの終わりまで（{…} と "…" の中の > は、終わりではない）
        let i = m.index, depth = 0, quote = ''
        for (; i < s.length; i++) {
          const c = s[i]
          if (quote) { if (c === quote) quote = ''; continue }
          if (c === '"' || c === '`' || (c === "'" && depth)) quote = c
          else if (c === '{') depth++
          else if (c === '}') depth--
          else if (c === '>' && !depth) break
        }
        const tag = s.slice(m.index, i)
        if (/type="(?:checkbox|radio|file|range)"/.test(tag)) continue
        if (/text-(?:xs|sm|\[(?:\d|1[0-5])(?:\.\d+)?px\])/.test(tag)) small.push(`${f}:${s.slice(0, m.index).split('\n').length}`)
      }
    }
    expect(small).toEqual([])
  })
})
