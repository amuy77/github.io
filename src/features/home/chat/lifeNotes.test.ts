// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import { updateSettings } from '@/features/settings/useSettings'
import { treasureOf } from '@/features/home/album'
import { outfitFor, outfitInfo } from '@/features/home/shop3d/outfit'
import { markVisited } from '@/characters'
import { lifeNotes } from './lifeNotes'

const D = '2026-12-23', Y = '2026-12-22'
beforeEach(() => { localStorage.clear(); updateSettings({ outfit: 'auto' }) })

describe('lifeNotes: 島であったこと', () => {
  it('はじめて開いた端末でも、服のことは言える。無いことは言わない', () => {
    const n = lifeNotes(D).join('\n')
    expect(n).toMatch(/^服: /)
    expect(n).not.toMatch(/釣った|拾った|花壇|貝がら|遊びに来た/)
  })
  it('昨日釣った魚・拾ったもの・花壇・貝がらを、あったとおりに', () => {
    localStorage.setItem('lara.album', JSON.stringify({ pickedOn: Y }))
    localStorage.setItem('lara.fish', JSON.stringify({ caught: { hirame: { n: 1, best: 45.2, first: Y }, aji: { n: 3, best: 20, first: '2026-12-01' }, nope: { n: 1, best: 1, first: Y } } }))
    localStorage.setItem('lara.home.gardenSeen', JSON.stringify([3, 3, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]))
    localStorage.setItem('lara.shells', JSON.stringify({ n: 41 }))
    const n = lifeNotes(D)
    expect(n).toContain(`昨日、浜辺で「${treasureOf(Y).name}」を拾った`)
    expect(n).toContain('昨日、桟橋ではじめて「ヒラメ」を釣った（45.2 cm）')
    expect(n).toContain('図鑑にいるもの: ヒラメ・アジ')
    expect(n).toContain('花壇: 12 か所のうち 2 か所が、花や実まで育った')
    expect(n).toContain('集めた貝がら: 41 個')
    // サーバーで切られない長さと数
    expect(n.length).toBeLessThanOrEqual(12)
    for (const x of n) expect(x.length).toBeLessThanOrEqual(100)
  })
  it('はたけ: とれるもの・そだっているところ・はじめてとれたもの。何も無ければ言わない', () => {
    expect(lifeNotes(D).join()).not.toContain('はたけ')
    localStorage.setItem('lara.farm', JSON.stringify({ beds: { 0: ['ninjin', '2026-12-20'], 1: ['daikon', Y], 2: ['ninjin', '2026-12-19'], 3: ['nope', Y] }, got: { kyuri: { n: 2, first: Y }, tomato: { n: 1, first: '2026-12-01' } }, odd: {} }))
    expect(lifeNotes(D)).toContain('はたけ: にんじんが、もうとれる。だいこんが、そだっているところ')
    expect(lifeNotes(D)).toContain('はたけで、はじめてとれたもの: 昨日「きゅうり」')
  })
  it('見はらし台: きのう・今日にはじめて見つけたものだけ', () => {
    expect(lifeNotes(D).join()).not.toContain('見はらし台')
    localStorage.setItem('lara.scope', JSON.stringify({ seen: { iruka: { n: 2, first: Y }, niji: { n: 1, first: '2026-12-01' } }, last: { at: `${Y}.2`, id: 'iruka' } }))
    expect(lifeNotes(D)).toContain('見はらし台のぼうえんきょうで、はじめて見つけたもの: 昨日「イルカ」')
  })
  it('小島: はじめてほり出したものと、船がどこまで直ったか', () => {
    expect(lifeNotes(D).join()).not.toContain('小島')
    localStorage.setItem('lara.isle', JSON.stringify({ day: Y, found: [0], got: { coin: { n: 2, first: '2026-12-01' }, haniwa: { n: 1, first: Y }, nope: { n: 1, first: Y } } }))
    expect(lifeNotes(D)).toContain('小島: はじめてほり出したもの、昨日「はにわ」。こわれた船は、10 のうち 2 つまで直した')
    localStorage.setItem('lara.isle', JSON.stringify({ day: null, found: [], got: { coin: { n: 40, first: '2026-12-01' } } }))
    expect(lifeNotes(D)).toContain('小島: 船は、ぜんぶ直った')
  })
  it('かくれんぼ: はじめて見つかった場所', () => {
    expect(lifeNotes(D).join()).not.toContain('かくれんぼ')
    localStorage.setItem('lara.hide', JSON.stringify({ day: Y, n: 2, got: { taru: { n: 4, first: '2026-12-01' }, fune: { n: 1, first: Y }, nope: { n: 1, first: Y } } }))
    expect(lifeNotes(D)).toContain('かくれんぼで、はじめて見つかった場所: 昨日「ぼろ船の中」')
  })
  it('おかしづくり: 今日と昨日に作ったおかしと、はじめてできた、ひみつのおかし。ごっこ遊びだと分かるように', () => {
    expect(lifeNotes(D).join()).not.toContain('おかし')
    localStorage.setItem('lara.sweets', JSON.stringify({ day: Y, n: 2, all: 3, list: [{ id: '000000001aa', day: '2026-12-01', s: 'aa' }, { id: '000000002aa', day: Y, s: 'ccshh' }, { id: '000000003aa', day: Y, s: 'ee' }], got: { mama: { n: 2, first: Y }, kao: { n: 1, first: '2026-12-01' }, nope: { n: 1, first: Y } } }))
    const notes = lifeNotes(D)
    expect(notes).toContain('いっしょに、おかしづくり（ごっこ遊び。お店のメニューではない）をして食べたもの: 昨日「さくらいろの、クッキー」、昨日「海いろの、星のタルト」')
    expect(notes).toContain('はじめてできた、ひみつのおかし: 昨日「そのまんま」')
  })
  it('すなのお城: いま浜辺に立っているお城と、はじめてできた、ひみつのお城', () => {
    expect(lifeNotes(D).join()).not.toContain('お城')
    const book = (cur: string | null) => localStorage.setItem('lara.castle', JSON.stringify({ day: Y, n: 1, cur, curT: 5, list: [{ id: '000000001aa', day: '2026-12-01', s: 'KtyOtyMmh', t: 1 }, { id: '000000002aa', day: Y, s: 'HthLg', t: 2 }], got: { chibi: { n: 1, first: Y }, kai: { n: 3, first: '2026-12-01' }, nope: { n: 1, first: Y } } }))
    book('000000001aa')
    expect(lifeNotes(D)).toContain('浜辺に、いっしょに作った、すなのお城が立っている: 「ちいさな、はたのお城」')
    book('000000002aa')
    expect(lifeNotes(D)).toContain('浜辺に、いっしょに作った、すなのお城が立っている: 「ちいさな、はたのお城」（昨日もさわった）')
    expect(lifeNotes(D)).toContain('はじめてできた、ひみつのお城: 昨日「いちばん小さいお城」')
    book(null)
    expect(lifeNotes(D).join()).not.toContain('立っている')
  })
  it('星つなぎ: いちばんあたらしい星座の名前と、はじめてできた、ひみつの星座', () => {
    expect(lifeNotes(D).join()).not.toContain('星座')
    const book = (day: string, w: string) => localStorage.setItem('lara.stars', JSON.stringify({ day: Y, n: 1, list: [{ id: '000000001aa', day: '2026-12-01', k: 1, s: 'AB', w: 'ab', t: 1 }, { id: '000000002aa', day, k: 2, s: 'ABBCCA', w, t: 2 }], got: { boushi: { n: 1, first: Y }, hashi: { n: 3, first: '2026-12-01' }, nope: { n: 1, first: Y } } }))
    book(Y, 'bc')
    expect(lifeNotes(D)).toContain('星つなぎで、いっしょに作った星座: 「はらぺこバケツ座」（昨日）')
    expect(lifeNotes(D)).toContain('はじめてできた、ひみつの星座: 昨日「三角ぼうし座」')
    book('2026-12-02', 'nd')
    expect(lifeNotes(D)).toContain('星つなぎで、いっしょに作った星座: 「小さなかばん座」')
  })
  it('貝がらの音あそび: いちばんあたらしい歌の名前と、はじめてできた、ひみつの歌', () => {
    expect(lifeNotes(D).join()).not.toContain('歌')
    const book = (day: string, w: string) => localStorage.setItem('lara.tunes', JSON.stringify({ day: Y, n: 1, list: [{ id: '000000001aa', day: '2026-12-01', s: '01', d: 'pyon', v: 1, w: 'a' }, { id: '000000002aa', day, s: '0044554', d: 'kuru', v: 0, w }], got: { hoshi: { n: 1, first: Y }, hashi: { n: 3, first: '2026-12-01' }, nope: { n: 1, first: Y } } }))
    book(Y, '*h')
    expect(lifeNotes(D)).toContain('貝がらの音あそびで、いっしょに作った歌: 「お星さまの歌」（昨日）')
    expect(lifeNotes(D)).toContain('はじめてできた、ひみつの歌: 昨日「お星さまの歌」')
    book('2026-12-02', 'm')
    expect(lifeNotes(D)).toContain('貝がらの音あそびで、いっしょに作った歌: 「くるくるくじらの歌」')
  })
  it('たこあげ: いちばんあたらしいたこの名前と、はじめてのひみつのたこ・はじめて空で会ったもの', () => {
    expect(lifeNotes(D).join()).not.toContain('たこ')
    const book = (day: string, k: string) => localStorage.setItem('lara.kites', JSON.stringify({ day: Y, n: 1, list: [{ id: '000000001aa', day: '2026-12-01', k: 'hakr' }, { id: '000000002aa', day, k }], got: { tako: { n: 1, first: Y }, koi: { n: 3, first: '2026-12-01' }, nope: { n: 1, first: Y } }, met: { wata: { n: 1, first: Y }, kutsu: { n: 2, first: '2026-12-01' } } }))
    book(Y, 'maka')
    expect(lifeNotes(D)).toContain('たこあげで、いっしょにあげたたこ（いまも島の空に浮かんでいる）: 「タコのたこ」（昨日）')
    expect(lifeNotes(D)).toContain('はじめて見つけた、ひみつのたこ: 昨日「タコのたこ」')
    expect(lifeNotes(D)).toContain('たこあげで、はじめて空で会ったもの: 昨日「わたあめ雲」')
    book('2026-12-02', 'hmsr')
    expect(lifeNotes(D)).toContain('たこあげで、いっしょにあげたたこ（いまも島の空に浮かんでいる）: 「しましまの、ひしだこ」')
  })
  it('ころころコース: いちばんあたらしいコースの名前と、はじめてのひみつのコース', () => {
    expect(lifeNotes(D).join()).not.toContain('ころころ')
    localStorage.setItem('lara.rolls', JSON.stringify({ day: Y, n: 1, list: [{ id: '000000001aa', day: '2026-12-01', c: 'kkkkkk' }, { id: '000000002aa', day: Y, c: 'snsnwn' }], got: { umi: { n: 1, first: Y }, mokkin: { n: 3, first: '2026-12-01' }, nope: { n: 1, first: Y } } }))
    expect(lifeNotes(D)).toContain('ころころコースで、いっしょに作ったコース（いまも浜べに立っている）: 「海のコース」（昨日）')
    expect(lifeNotes(D)).toContain('はじめて見つけた、ひみつのコース: 昨日「海のコース」')
  })
  it('お絵かきラテ: いちばんあたらしい絵の名前と、はじめてのひみつのラテ', () => {
    expect(lifeNotes(D).join()).not.toContain('ラテ')
    localStorage.setItem('lara.lattes', JSON.stringify({ day: Y, n: 1, list: [{ id: '000000001aa', day: '2026-12-01', s: 'a' }, { id: '000000002aa', day: Y, s: 'bcjjj', w: 'j' }], got: { suppin: { n: 1, first: Y }, niji: { n: 3, first: '2026-12-01' }, nope: { n: 1, first: Y } } }))
    expect(lifeNotes(D).filter((s) => s.includes('ラテ'))).toEqual(['お絵かきラテで、いちばんあたらしい絵（ごっこ遊び。いまもカウンターの小さなカップにのっている）: 「おばけのラテ」（昨日）', 'はじめて見つけた、ひみつのラテ: 昨日「すっぴんラテ」'])
  })
  it('LuRu が来た日は、そのことも。来ていなければ言わない', () => {
    expect(lifeNotes(D).join()).not.toContain('LuRu')
    markVisited('luru', D)
    expect(lifeNotes(D)).toContain('今日、LuRu（ルル）が遊びに来て、お店と浜辺で遊んだ')
    localStorage.clear(); markVisited('luru', Y)
    expect(lifeNotes(D)).toContain('昨日、LuRu（ルル）が遊びに来て、お店と浜辺で遊んだ')
  })
  it('服: 固定にしていればその服', () => {
    updateSettings({ outfit: 'rose' })
    expect(lifeNotes(D)[0]).toBe('服: 「バラのドレス」')
    updateSettings({ outfit: 'fuwafuwa' })
    expect(lifeNotes(D)[0]).toBe('服: 「しろくてふわふわ」')
    updateSettings({ outfit: 'auto' })
    expect(lifeNotes(D)[0]).toContain(outfitInfo(outfitFor('auto', D)).label)
  })
  it('おようふくづくり: いま着ている、作ってもらった服と、ロープにほしてある、いちばんあたらしい服', () => {
    const rows = [{ id: '000000001aa', day: '2026-12-01', s: 'bcb', w: 'a' }, { id: '000000002aa', day: Y, s: 'aab', w: 'd' }]
    const put = (wear: object | null) => localStorage.setItem('lara.clothes', JSON.stringify({ day: Y, n: 1, list: rows, got: { funanori: { n: 1, first: Y } }, wear }))
    put({ id: '000000001aa', day: D, at: 5 })
    const t = lifeNotes(D).join('\n')
    expect(t).toContain('いま LaRa が着ているのは、おようふくづくりで作ってもらった「うみのワンピース」')
    expect(t).toContain('ロープに、ほしてある）: 「はたけのシャツ」（昨日）')
    expect(t).toContain('はじめて見つけた、ひみつの服: 昨日「ふなのりさん」')
    // いつもの服にもどした日は、言わない
    put({ id: '', day: D, at: 6 })
    expect(lifeNotes(D).join('\n')).not.toContain('いま LaRa が着ている')
  })
  it('こわれた記録があっても落ちない', () => {
    for (const k of ['lara.farm', 'lara.scope', 'lara.isle', 'lara.hide', 'lara.sweets', 'lara.castle', 'lara.stars', 'lara.tunes', 'lara.kites', 'lara.rolls', 'lara.lattes', 'lara.clothes', 'lara.album', 'lara.fish', 'lara.home.gardenSeen', 'lara.shells']) localStorage.setItem(k, '{broken')
    expect(lifeNotes(D).length).toBeGreaterThan(0)
  })
})
