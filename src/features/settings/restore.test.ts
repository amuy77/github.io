import { describe, expect, it } from 'vitest'
import { BACKUP_TABLES } from './backup'
// @ts-expect-error 型の無い、ただの道具（node でそのまま動かす）
import { restoreSql, TABLES } from '../../../scripts/restore-backup.mjs'

// 本当に元どおりになるかは、supabase/tests/restore_check.mjs（本物の Postgres）で確かめる。ここは、入れ忘れと入口だけ
describe('「データを保存する」のファイルから戻す', () => {
  it('保存する表は、全部、戻し方が決まっている', () => {
    expect(Object.keys(TABLES).sort()).toEqual(Object.keys(BACKUP_TABLES).sort())
  })
  it('つながる先は、かならず先に戻す', () => {
    const order = Object.keys(TABLES)
    for (const [t, how] of Object.entries(TABLES as Record<string, { optional?: Record<string, string>; needs?: Record<string, string> }>)) {
      for (const to of Object.values({ ...how.optional, ...how.needs })) if (order.includes(to)) expect(order.indexOf(to), `${t} → ${to}`).toBeLessThan(order.indexOf(t))
    }
  })
  const file = (more: object) => ({ app: 'LaRa 店主ノート', version: 1, ...more })
  it('ほかのファイル・知らない表・おかしな列の名前は、SQL を作らずに止まる', () => {
    expect(() => restoreSql([{ genres: [] }])).toThrow('保存する')
    expect(() => restoreSql([file({ shiranai: [{ id: 1 }] })])).toThrow('shiranai')
    expect(() => restoreSql([file({ genres: [{ id: '1', 'name) values (1); --': 1 }] })])).toThrow('列の名前')
  })
  it('--go を付けないと、最後にとりけす', () => {
    const sql: string = restoreSql([file({ genres: [{ id: '1', name: 'x' }] })])
    expect(sql).toContain('rollback;')
    expect(sql).not.toContain('commit;')
  })
  it('中身に SQL の囲みと同じ文字があっても、そこで切れない', () => {
    const sql: string = restoreSql([file({ clips: [{ id: '1', note: '$lara$ ; drop table x; $larax$' }] })])
    expect(sql).toContain('$laraxx$[{"id":"1"')
  })
})
