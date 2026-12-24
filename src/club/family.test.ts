import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cardOf, FAMILY_MAX, nameOf, problemText } from './family'

const p = (display_name: string, member_no: number) => ({ user_id: String(member_no), display_name, member_no })

describe('the family card', () => {
  it('is called by the names on it', () => {
    expect(cardOf([p('はな', 1001), p('けん', 1002)])).toBe('はな さんと、けん さんの 1 枚')
    expect(cardOf([p('はな', 1001), p('けん', 1002), p('', 1003)])).toBe('はな さん・けん さん・会員さんの 1 枚')
    expect(nameOf(p('', 1003))).toBe('会員さん')
  })
  it('holds as many people as the database lets in', () => {
    const sql = readFileSync('supabase/migrations/20261231000000_club_family.sql', 'utf8')
    expect(sql.match(/club_household_of\((p_user|maker)\)\) >= (\d+)/g)?.every((m) => m.endsWith(`>= ${FAMILY_MAX}`))).toBe(true)
    expect(problemText('full')).toContain(`${FAMILY_MAX} 人`)
  })
  it('has something to say for every reason the database gives', () => {
    const sql = readFileSync('supabase/migrations/20261231000000_club_family.sql', 'utf8')
    const part = sql.slice(sql.indexOf('===== 3)'), sql.indexOf('===== 4)'))
    const reasons = [...new Set([...part.matchAll(/'reason', '(\w+)'/g)].map((m) => m[1]))].filter((r) => r !== 'no_member' && r !== 'busy')
    expect(reasons.sort()).toEqual(['bad_code', 'full', 'in_family', 'no_family', 'own_code', 'wait'])
    const plain = problemText('failed')
    for (const r of reasons) expect(problemText(r as never), r).not.toBe(plain)
  })
})
