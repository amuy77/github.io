import { describe, expect, it } from 'vitest'
import { actLine, cleanActs, LARA_ACTS, splitAct, type LaraAct } from '../../../supabase/functions/_shared/laraActs'
import { buildRequest } from '../../../supabase/functions/_shared/laraChat'
import { makeBook } from '../../../supabase/functions/_shared/laraBook'

const can: LaraAct[] = ['outside', 'fish']

describe('LaRa がさそいにのる: サーバー側', () => {
  it('<do> は店主に見せない。いまできることなら act になる', () => {
    expect(splitAct('うん、いこ。つれるかな<do>fish</do>', can)).toEqual({ text: 'うん、いこ。つれるかな', act: 'fish' })
    expect(splitAct('うん、いこ\n<do> outside </do>\n', can)).toEqual({ text: 'うん、いこ', act: 'outside' })
  })
  it('できないこと・知らない名前・2 つめは、始めない（文からは必ず外す）', () => {
    expect(splitAct('見よ<do>sky</do>', can)).toEqual({ text: '見よ', act: null })
    expect(splitAct('えい<do>rm -rf</do>', can)).toEqual({ text: 'えい', act: null })
    expect(splitAct('<do>fish</do>いこ<do>outside</do>', can)).toEqual({ text: 'いこ', act: 'fish' })
    expect(splitAct('途中で切れた<do>fis', can)).toEqual({ text: '途中で切れた', act: null })
    expect(splitAct('なんでもない話', can)).toEqual({ text: 'なんでもない話', act: null })
  })
  it('アプリから届いた名前は、知っているものだけ。1 つも無ければ何も書かない', () => {
    expect(cleanActs(['fish', 'fish', 'toString', 'hack', 3, null])).toEqual(['fish'])
    for (const bad of [undefined, null, 'fish', {}]) expect(cleanActs(bad)).toEqual([])
    expect(actLine([])).toBe('')
    expect(actLine(can)).toContain(`fish（${LARA_ACTS.fish}）`)
  })
  it('決まりは変わらない側（キャッシュが効く）に、できることは変わる側に入る', () => {
    const r = buildRequest({ kind: 'talk', book: makeBook([], [], new Map(), new Map()), memory: null, situation: actLine(can), turns: [{ role: 'user', content: 'ねえ' }] })
    expect(r.system[0].text).toContain('<do>名前</do>')
    expect(r.system[0].text).not.toContain('いまできること: ')
    expect(r.system.at(-1)!.text).toContain('いまできること: outside')
  })
})
