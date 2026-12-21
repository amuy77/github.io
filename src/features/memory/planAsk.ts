import type { LaraMemoryRow } from '@/lib/supabase/database.types'
import { addDays, dateOf, today } from '@/lib/dates'

/**
 * LaRa のほうから「あれ、どうなった？」と聞く、やりかけのこと。
 * しつこくならないように、1 日 1 つまで・同じことは 7 日あけて・おぼえたその日は聞かない
 */
const KEY = 'lara.talk.planAsked'
const load = (): Record<string, string> => { try { const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? (v as Record<string, string>) : {} } catch { return {} } }

export function planToAsk(rows: LaraMemoryRow[], day = today(), asked = load()): LaraMemoryRow | null {
  if (Object.values(asked).includes(day)) return null
  const week = addDays(day, -7)
  // 古い順（待たせているものから）
  return [...rows].reverse().find((m) => m.kind === 'plan' && dateOf(m.created_at) < day && !(asked[m.id] > week)) ?? null
}

export function markPlanAsked(id: string, day = today()): void {
  const week = addDays(day, -7)
  // 7 日より前の印は要らないので捨てる
  const next = { ...Object.fromEntries(Object.entries(load()).filter(([, d]) => d > week)), [id]: day }
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* 覚えられなくても、また聞くだけ */ }
}
