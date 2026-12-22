import { useState } from 'react'
import { Card } from '@/components/ui/Card'
import { Tag } from '@/components/ui/Chip'
import { ImageThumb } from '@/components/ui/ImageThumb'
import { IconLink } from '@/components/ui/icons'
import { photoUrl } from '@/lib/images/upload'
import type { ClipRow } from '@/lib/supabase/database.types'
import { useGenreOf } from '@/features/genres/hooks'
import { cx } from '@/lib/cx'
import { ClipPurposeBadge } from './purpose'

// ネタの中身。自分のネタの画面と、ほかの人のを見るだけの画面で使う

/** 写真（押すと大きく） */
export function ClipPhotos({ clip: c }: { clip: ClipRow }) {
  const [lightbox, setLightbox] = useState<string | null>(null)
  if (!c.images.length) return null
  return (
    <>
      <div className={cx('grid gap-2', c.images.length === 1 ? 'grid-cols-1' : 'grid-cols-2')}>
        {c.images.map((im) => (
          <button key={im.path} type="button" onClick={() => setLightbox(photoUrl(im, 'full'))} className="overflow-hidden rounded-card border border-line">
            <ImageThumb src={photoUrl(im, c.images.length === 1 ? 'full' : 'thumb')} className={c.images.length === 1 ? 'aspect-[4/3]' : 'aspect-square'} fit={c.images.length === 1 ? 'contain' : 'cover'} />
          </button>
        ))}
      </div>
      {lightbox && (
        <button type="button" className="fixed inset-0 z-[80] grid place-items-center bg-espresso-900/90 p-4" onClick={() => setLightbox(null)} aria-label="閉じる">
          <img src={lightbox} alt="" className="max-h-full max-w-full rounded-card object-contain" />
        </button>
      )}
    </>
  )
}

/** メモ・お店・タグ・リンク */
export function ClipNote({ clip: c }: { clip: ClipRow }) {
  const cat = useGenreOf()(c.genre_id)
  if (c.type === 'idea') return <div className="rounded-[6px] border border-mustard-300 bg-[#FFF2C2] p-5 text-[15px] font-bold leading-relaxed whitespace-pre-wrap">{c.note}</div>
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2"><ClipPurposeBadge value={c.purpose} className="px-2.5 py-1 text-[12px]" />{cat.id && <Tag>{cat.emoji} {cat.label}</Tag>}{c.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div>
      {c.shop_name && <p className="text-sm"><span className="text-muted">お店:</span> <b>{c.shop_name}</b></p>}
      {c.note && <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{c.note}</p>}
      {c.url && (
        <a href={/^https?:\/\//i.test(c.url) ? c.url : undefined} target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-[10px] border border-line bg-oat-50 p-3">
          {c.preview?.image ? <ImageThumb src={c.preview.image} className="size-14 shrink-0 rounded-[8px]" /> : <span className="grid size-14 shrink-0 place-items-center rounded-[8px] bg-oat-100 text-muted"><IconLink /></span>}
          <div className="min-w-0"><p className="line-clamp-2 text-[13px] font-bold">{c.preview?.title ?? 'リンクを開く'}</p><p className="truncate text-[11px] text-muted">{c.url}</p></div>
        </a>
      )}
    </Card>
  )
}
