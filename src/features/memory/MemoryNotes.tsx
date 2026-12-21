import { useMemoryActions, KIND_SCOPE, type MemoryNote } from './api'

const HEAD = { add: 'おぼえたよ', fix: 'おぼえなおしたよ', drop: 'わすれたよ' } as const

/** 返事の下の「おぼえたよ」。何をおぼえたか、だれに見えるかをその場で見せて、ちがっていたら 1 回で元に戻せる */
export function MemoryNotes({ notes, onUndone }: { notes: MemoryNote[]; onUndone: (id: string) => void }) {
  const { undo } = useMemoryActions()
  if (!notes.length) return null
  return (
    <ul className="mt-2 flex flex-col gap-1.5" aria-label="おぼえたこと">
      {notes.map((n) => (
        <li key={n.op + n.id} className="flex items-center gap-2 rounded-[10px] bg-mustard-300/25 py-1 pl-3 pr-1 text-[14px] leading-snug text-espresso-900">
          {n.undone ? <span className="flex min-h-11 items-center text-muted">元に戻したよ</span> : (
            <>
              <span className="min-w-0 flex-1 py-1.5"><b>{HEAD[n.op]}</b>「{n.text}」<span className="text-muted">（{KIND_SCOPE[n.kind]}）</span></span>
              <button type="button" disabled={undo.isPending} onClick={() => undo.mutate(n, { onSuccess: () => onUndone(n.id) })} className="min-h-11 shrink-0 rounded-chip px-3 font-bold text-green-700 underline underline-offset-2">元に戻す</button>
            </>
          )}
        </li>
      ))}
    </ul>
  )
}
