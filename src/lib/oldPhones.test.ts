import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// お下がりの iPhone・iPad（iOS 15.4 から）でも開けるように。文の書き方はビルドが直してくれるが（vite.config.ts の target）、次の 2 つは直らない
const files = ['src', 'supabase/functions/_shared'].flatMap((dir) => readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((f) => `${dir}/${f}`))
  .filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.'))
/** 説明の行をのぞいた中身 */
const code = (f: string) => readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n')

/** アプリが読みこむ分だけ（_shared には、サーバーだけで動くものもある） */
const used = new Set(files.filter((f) => f.startsWith('src')).flatMap((f) => [...code(f).matchAll(/_shared\/(\w+)'/g)].map((m) => `supabase/functions/_shared/${m[1]}.ts`)))
const inApp = files.filter((f) => f.startsWith('src') || used.has(f))

describe('古い iPhone・iPad', () => {
  it('後読みの正規表現（iOS 16.4 から）を使わない。1 つでもあると、読みこんだところでアプリごと止まって、まっ白になる', () => {
    for (const f of files) expect(code(f), f).not.toMatch(/\(\?<[!=]/)
  })
  it('iOS 15.4 に無い命令を使わない（toSorted・toSpliced・Object.groupBy・AbortSignal.any など）', () => {
    expect(used.size).toBeGreaterThan(0)
    for (const f of inApp) expect(code(f), f).not.toMatch(/\.(toSorted|toReversed|toSpliced|canParse|withResolvers|isSubsetOf|symmetricDifference)\(|\b(Object|Map)\.groupBy\(|\bAbortSignal\.(any|timeout)\(|\bArray\.fromAsync\(/)
  })
  it('ビルドで、iOS 15.4 でも読める書き方に直す。使っている部品の中の後読みも、ビルドで止める', () => {
    const config = readFileSync('vite.config.ts', 'utf8')
    expect(config).toMatch(/target: \[[^\]]*'safari15\.4'/)
    expect(config).toMatch(/^ +oldPhones\(\),$/m)
  })
})
