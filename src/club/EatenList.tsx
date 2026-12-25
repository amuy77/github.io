import { useState } from 'react'
import { MascotSays } from '@/components/mascot/Mascot'
import { ImageThumb } from '@/components/ui/ImageThumb'
import { Sheet } from '@/components/ui/Sheet'
import { useToast } from '@/components/ui/Toast'
import { MENU_SECTIONS } from '@/features/publicMenu/menu'
import { publicPhotoUrl } from '@/lib/supabase/client'
import type { PublicMenuItem } from '@/lib/supabase/database.types'
import { usePlaySync } from './playSyncContext'
import { eatenList, findingOfDay, findings, forget, SHOP_SEES, type MenuBook } from './menuBook'
import { SHARED_SEES } from './tasteShare'
import { Soft } from '@/components/ui/Soft'

const md = (day: string) => `${Number(day.slice(0, 4))} 年 ${Number(day.slice(5, 7))} 月 ${Number(day.slice(8, 10))} 日`
/** 前の日を、シートにいくつまで並べるか */
const SHOWN = 10

/**
 * メニュー図鑑の「食べたもの」。集めた品だけを並べる（まだの品の数や、のこりは出さない）。
 * 写真は、いまもメニューにある品だけ。下げた品は、分け方の絵文字と名前で残る
 * whose: スマホのない子の分を見ているときの、その子の呼び名（家族には見える）
 * shared: このノートの持ち主の分を「お店の人に教える」にしている（下の言葉が変わる）
 */
export function EatenList({ book, save, items, day, whose, shared = false }: { book: MenuBook; save: (b: MenuBook) => void; items: readonly PublicMenuItem[]; day: string; whose?: string; shared?: boolean }) {
  const toast = useToast()
  const { saved } = usePlaySync()
  const [open, setOpen] = useState<string | null>(null)
  const list = eatenList(book)
  const found = findingOfDay(findings(book, day), day)
  const picked = list.find((e) => e.id === open)
  const photoOf = (id: string) => { const p = items.find((i) => i.id === id)?.photo; return p ? publicPhotoUrl(p.thumb_path || p.path) : null }
  const emojiOf = (section: string) => MENU_SECTIONS.find((s) => s.key === section)?.emoji

  if (!list.length) return <MascotSays size={56}><span data-testid="club-ate-empty">{whose ? `${whose}のは、まだ、からっぽだよ。` : 'まだ、からっぽだよ。'}食べたものの「食べたよ」を押すと、ここに集まるよ。</span></MascotSays>
  return (
    <>
      <MascotSays mood="happy" size={56}><span data-testid="club-ate-says">{found ? found.say.map((s) => <span key={s} className="inline-block">{s}。</span>) : 'おいしかったもの、おぼえてるよ。'}</span></MascotSays>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" data-testid="club-ate">
        {list.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => setOpen(e.id)} className="flex h-full w-full flex-col overflow-hidden rounded-card border border-line bg-paper text-left shadow-card">
              <ImageThumb src={photoOf(e.id)} emoji={emojiOf(e.section)} className="h-24 w-full" />
              <span className="flex flex-1 flex-col gap-0.5 px-3 py-2">
                <span className="text-[16px] font-bold leading-snug">{e.name}</span>
                <span className="mt-auto text-[14px] tabular-nums text-muted">{e.days.length} 回</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <Soft as="p" className="px-1 text-[14px] leading-relaxed text-muted" data-testid="club-ate-note">
        {whose ? `ここは、${whose}のノートだよ。家族には見えるよ。${shared ? SHARED_SEES : SHOP_SEES}` : `${shared ? 'ここは、あなたのノートだよ。' : 'ここは、あなただけのノートだよ。'}${shared ? SHARED_SEES : SHOP_SEES}${saved ? 'スマホを替えても、ちゃんと残るよ。' : ''}`}
      </Soft>
      <Sheet open={!!picked} onClose={() => setOpen(null)} title={picked?.name ?? ''}>
        {picked && (
          <div className="flex flex-col gap-4" data-testid="club-ate-item">
            <dl className="flex flex-col gap-1 text-[16px]">
              <div className="flex justify-between gap-3"><dt className="text-muted">はじめての日</dt><dd className="font-bold tabular-nums">{md(picked.days[0])}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">これまでに</dt><dd className="font-bold tabular-nums">{picked.days.length} 回</dd></div>
            </dl>
            {picked.days.length > 1 && (
              <ul className="flex flex-wrap gap-2" aria-label="さいきんの日">
                {picked.days.slice(-SHOWN).reverse().map((d) => <li key={d} className="rounded-chip bg-oat-100 px-3 py-1 text-[14px] tabular-nums">{Number(d.slice(5, 7))}/{Number(d.slice(8, 10))}</li>)}
              </ul>
            )}
            <button type="button" className="min-h-11 self-start text-[16px] font-bold text-brick-500" onClick={() => {
              const was = book
              save(forget(book, picked.id)); setOpen(null)
              toast(`「${picked.name}」を消したよ`, 'info', { action: { label: '元に戻す', onClick: () => save(was) } })
            }}>削除する</button>
          </div>
        )}
      </Sheet>
    </>
  )
}
