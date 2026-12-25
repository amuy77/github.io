import { describe, expect, it } from 'vitest'
import { phrases, soft } from './phrases'

const cut = (s: string) => phrases(s).join('|')

describe('phrases: 文のまとまりで分ける', () => {
  it('助詞や、しっぽの言葉は、前の言葉から離さない', () => {
    expect(cut('はたけに、たねをまけるよ')).toBe('はたけに、|たねを|まけるよ')
    expect(cut('さんばしで、つりができるよ')).toBe('さんばしで、|つりが|できるよ')
    expect(cut('家族のスマホに出た合言葉を入れる')).toBe('家族の|スマホに|出た|合言葉を|入れる')
    expect(cut('このカードがいっぱいだよ。')).toBe('この|カードが|いっぱいだよ。')
  })
  it('数・名前・かっこは、くっつけたまま', () => {
    expect(cut('お皿を2まい')).toBe('お皿を|2まい')
    expect(cut('9 月か 10 月')).toBe('9 月か |10 月')
    expect(cut('LaRa のメニュー')).toBe('LaRa の|メニュー')
    expect(cut('日向夏のタルト480円（税込）')).toBe('日向夏の|タルト|480円|（税込）')
    expect(cut('電話は0120-0-78310だよ')).toContain('0120-0-78310')
    expect(cut('「行くよ」は、消えるよ')).not.toContain('「|')
  })
  it('小さい「っ」や「ん」、句読点が、行のあたまに来ない', () => {
    for (const s of ['さいごにとっとくの', 'まだとれていないやさい。', 'てげおもしろいっちゃわー', 'のび〜。…からだ、ちょっとながくなった', 'えーっと、なんだっけ？'])
      for (const p of phrases(s).slice(1)) expect(p, cut(s)).not.toMatch(/^[っゃゅょぁぃぅぇぉんー〜、。！？」）…]/)
  })
  it('分けても、文字は 1 つも変わらない', () => {
    for (const s of ['', 'あ', 'LaRa Club', 'お店でなかよくなった人と、友だちになれるよ。', 'https://example.com/a?b=1', '😀 うれしいね', '1 日 1 つ、何かが落ちてるよ']) expect(phrases(s).join('')).toBe(s)
  })
})

describe('soft: 折ってよいところに、見えないしるし', () => {
  const plain = (s: string) => s.replace(/\u200b/g, '').replace(/\u00a0/g, ' ')
  it('しるしを取ると、もとの文に戻る', () => {
    for (const s of ['あと 7 個で、このカードがいっぱいだよ。', 'LaRa のお店の前に、小さな旗が立つよ', '行のおわり \nつぎの行']) expect(plain(soft(s))).toBe(s)
  })
  it('数と単位・名前と助詞は、離さない', () => {
    expect(soft('1 回に 1 個')).toBe('1\u00a0回に\u200b1\u00a0個'.replace('に\u200b1', 'に 1'))
    expect(soft('LaRa のメニュー')).toBe('LaRa\u00a0の\u200bメニュー')
  })
})
