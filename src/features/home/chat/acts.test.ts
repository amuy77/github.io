import { describe, expect, it } from 'vitest'
import { inviteOf, LARA_ACTS, suggestions, type LaraAct } from './acts'
import { mayNeedCare } from '../../../../supabase/functions/_shared/laraDanger'

const all = Object.keys(LARA_ACTS) as LaraAct[]

describe('さそうと、LaRa が本当にやる', () => {
  it('さそい・おねがいの言い方で、することが決まる', () => {
    const cases: Record<string, LaraAct> = {
      '釣りしよう': 'fish', 'つりしよ〜！': 'fish', '釣りに行こう': 'fish', '魚釣りしたいな': 'fish',
      '外で遊ぼう': 'outside', '外に行こうよ': 'outside', 'お散歩しよう': 'outside', '海に行きたい！': 'outside', 'あそぼう': 'outside', 'LaRa、いっしょに遊ぼ！': 'outside',
      'お店に戻ろう': 'inside', '中に入ろっか': 'inside',
      'LuRu を呼んで': 'friend', 'ルルに会いたい': 'friend', 'LuRuと遊びたいな': 'friend',
      '夜空を見よう': 'sky', '花火見たい': 'sky', 'たからもの探そう': 'treasure', '貝がら拾いに行こう': 'treasure', 'おどって': 'dance', '踊ってみて': 'dance',
      'はたけに行こう': 'farm', '畑を見に行こうよ': 'farm', 'たねをまこう': 'farm', '水やりしよ！': 'farm',
      '見はらし台に行こう': 'lookout', 'ぼうえんきょう、のぞこう！': 'lookout', '望遠鏡を見たいな': 'lookout', 'おかにのぼろうよ': 'lookout',
      '小島に行こう': 'isle', '小島でたからさがししよう！': 'isle', '宝探ししたいな': 'isle', 'あなほりしよ〜': 'isle',
      'かくれんぼしよう': 'hide', '外でかくれんぼしよ！': 'hide', 'かくれんぼやろうよ': 'hide',
      'おかし作ろう': 'sweets', 'おかしづくりしよう！': 'sweets', 'LaRa、いっしょにお菓子を作ろうよ': 'sweets', 'おかし作りたいな': 'sweets',
      'すなのお城作ろう': 'castle', '砂のお城をつくろうよ': 'castle', 'お城作ろう！': 'castle', 'LaRa、いっしょにすなあそびしよう': 'castle', '砂遊びしたいな': 'castle', 'すなでお城つくろ〜': 'castle',
      '星つなぎしよう': 'stars', 'LaRa、いっしょに星つなぎしよ〜': 'stars', '星座を作ろう': 'stars', '星座づくりしたいな': 'stars', '星をつなごう！': 'stars', 'ほしつなぎやろうよ': 'stars',
      '音あそびしよう': 'tunes', '貝がらの音あそびしよ〜': 'tunes', 'LaRa、いっしょに歌を作ろうよ': 'tunes', '曲作りしよう！': 'tunes', '貝がらをたたこう': 'tunes', '音あそびしたいな': 'tunes',
      'たこあげしよう': 'kites', 'LaRa、いっしょに凧揚げしようよ': 'kites', 'たこを作ろう！': 'kites', 'たこをとばそう': 'kites', 'たこあげしたいな': 'kites', '浜辺でたこあげしよ〜': 'kites',
      'ころころしよう': 'rolls', 'LaRa、いっしょに玉ころがししようよ': 'rolls', 'ころころコースで遊ぼう！': 'rolls', 'どんぐりをころがそう': 'rolls', 'ころころしたいな': 'rolls', '玉を転がそ〜': 'rolls',
      'お絵かきしよう': 'latte', 'お絵かきラテしよう！': 'latte', 'LaRa、いっしょにお絵かきしようよ': 'latte', 'ラテ作ろう': 'latte', 'ラテアートしたいな': 'latte', 'ラテに絵をかこう': 'latte', '絵をかきたいな': 'latte',
      'おようふく作ろう': 'clothes', 'LaRa、いっしょにおようふくを作ろうよ': 'clothes', 'ララのふくを作ってあげる': 'clothes', 'ふく作ろう！': 'clothes', '洋服づくりしたいな': 'clothes', 'おようふくづくりしよ〜': 'clothes',
      'ボールで遊ぼう': 'ball', 'ボールしよ！': 'ball', 'サッカーしようよ': 'ball', 'ボールけって': 'ball', 'ボール遊びしたいな': 'ball',
    }
    for (const [q, act] of Object.entries(cases)) expect(inviteOf(q, all), q).toBe(act)
  })
  it('さそっていない言葉では、始めない', () => {
    for (const q of ['昨日、釣りしたよ', '釣りって楽しい？', '今日は何して遊ぶ？', '外は雨だね', 'LuRu は元気？', 'はたけってどこ？', '畑の野菜を仕入れたよ', '見はらし台ってどこ？', 'おかしを買いに行ったよ', '海がきれいだったよ', 'ボールって何色？', '外の看板を直して', 'おはよう', '', 'サンドイッチの新しいメニューを相談したい', 'お客さんが外で待ってるから急いで行ってきて']) expect(inviteOf(q, all), q).toBeNull()
  })
  it('お店の本当のお菓子の話では、おかしづくりを始めない', () => {
    for (const q of ['新しいお菓子を作ろう', 'お菓子の作り方を教えて', '春のお菓子、いっしょに作ろう', 'お菓子作りのコツは？', '昨日お菓子作ったよ', 'お菓子のネタを出そう']) expect(inviteOf(q, all), q).not.toBe('sweets')
  })
  it('お城の話だけでは、お城づくりを始めない', () => {
    for (const q of ['お城のケーキを作ろう', 'お城に行ったよ', 'お城を見に行こう', 'お城ってだれの？', '砂場、そうじしよう', 'すなのお城、くずれた？']) expect(inviteOf(q, all), q).not.toBe('castle')
  })
  it('星や星座の話だけでは、星つなぎを始めない（「星を見よう」は、本物の夜空のほう）', () => {
    for (const q of ['星座ってなに？', 'わたしの星座はなに？', '星座うらない見せて', '星をつなぐとなにになる？', '昨日、星座作ったよ', '星のクッキー作ろう', '手をつなごう']) expect(inviteOf(q, all), q).not.toBe('stars')
    expect(inviteOf('星を見よう', all)).toBe('sky')
  })
  it('歌や音の話だけ・貝がらを拾うさそいでは、音あそびを始めない', () => {
    for (const q of ['歌って', '歌が聞きたいな', 'どんな曲が好き？', '昨日、歌を作ったよ', 'お店の歌を作ろう', 'お店で流す曲を考えて', '音が大きいよ', 'たいこをたたこう']) expect(inviteOf(q, all), q).not.toBe('tunes')
    expect(inviteOf('貝がら拾いに行こう', all)).toBe('treasure')
  })
  it('食べるたこ・たこあげの思い出では、たこあげを始めない', () => {
    for (const q of ['たこ焼き作ろう', 'たこを食べよう', '昨日、たこあげしたよ', 'たこって足が何本？', 'たこ焼きをメニューにしたいな', 'たこのマリネを作ろう']) expect(inviteOf(q, all), q).not.toBe('kites')
  })
  it('ころころの話だけでは、ころころコースを始めない', () => {
    for (const q of ['昨日、ころころしたよ', 'どんぐりをひろおう', 'ころころって音がかわいい', 'おにぎりがころころ転がった', 'コースのメニューを作りたい', 'たまごを割ろう']) expect(inviteOf(q, all), q).not.toBe('rolls')
  })
  it('お店の本当のラテの話・絵の話だけでは、お絵かきラテを始めない', () => {
    for (const q of ['ラテの原価は？', '新しいラテを作ろう', 'いちごラテを作ろう', 'ラテの作り方を教えて', 'ラテアートのコツは？', '昨日、お絵かきしたよ', 'メニューに絵をかこう', '絵がじょうずだね', 'ラテを飲もう']) expect(inviteOf(q, all), q).not.toBe('latte')
  })
  it('お店の制服・買いもの・ふくの話だけでは、おようふくづくりを始めない', () => {
    for (const q of ['制服を作ろう', 'お店のエプロンを作ろう', '服を買いに行こう', '新しい服を着たよ', '昨日、ふくを作ったよ', '服がよごれた', 'ふくろを作ろう', 'その服かわいいね']) expect(inviteOf(q, all), q).not.toBe('clothes')
  })
  it('「かくれよう」だけでは、かくれんぼを始めない（遊びのさそいではないかもしれない）', () => {
    for (const q of ['こわいから、かくれよう', 'いっしょに隠れよう', 'どこかにかくれようよ', '見つからないようにかくれよう', 'かくれたいな']) expect(inviteOf(q, all), q).not.toBe('hide')
  })
  it('いまできないことは null（返事は Claude にまかせる）', () => {
    expect(inviteOf('夜空を見よう', ['outside', 'fish'])).toBeNull()
    expect(inviteOf('あそぼう', ['treasure', 'fish', 'inside'])).toBe('treasure')
    expect(inviteOf('あそぼう', [])).toBeNull()
    // 小島の分をぜんぶ見つけたあとは、浜辺のたからものへ。小島へは、また明日
    expect(inviteOf('たからさがししよう', ['treasure', 'fish'])).toBe('treasure')
    expect(inviteOf('小島に行こう', ['treasure', 'fish'])).toBeNull()
  })
  it('すぐ送れる言葉: 時間に合ったあいさつと、いまできることだけ。送ると本当に始まる', () => {
    expect(suggestions(8, all)[0]).toBe('おはよう')
    // どの言葉も、あぶない話の見張りにひっかからない（ひっかかると、遊びが始まらない）
    for (const a of all) for (const s of suggestions(14, [a])) expect(mayNeedCare(s), s).toBe(false)
    expect(suggestions(16, all)).not.toContain('おはよう')
    expect(suggestions(23, [])[0]).toBe('おやすみ')
    // 外にいるとき（できることが多い昼間でも）、お店に戻れる
    expect(suggestions(14, ['inside', 'treasure', 'dance', 'fish', 'sky', 'friend', 'ball'])).toContain('お店に戻ろう')
    expect(suggestions(14, ['fish']).filter((s) => inviteOf(s, all))).toEqual(['釣りしよう'])
    for (const a of all) { const s = suggestions(14, [a]).find((x) => inviteOf(x, all)); expect(s && inviteOf(s, [a]), a).toBe(a) }
  })
})
