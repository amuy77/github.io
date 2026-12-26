import { useEffect, useState } from 'react'
import { PageHeader, LoadError, Skeleton } from '@/components/ui/Page'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { LOGO_FULL, MascotSays } from '@/components/mascot/Mascot'
import { useToast } from '@/components/ui/Toast'
import { Soft } from '@/components/ui/Soft'
import { paths } from '@/app/routes'
import { clubConfigured } from '@/club/config'
import { saveFile } from '@/lib/saveFile'
import { useMenuItems } from './api'
import { CARD_WORDS, cardFileName, cardUrl, makeCard, sheetSize, type CardSheet, type CardTarget } from './shopCard'

const SHEETS: { key: CardSheet; label: string }[] = [{ key: 'a6', label: 'A6（はがきくらい）に 1 枚' }, { key: 'a4', label: 'A4 に 4 枚' }]

/** お店に置くカード: メニュー（と、準備ができていれば会員証）を開く QR のカードを、印刷できる絵にする */
export function ShopCardPage() {
  const toast = useToast()
  const menu = useMenuItems()
  const [target, setTarget] = useState<CardTarget>('menu')
  const [sheet, setSheet] = useState<CardSheet>('a6')
  const [again, setAgain] = useState(0)
  const [made, setMade] = useState<{ key: string; blob?: Blob; src?: string } | null>(null)
  const key = `${target}-${sheet}-${again}`
  const url = cardUrl(target, window.location.origin, import.meta.env.BASE_URL)

  useEffect(() => {
    let live = true, src = ''
    makeCard(target, sheet, url, LOGO_FULL).then(
      (blob) => { if (live) { src = URL.createObjectURL(blob); setMade({ key, blob, src }) } },
      () => { if (live) setMade({ key }) },
    )
    return () => { live = false; if (src) URL.revokeObjectURL(src) }
  }, [target, sheet, url, key])

  const now = made?.key === key ? made : null
  const size = sheetSize(sheet)
  const empty = target === 'menu' && !!menu.data?.ready && !menu.data.rows.some((r) => r.visible)
  const save = async () => {
    if (!now?.blob) return
    if (await saveFile(now.blob, cardFileName(target, sheet)) === 'saved') toast('画像を保存したよ', 'success')
  }

  return (
    <div className="mx-auto w-full max-w-[640px]">
      <PageHeader title="お店に置くカード" back={paths.publicMenu} />
      <div className="flex flex-col gap-4">
        <MascotSays size={48}>印刷して、テーブルやレジに置いてね。スマホのカメラで読むと、{target === 'menu' ? 'メニュー' : '会員証'}が開くよ。</MascotSays>
        {/* 会員証は、LINE ログインの準備ができてから（置いても使えないカードを作らない） */}
        {clubConfigured && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="開くもの">
            <Chip active={target === 'menu'} className="h-11" onClick={() => setTarget('menu')}>メニュー</Chip>
            <Chip active={target === 'club'} className="h-11" onClick={() => setTarget('club')}>会員証</Chip>
          </div>
        )}
        <div className="flex flex-wrap gap-2" role="group" aria-label="大きさ">
          {SHEETS.map((s) => <Chip key={s.key} active={sheet === s.key} className="h-11" onClick={() => setSheet(s.key)}>{s.label}</Chip>)}
        </div>
        {empty && <Soft as="p" className="rounded-card border border-mustard-300 bg-mustard-300/30 px-3.5 py-2.5 text-[14px] font-bold leading-relaxed">まだ、お客さんに見せている品がないよ。置く前に、1 品は出しておいてね。</Soft>}
        {made && made.key === key && !made.src
          ? <LoadError onRetry={() => setAgain((n) => n + 1)} />
          : now?.src
            ? <img src={now.src} width={size.w} height={size.h} alt={`カードの見本。${CARD_WORDS[target].title}`} data-testid="shop-card" className="mx-auto h-auto w-full max-w-[340px] rounded-[10px] border border-line shadow-card" />
            : <Skeleton className="mx-auto aspect-[1240/1748] w-full max-w-[340px]" />}
        <Button full disabled={!now?.blob} onClick={() => void save()}>画像を保存する</Button>
        <Soft as="p" className="text-[14px] leading-relaxed text-muted">家のプリンターや、コンビニのプリントで刷れるよ。刷ったら、置く前に自分のスマホで読んでみてね。</Soft>
      </div>
    </div>
  )
}
