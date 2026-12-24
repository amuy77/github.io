import type { ReactNode } from 'react'
import { ImageThumb } from '@/components/ui/ImageThumb'
import { publicPhotoUrl } from '@/lib/supabase/client'
import { cx } from '@/lib/cx'
import type { PublicMenuItem } from '@/lib/supabase/database.types'
import { allergenLine, MENU_SECTIONS, priceLabel } from './menu'

type CardItem = Pick<PublicMenuItem, 'name' | 'blurb' | 'price' | 'section' | 'allergens' | 'photo'>

/**
 * お客さんに見せるメニューの 1 品（LaRa Club の「メニュー」と、お店側の「お客さんにはこう見えるよ」で同じ見た目）。
 * 写真は、お店が「出す」と決めた品だけ。アレルギーは、確かめていない品は「お店の人に聞いてね」
 * action: カードの下に置くボタン（会員の「食べたよ」）
 */
export function MenuItemCard({ item, className, action }: { item: CardItem; className?: string; action?: ReactNode }) {
  const allergy = allergenLine(item.allergens)
  const price = priceLabel(item.price)
  const photo = item.photo ? publicPhotoUrl(item.photo.thumb_path || item.photo.path) : null
  const emoji = MENU_SECTIONS.find((s) => s.key === item.section)?.emoji
  return (
    <article className={cx('flex gap-3 rounded-card border border-line bg-paper p-3 shadow-card', className)} data-testid="menu-item">
      {photo && <ImageThumb src={photo} alt={item.name} emoji={emoji} className="size-24 shrink-0 rounded-[12px]" />}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-baseline gap-2">
          <h3 className="min-w-0 flex-1 text-[16px] font-bold leading-snug" data-testid="menu-item-name">{item.name}</h3>
          {price && <p className="shrink-0 font-display text-[16px] font-extrabold tabular-nums" data-testid="menu-item-price">{price}</p>}
        </div>
        {item.blurb && <p className="text-[14px] leading-relaxed text-espresso-700">{item.blurb}</p>}
        <p className={cx('mt-auto pt-1 text-[14px] leading-snug', allergy.kind === 'some' ? 'font-bold text-espresso-900' : 'text-muted')} data-testid="menu-item-allergy">{allergy.text}</p>
        {action && <div className="flex justify-end pt-1">{action}</div>}
      </div>
    </article>
  )
}
