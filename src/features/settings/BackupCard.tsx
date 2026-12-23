import { useState } from 'react'
import { useToast } from '@/components/ui/Toast'
import { SettingsRow } from '@/components/ui/Settings'
import { friendlyError } from '@/lib/errors'
import { relativeDay } from '@/lib/dates'
import { saveFile } from '@/lib/saveFile'
import { buildBackup, lastBackup, rememberBackup } from './backup'

/** 設定の「データを保存する」。ネタ帳・レシピ・記録・お客さんのメニューなどを 1 つのファイルにして手元に保存する（写真は含まない） */
export function BackupRow() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState(lastBackup)
  const run = async () => {
    setBusy(true)
    try {
      const { filename, json } = await buildBackup()
      // スマホは「共有」から、置き場所（ファイル・ドライブ・LINE など）をえらぶ。やめたときは、保存したことにしない
      if (await saveFile(new Blob([json], { type: 'application/json' }), filename) === 'cancel') return
      setLast(rememberBackup())
      toast('データを保存したよ', 'success')
    } catch (e) { toast(friendlyError(e, '保存できませんでした'), 'error') } finally { setBusy(false) }
  }
  return (
    <SettingsRow icon="💾" title="データを保存する" sub={last ? `前に保存したのは ${relativeDay(last)}` : 'まだ保存したことがないよ'}
      trailing={<button type="button" disabled={busy} onClick={() => void run()} className="h-11 shrink-0 rounded-chip border border-line bg-paper px-4 text-[14px] font-bold disabled:opacity-50">{busy ? '保存中…' : '保存する'}</button>} />
  )
}
