import { useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fishById } from '@/features/home/fishing'
import { fetchPublicMenu, PUBLIC_MENU_KEY } from '@/features/publicMenu/api'
import type { FillNames } from './friendWords'

export type Thing = { id: string; name: string }
export const NOTHING: Thing[] = []

/**
 * 伝言の 〇〇 に入るもの: お店のメニューと、つり図鑑。名前は、この端末が持っているものから出す（サーバーには番号だけ）。
 * enabled: 伝言があるとき・言葉を選ぶときだけ、メニューを読む
 */
export function useNoteThings(enabled: boolean): { menu: Thing[]; names: FillNames } {
  const q = useQuery({ queryKey: PUBLIC_MENU_KEY, queryFn: fetchPublicMenu, staleTime: 5 * 60_000, enabled })
  const menu: Thing[] = q.data?.items ?? NOTHING
  const names = useCallback<FillNames>((kind, id) => (kind === 'menu' ? menu.find((i) => i.id === id)?.name : fishById(id)?.name) ?? null, [menu])
  return { menu, names }
}
