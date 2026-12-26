import { useState } from 'react'
import { SettingsGroup } from '@/components/ui/Settings'
import { Toggle } from '@/components/ui/Toggle'
import { useToast } from '@/components/ui/Toast'
import { useKids } from './kids'
import { SHARE_NOTE, SHARE_TITLE, useSetTasteShare, useTasteShare } from './tasteShare'

/**
 * 設定の「お店の人に教える」。自分の分と、スマホのない子の分を、ひとりずつオン・オフできる（はじめは、全部オフ）。
 * データベースの更新の前・見本の会員証では、何も出さない
 */
export function TasteShareSection() {
  const toast = useToast()
  const share = useTasteShare()
  const kids = useKids()
  const set = useSetTasteShare()
  /** いま送っている行と、押した向き。押したらすぐスイッチを動かして、だめだったら元に戻す（送っている間は、2 回押しを止める） */
  const [busy, setBusy] = useState<{ key: string; on: boolean } | null>(null)
  if (!share) return null

  const flip = async (kidId: string | null, on: boolean, who: string) => {
    setBusy({ key: kidId ?? 'me', on })
    const ok = await set(kidId, on)
    setBusy(null)
    if (!ok) { toast('うまくいかなかったみたい。もう一度ためしてね。', 'error'); return }
    toast(on ? `${who}のよく食べるものを、お店の人に教えるね` : `${who}の分を、教えるのをやめたよ`, on ? 'success' : 'info')
  }
  const row = (key: string, title: string, on: boolean, kidId: string | null, who: string) => (
    <div key={key} className="flex min-h-[52px] items-center gap-3 px-4 py-1.5" data-testid="taste-share-row">
      <span className="min-w-0 flex-1 text-[16px] font-bold leading-snug [overflow-wrap:anywhere]">{title}</span>
      <Toggle checked={busy?.key === key ? busy.on : on} disabled={busy !== null} label={`${title}を、お店の人に教える`} onChange={(v) => void flip(kidId, v, who)} />
    </div>
  )

  return (
    <SettingsGroup title={SHARE_TITLE} footer={SHARE_NOTE}>
      {row('me', 'わたしのよく食べるもの', share.me, null, 'あなた')}
      {(kids ?? []).map((k) => row(k.id, `${k.name}のよく食べるもの`, share.kids.includes(k.id), k.id, k.name))}
    </SettingsGroup>
  )
}
