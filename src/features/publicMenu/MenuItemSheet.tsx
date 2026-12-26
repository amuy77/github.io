import { useEffect, useRef, useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { Button } from '@/components/ui/Button'
import { Chip } from '@/components/ui/Chip'
import { Input, Textarea } from '@/components/ui/Field'
import { Toggle } from '@/components/ui/Toggle'
import { ImageThumb } from '@/components/ui/ImageThumb'
import { IconTrash } from '@/components/ui/icons'
import { useToast } from '@/components/ui/Toast'
import { Soft } from '@/components/ui/Soft'
import { photoUrl } from '@/lib/images/upload'
import type { Allergen, MenuItemRow, MenuSection, RecipeRow } from '@/lib/supabase/database.types'
import { useMenuItemMutations, type MenuItemDraft } from './api'
import { ALLERGEN_COUNT, allergenHint, ALLERGENS, BLURB_MAX, guessAllergens, guessSection, MENU_SECTIONS, NAME_MAX, needsRecheck, nextSort, sameAllergens, sortAllergens, startAllergens } from './menu'
import { MenuItemCard } from './MenuItemCard'

/**
 * 「お客さんのメニュー」に出す・直すシート。下に「お客さんには、こう見えるよ」をそのまま出す。
 * recipe: もとのレシピ（もう 1 人のオーナーのレシピは読めないので null のことがある。そのときは材料からの手がかりと、写真の入れ替えは出さない）
 * own: 自分のレシピか（自分のレシピなら、値段をレシピにもそろえる）
 * swap: 出している品を、このレシピ（同じ料理のべつの版）に替える。item は forOtherVersion で作ったもの
 */
export function MenuItemSheet({ open, onClose, recipe, recipeId, item, items, shopId, genreName, own, onRemove, swap = false }: {
  open: boolean; onClose: () => void; recipe: RecipeRow | null; recipeId: string; item: MenuItemRow | null; items: MenuItemRow[]; shopId: string; genreName?: string; own: boolean; swap?: boolean
  /** 出している品を、お客さんのメニューから外す（レシピは残る） */
  onRemove?: () => void
}) {
  return (
    <Sheet open={open} onClose={onClose} title={swap ? 'この版に替える' : item ? 'お客さんのメニューを直す' : 'お客さんのメニューに出す'} tall>
      {/* 開くたびに、そのときの品・レシピから作り直す */}
      {open && <SheetBody onClose={onClose} recipe={recipe} recipeId={recipeId} item={item} items={items} shopId={shopId} genreName={genreName} own={own} onRemove={onRemove} swap={swap} />}
    </Sheet>
  )
}

function SheetBody({ onClose, recipe, recipeId, item, items, shopId, genreName, own, onRemove, swap }: {
  onClose: () => void; recipe: RecipeRow | null; recipeId: string; item: MenuItemRow | null; items: MenuItemRow[]; shopId: string; genreName?: string; own: boolean; onRemove?: () => void; swap: boolean
}) {
  const toast = useToast()
  const { save } = useMenuItemMutations()
  const [guessed] = useState<Allergen[]>(() => (recipe ? guessAllergens(recipe.ingredients) : []))
  const [name, setName] = useState(() => item?.name ?? (recipe?.title ?? '').slice(0, NAME_MAX))
  const [section, setSection] = useState<MenuSection>(() => item?.section ?? guessSection(recipe?.title ?? '', genreName))
  const startPrice = swap ? recipe?.price ?? item?.price ?? null : item ? item.price : recipe?.price ?? null
  const [price, setPrice] = useState(() => (startPrice == null ? '' : String(startPrice)))
  const [blurb, setBlurb] = useState(() => item?.blurb ?? '')
  // 写真: 直すときは今の通り。新しく出すときは、レシピに写真があれば出す（下の見え方で確かめられる）
  const photoSrc = recipe?.hero_image ?? item?.photo ?? null
  const [showPhoto, setShowPhoto] = useState(() => (item ? !!item.photo : !!recipe?.hero_image))
  const [allergens, setAllergens] = useState<Allergen[]>(() => startAllergens(item, guessed))
  // 特定原材料を全部確かめたか。確かめるまでは、お客さんには「お店の人に聞いてね」と出す（「使っていない」と言い切らない）
  const [checked, setChecked] = useState(() => item?.allergens != null)
  const [visible, setVisible] = useState(() => item?.visible ?? true)
  // 確かめ直しで開いたときは、アレルギーの欄から見せる（いちばん上の名前には、キーボードを出さない）
  const allergyRef = useRef<HTMLElement>(null)
  const [recheck] = useState(() => swap || (!!item && needsRecheck(item)))
  useEffect(() => {
    if (!recheck) return
    allergyRef.current?.focus({ preventScroll: true })
    allergyRef.current?.scrollIntoView({ block: 'start' })
  }, [recheck])

  const priceNum = price === '' ? null : Number(price)
  const draft: MenuItemDraft = {
    shop_id: item?.shop_id ?? shopId,
    recipe_id: recipeId,
    name: name.trim(),
    blurb: blurb.trim(),
    price: priceNum,
    section,
    allergens: checked ? sortAllergens(allergens) : null,
    photo: showPhoto ? photoSrc : null,
    visible,
    sort: item && item.section === section ? item.sort : nextSort(items.filter((i) => i.id !== item?.id), section),
  }
  const nameOk = draft.name.length > 0 && draft.name.length <= NAME_MAX
  const priceOk = priceNum == null || (Number.isInteger(priceNum) && priceNum >= 0 && priceNum <= 100000)
  const ok = nameOk && priceOk && blurb.length <= BLURB_MAX
  const unchanged = !!item && !swap && draft.name === item.name && draft.blurb === item.blurb && draft.price === item.price && draft.section === item.section
    && sameAllergens(draft.allergens, item.allergens) && (draft.photo?.path ?? null) === (item.photo?.path ?? null) && draft.visible === item.visible
  const toggle = (k: Allergen) => setAllergens((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]))

  const submit = () => {
    if (!ok) return
    const priceChanged = own && recipe && draft.price !== (recipe.price ?? null)
    const recipePrice = priceChanged ? { recipeId, price: draft.price } : undefined
    // アレルギーに触っていないときは、送らない。開いているあいだにレシピの材料がふえて「確かめた」がはずれていたら、値段を直しただけで、古い印のまま確かめ直したことになってしまう
    const { allergens: marks, ...rest } = draft
    const changes = item ? { id: item.id, draft: !swap && sameAllergens(marks, item.allergens) ? rest : draft } : { draft }
    save.mutate({ ...changes, recipePrice }, {
      onSuccess: () => { toast(swap ? 'お客さんのメニューを、この版に替えたよ' : item ? 'メニューを直したよ' : 'お客さんのメニューに出したよ', 'success'); onClose() },
    })
  }

  return (
    <div className="flex flex-col gap-5 pb-2">
      <Input label="名前（お客さんに見える名前）" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)}
        hint={nameOk ? `レシピの名前とは別だよ（${NAME_MAX} 文字まで）` : '名前を入れてね'} />

      <div className="flex flex-col gap-1.5">
        <p className="text-[13px] font-bold text-espresso-700">分け方</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="分け方">
          {MENU_SECTIONS.map((s) => <Chip key={s.key} active={section === s.key} className="h-11" onClick={() => setSection(s.key)}>{s.label}</Chip>)}
        </div>
      </div>

      <Input label="値段（税込・円）" inputMode="numeric" placeholder="680" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
        hint={!priceOk ? '100,000 円までで入れてね' : own && recipe ? 'レシピの値段も、同じになるよ' : '空のままなら、値段は出さないよ'} />

      <Textarea label="ひとこと" value={blurb} maxLength={BLURB_MAX} placeholder="例: 宮崎の日向夏をしぼった、さっぱりレモネード" onChange={(e) => setBlurb(e.target.value)}
        hint={`${blurb.length} / ${BLURB_MAX} 文字`} className="min-h-20" />

      {photoSrc && (
        <div className="flex items-center gap-3">
          <ImageThumb src={photoUrl(photoSrc, 'thumb')} className="size-14 shrink-0 rounded-[10px]" />
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-bold">写真を出す</p>
            <Soft as="p" className="text-[14px] text-muted">{showPhoto ? 'レシピの写真を、お客さんに見せるよ' : '写真なしで出すよ'}</Soft>
          </div>
          <Toggle checked={showPhoto} onChange={setShowPhoto} label="写真を出す" />
        </div>
      )}

      <section ref={allergyRef} tabIndex={-1} className="flex scroll-mt-3 flex-col gap-2.5 rounded-card border border-line bg-oat-50 p-3.5 outline-none" aria-label="アレルギー">
        <Soft as="p" className="text-[16px] font-bold">アレルギー（特定原材料 {ALLERGEN_COUNT}）</Soft>
        <p className="text-[14px] leading-relaxed text-muted" data-testid="allergen-hint">{allergenHint(item, guessed, !!recipe && recipe.ingredients.length > 0, swap)}</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="使っているもの">
          {ALLERGENS.map((a) => <Chip key={a.key} active={allergens.includes(a.key)} className="h-11" onClick={() => toggle(a.key)}>{a.label}</Chip>)}
        </div>
        <div className="flex items-center gap-3 border-t border-dashed border-line pt-2.5">
          <div className="min-w-0 flex-1">
            <p className="text-[16px] font-bold">{ALLERGEN_COUNT}を確かめた</p>
            <Soft as="p" className="text-[14px] text-muted">{checked ? 'この印のとおり、お客さんに見せるよ' : 'まだ確かめていないので「お店の人に聞いてね」と出すよ'}</Soft>
          </div>
          <Toggle checked={checked} onChange={setChecked} label={`${ALLERGEN_COUNT}を確かめた`} />
        </div>
      </section>

      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-bold">お客さんに見せる</p>
          <Soft as="p" className="text-[14px] text-muted">{visible ? 'LaRa Club のメニューに出るよ' : 'いまは休み（お客さんには見えないよ）'}</Soft>
        </div>
        <Toggle checked={visible} onChange={setVisible} label="お客さんに見せる" />
      </div>

      <div className="flex flex-col gap-2">
        <Soft as="p" className="text-[16px] font-bold">お客さんには、こう見えるよ</Soft>
        {visible
          ? <MenuItemCard item={{ ...draft, name: draft.name || '（名前）' }} />
          : <Soft as="p" className="rounded-card border border-dashed border-line px-4 py-3 text-[14px] text-muted">いまは休みなので、お客さんのメニューには出ないよ</Soft>}
      </div>

      {item && onRemove && (
        <Button variant="ghost" size="sm" icon={<IconTrash size={16} />} className="self-start text-brick-500" onClick={onRemove}>お客さんのメニューから削除する</Button>
      )}

      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 flex items-center gap-3 border-t border-line bg-paper px-4 pb-[calc(12px+var(--safe-bottom))] pt-3 md:pb-3">
        <Button variant="ghost" onClick={onClose}>やめる</Button>
        <span className="flex-1" />
        {unchanged
          ? <Button variant="secondary" onClick={onClose}>変更なし</Button>
          : <Button onClick={submit} loading={save.isPending} disabled={!ok}>保存する</Button>}
      </div>
    </div>
  )
}
