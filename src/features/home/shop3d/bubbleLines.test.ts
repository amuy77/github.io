import { describe, expect, it } from 'vitest'
import { BUBBLE_LINE, bubbleLines } from './bubbleLines'
import { VOICE_LINES } from './voiceLines'

describe('bubbleLines', () => {
  it('leaves a short line alone', () => {
    expect(bubbleLines('お手紙、くるかな')).toEqual(['お手紙、くるかな'])
    expect(bubbleLines('あ'.repeat(BUBBLE_LINE))).toHaveLength(1)
    expect(bubbleLines('はなさんの顔、おぼえたよ。たぶん')).toHaveLength(1)
  })
  it('breaks a long line after the punctuation nearest the middle, not one letter from the end', () => {
    expect(bubbleLines('レシピの本だよ。ないしょのもあるの')).toEqual(['レシピの本だよ。', 'ないしょのもあるの'])
    expect(bubbleLines('ながいなまえさんの顔、おぼえたよ。たぶん')).toEqual(['ながいなまえさんの顔、', 'おぼえたよ。たぶん'])
    expect(bubbleLines('スタンプがたまると、かざりもふえるよ')).toEqual(['スタンプがたまると、', 'かざりもふえるよ'])
  })
  it('without punctuation it breaks in the middle, never leaving a small kana or a mark at the head of a line', () => {
    expect(bubbleLines('あいうえおかきくけこさしすせそたちつ')).toEqual(['あいうえおかきくけ', 'こさしすせそたちつ'])
    expect(bubbleLines('あいうえおかきくけっこさしすせそたち')).toEqual(['あいうえおかきくけっ', 'こさしすせそたち'])
  })
  it('never loses or reorders a letter, for every line LaRa can say', () => {
    for (const [key, says] of Object.entries(VOICE_LINES)) for (const say of says) for (const b of say) {
      const text = b.replaceAll('{you}', 'ながいおなまえのおきゃくさん').replaceAll('{n}', '12')
      const parts = bubbleLines(text)
      expect(parts.join(''), key).toBe(text)
      expect(parts.length).toBeLessThanOrEqual(2)
      for (const p of parts) expect(p.length, `${key}: 「${text}」`).toBeGreaterThan(0)
      // セリフそのもの（22 文字まで）は、2 行に分ければどちらの行も 1 行に入る
      if (!b.includes('{')) for (const p of bubbleLines(b)) expect([...p].length, `${key}: 「${b}」→「${p}」`).toBeLessThanOrEqual(BUBBLE_LINE)
    }
  })
})
