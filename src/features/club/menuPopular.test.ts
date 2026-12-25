import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHOP_SEES } from '@/club/menuBook'
import { TERMS } from '@/club/terms'
import { popularOf, popularSay } from './menuPopular'

const OK = {
  families: 12, min: 5, days: 90,
  items: [{ id: 'a', name: '日向夏タルト', section: 'sweets', families: 9 }, { id: 'b', name: 'カフェラテ', section: 'drink', families: 6 }],
  pairs: [{ a: '日向夏タルト', b: 'カフェラテ', families: 5 }],
}

describe('名前なしの人気（お店に見せる分）', () => {
  it('データベースの答えは、形を確かめて読む。出すのは、品の名前と家族の数だけ', () => {
    expect(popularOf(OK)).toEqual({
      families: 12, min: 5, days: 90,
      items: [{ id: 'a', name: '日向夏タルト', families: 9 }, { id: 'b', name: 'カフェラテ', families: 6 }],
      pairs: [{ a: '日向夏タルト', b: 'カフェラテ', families: 5 }],
    })
    for (const bad of [null, 'x', 7, {}, { ...OK, families: -1 }, { ...OK, min: 0 }, { ...OK, days: 'x' }, { ...OK, items: null }, { ...OK, pairs: {} }]) expect(popularOf(bad), JSON.stringify(bad)).toBeNull()
  })
  it('少なすぎる行は、アプリの側でも落とす（サーバーがまちがえて返しても、出さない）', () => {
    const p = popularOf({ ...OK, families: 4, items: [...OK.items, { id: 'c', name: 'ひとりだけ', families: 1 }, { id: '', name: 'id なし', families: 9 }, { id: 'd', families: 9 }, null], pairs: [...OK.pairs, { a: 'x', b: 'y', families: 4 }, { a: 'x', families: 9 }] })!
    expect(p.families).toBe(0)
    expect(p.items.map((i) => i.name)).toEqual(['日向夏タルト', 'カフェラテ'])
    expect(p.pairs).toHaveLength(1)
  })
  it('LaRa のひとこと: まだ少ないときは、いつ出るかを言う。出ているときは、だれが食べたかは見えないと言う', () => {
    expect(popularSay(popularOf({ ...OK, families: 0, items: [], pairs: [] })!)).toBe('「食べたよ」を押してくれた家族が、同じ品に 5 つ集まったら、ここに出るよ。')
    expect(popularSay(popularOf(OK)!)).toBe('さいきん 90 日に、「食べたよ」を押してくれた家族の数だよ。だれが食べたかは、ララにも見えないよ。')
  })
})

describe('お客さんに言っていることと、数え方が合っている', () => {
  const sql = readFileSync(new URL('../../../supabase/migrations/20270105000000_club_menu_popular.sql', import.meta.url), 'utf8')
  it('お約束と「食べたもの」の下の言葉: お店に出るのは家族の数だけ・5 家族から・90 日', () => {
    const all = TERMS.flatMap((t) => t.lines).join('\n')
    expect(all).toContain('「食べたよ」は、「何家族が食べたか」の数だけが、お店の画面に出ます（さいきん 90 日の分。5 家族より少ない品は出しません）。だれが・いつ食べたかは、出ません')
    expect(all).not.toContain('「食べたよ」は、お店の画面には出ません')
    expect(SHOP_SEES).toBe('お店にとどくのは、「何家族が食べたか」の数だけ。だれが食べたかは、とどかないよ。')
  })
  it('データベースの関数も、同じ数（5 家族・90 日）で数えている。お客さんの書いた名前・会員の id・日付は、返さない', () => {
    expect(sql.match(/>= 5\b/g)?.length).toBe(3)   // 品・組み合わせ・家族の数
    expect(sql).toContain("'min', 5")
    expect(sql).toContain("::date - 90, 'YYYY-MM-DD')")
    expect(sql).toContain("'days', 90")
    // 返す中身: 品の id・お店が付けた名前・分け方・家族の数だけ
    const out = sql.slice(sql.indexOf('select jsonb_build_object('))
    expect(out).not.toMatch(/user_id|family_id|display_name|member_no|\.day\b|e\.v|b\.data/)
    // 呼べるのは、お店のメンバーだけ
    expect(sql).toContain('revoke execute on function public.club_menu_popular() from public, anon, club_member;')
    expect(sql).toContain('grant execute on function public.club_menu_popular() to authenticated;')
  })
})
