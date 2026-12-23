import { readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

// iOS 16.3 までの iPhone は、後ろを見る正規表現（後読み）を読めない。1 つでもあると、読みこんだところでアプリごと止まって、まっ白になる
it('古い iPhone でも開けるように、後読みの正規表現を使わない', () => {
  for (const dir of ['src', 'supabase/functions/_shared']) {
    for (const f of readdirSync(dir, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(f) || f.includes('.test.')) continue
      const code = readFileSync(`${dir}/${f}`, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')
      expect(code, `${dir}/${f}`).not.toMatch(/\(\?<[!=]/)
    }
  }
})
