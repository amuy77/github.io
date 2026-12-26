import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BACKUP_TABLES, NOT_IN_BACKUP } from './backup'

/** データベースにある表の名前を、マイグレーションから集める */
function allTables(): string[] {
  const dir = 'supabase/migrations'
  const names = readdirSync(dir).flatMap((f) => [...readFileSync(`${dir}/${f}`, 'utf8').matchAll(/^create table (?:if not exists )?public\.(\w+)/gm)].map((m) => m[1]))
  return [...new Set(names)].sort()
}

describe('バックアップに入れる表', () => {
  it('どの表も「入れる」か「わけがあって入れない」のどちらかに書いてある（新しい表の足し忘れを見つける）', () => {
    expect([...Object.keys(BACKUP_TABLES), ...Object.keys(NOT_IN_BACKUP)].sort()).toEqual(allTables())
  })
  it('並びは、最後に 1 行に決まる列で終わる（1000 行ごとの読み取りで、とばしや重なりが出ない）', () => {
    for (const order of Object.values(BACKUP_TABLES)) expect(['id', 'user_id', 'shop_id']).toContain(order[order.length - 1])
  })
  it('お客さんの情報は入れない', () => {
    expect(Object.keys(BACKUP_TABLES).filter((t) => t.startsWith('club_'))).toEqual([])
  })
})
