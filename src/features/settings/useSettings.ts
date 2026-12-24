import { useSyncExternalStore } from 'react'
import { outfitId, type OutfitPref } from '@/features/home/shop3d/outfit'
import type { CharacterId, VisitFreq } from '@/characters'

export interface Settings {
  home3d: boolean
  /** LaRa の服: おまかせ（日替わり）か、outfit.ts の一覧のどれかに固定 */
  outfit: OutfitPref
  /** 友達（LuRu など）が遊びに来る頻度。書いていない友達は「ときどき」 */
  friends: Partial<Record<CharacterId, VisitFreq>>
  /** ★をくわしく（ネタ・お店は 5 段階、レシピは 3 段階の言葉）。オフなら全部「いまいち／ふつう／また食べたい」 */
  ratingDetail: boolean
  /** 音（波・足音・LaRa の声・ウクレレ）。iPhone は消音スイッチにも従う */
  sound: boolean
  /** 宮崎の本物の天気を、お店の世界に映す（オフならいつも晴れ） */
  weather: boolean
  /** お客さんの LaRa を試すとき: この日は「お店に来た日」として話す（話せる回数が増える） */
  visitDay: string | null
  /** お客さんの LaRa を試すとき: 返事の下に、どこから来た返事かを小さく出す */
  showVia: boolean
}
const KEY = 'lara.settings'
const DEFAULTS: Settings = { home3d: true, outfit: 'auto', friends: {}, ratingDetail: false, sound: true, weather: true, visitDay: null, showVia: false }
const listeners = new Set<() => void>()
let cache: Settings | null = null

function read(): Settings {
  if (cache) return cache
  try { cache = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) } } catch { cache = { ...DEFAULTS } }
  cache.outfit = outfitId(cache.outfit) as OutfitPref
  return cache
}

export function updateSettings(patch: Partial<Settings>) {
  cache = { ...read(), ...patch }
  try { localStorage.setItem(KEY, JSON.stringify(cache)) } catch { /* private mode */ }
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb) } }
/** React の外（音のエンジンなど）から、今の設定を読む・変わったら知らせてもらう */
export const getSettings = read
export const subscribeSettings = subscribe

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, read, read)
}
