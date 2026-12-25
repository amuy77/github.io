// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { getCharacter } from '@/characters'
import { mergePlay, type PlayData } from '@/features/play/playBook'
import { onlyParts, PLAY_EVENTS, playLocal, sharedLocal, syncPlay, type PlayStore } from '@/features/play/playSync'
import { BUDDIES, readBuddy, writeBuddy } from './buddy'
import { forgetClubPlay, forgetKidPlay, forgetKidsExcept, playKeys } from './finds'

/** 作りもののサーバー（1 行）。rev がちがえば書かない */
function server(row: { data: unknown; rev: number } | null = null) {
  const s = { row }
  const store: PlayStore = {
    load: async () => s.row && structuredClone(s.row),
    save: async (data, rev) => {
      if ((s.row?.rev ?? 0) !== rev) return false
      s.row = { data: structuredClone(data), rev: rev + 1 }
      return true
    },
  }
  return { s, store }
}

describe('いちばんの友だち（LaRa か LuRu を、ひとりずつ選ぶ）', () => {
  beforeEach(() => localStorage.clear())

  it('選べるのは LaRa と LuRu。どちらにも、絵と名前がある', () => {
    expect(BUDDIES).toEqual(['lara', 'luru'])
    for (const id of BUDDIES) { const c = getCharacter(id); expect(c.name).toBeTruthy(); expect(c.image).toMatch(/\.png$/) }
  })

  it('選ぶまでは null（お店には LaRa）。選ぶと覚えて、知らせが出る。こわれた中身・知らない名前は、選んでいないのと同じ', () => {
    const k = playKeys(1001).buddy
    expect(readBuddy(k)).toBeNull()
    let told = 0
    const on = () => { told++ }
    window.addEventListener('lara-buddy', on)
    try { writeBuddy(k, 'luru') } finally { window.removeEventListener('lara-buddy', on) }
    expect(readBuddy(k)).toBe('luru'); expect(told).toBe(1)
    expect(PLAY_EVENTS).toContain('lara-buddy')   // 選んだら、少しあとでサーバーにも送る
    for (const bad of ['{', '[]', '"luru"', '{"id":"someone"}', '{"id":1}', 'null']) { localStorage.setItem(k, bad); expect(readBuddy(k), bad).toBeNull() }
  })

  it('ひとりずつ: 自分・子ども・家族のお店は、置き場所がちがう。子どもを消したら・退会したら、その分も消える', () => {
    const me = playKeys(1001), kid = playKeys('kabc'), family = playKeys('fxyz')
    expect(new Set([me.buddy, kid.buddy, family.buddy, me.buddyAsked, kid.buddyAsked]).size).toBe(5)
    writeBuddy(me.buddy, 'lara'); writeBuddy(kid.buddy, 'luru'); localStorage.setItem(kid.buddyAsked, '1'); localStorage.setItem(me.buddyAsked, '1')
    expect([readBuddy(me.buddy), readBuddy(kid.buddy)]).toEqual(['lara', 'luru'])
    forgetKidsExcept(['abc'])
    expect(readBuddy(kid.buddy)).toBe('luru')
    forgetKidPlay('abc')
    expect([localStorage.getItem(kid.buddy), localStorage.getItem(kid.buddyAsked)]).toEqual([null, null])
    writeBuddy(kid.buddy, 'luru'); localStorage.setItem(kid.buddyAsked, '1')
    forgetKidsExcept([])
    expect([localStorage.getItem(kid.buddy), localStorage.getItem(kid.buddyAsked)]).toEqual([null, null])
    forgetClubPlay(1001)
    expect([localStorage.getItem(me.buddy), localStorage.getItem(me.buddyAsked)]).toEqual([null, null])
  })

  it('合わせ方: このスマホで選び直していれば、それ。変えていなければ、ほかのスマホの分。あとの版の友だちは、消さない（この版では、選んでいないのと同じに読む）', () => {
    const b = (id: string): PlayData => ({ v: 1, buddy: { id } })
    expect(mergePlay({ buddy: { id: 'luru' } }, b('lara'), b('lara')).buddy).toEqual({ id: 'luru' })
    expect(mergePlay({ buddy: { id: 'lara' } }, b('lara'), b('luru')).buddy).toEqual({ id: 'luru' })
    expect(mergePlay({ buddy: { id: 'luru' } }, null, null).buddy).toEqual({ id: 'luru' })
    expect(mergePlay({}, null, b('luru')).buddy).toEqual({ id: 'luru' })
    expect(mergePlay({ buddy: { id: 'lara' } }, b('lara'), b('someone')).buddy).toEqual({ id: 'someone' })
    expect(mergePlay({ buddy: { id: 'luru' } }, b('lara'), b('someone')).buddy).toEqual({ id: 'luru' })
  })

  it('スマホを替えても、同じ子がいる: 選んだ友だちは、自分の行に入って、新しいスマホに届く', async () => {
    const { s, store } = server()
    const old = playKeys(1001)
    writeBuddy(old.buddy, 'luru')
    expect(await syncPlay(playLocal(old), store)).toBe('ok')
    expect((s.row!.data as PlayData).buddy).toEqual({ id: 'luru' })
    localStorage.clear()   // 新しいスマホ
    expect(readBuddy(old.buddy)).toBeNull()
    await syncPlay(playLocal(old), store)
    expect(readBuddy(old.buddy)).toBe('luru')
  })

  it('家族でいっしょのお店には入れない（ひとりずつ選ぶもの）。スマホのない子の行には、「食べたよ」と、これだけ', async () => {
    const family = server({ data: { v: 1 }, rev: 1 }), kid = server({ data: { v: 1 }, rev: 1 })
    const f = playKeys('fxyz'), k = playKeys('kabc')
    localStorage.setItem(f.buddy, JSON.stringify({ id: 'luru' }))   // 紛れていても、送らない
    localStorage.setItem(f.shells, JSON.stringify({ n: 5, owned: [], day: null }))
    await syncPlay(sharedLocal(playLocal(f)), family.store)
    expect(family.s.row!.data).not.toHaveProperty('buddy')
    writeBuddy(k.buddy, 'luru')
    localStorage.setItem(k.menu, JSON.stringify({ ate: { a: { name: 'プリン', section: 'sweets', days: ['2027-04-02'] } } }))
    localStorage.setItem(k.shells, JSON.stringify({ n: 999 }))
    await syncPlay(onlyParts(playLocal(k), ['menu', 'buddy']), kid.store)
    expect(Object.keys(kid.s.row!.data as object).sort()).toEqual(['buddy', 'by', 'menu', 'v'])
    expect((kid.s.row!.data as PlayData).buddy).toEqual({ id: 'luru' })
  })
})
