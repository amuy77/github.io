import { getCharacter } from '@/characters'
import { Sheet } from '@/components/ui/Sheet'
import { cx } from '@/lib/cx'
import { BUDDIES, type BuddyId } from './buddy'

/** 自己紹介（本人の言葉で、ひとこと。区切りのいいところで折り返す） */
const HELLO: Record<BuddyId, readonly string[]> = {
  lara: ['ララだよ。', 'おやつ、すき'],
  luru: ['おれ、LuRu！', 'かけっこせん？'],
}
/** 選ぶと、どうなるか（選ばなかった子のことも、先に言う）。文の切れ目で折り返す */
const NOTE = ['えらんだ子が、お店にいるよ。', 'えらばなかった子も、あそびに来るよ。']
export function BuddyNote({ more }: { more?: string }) {
  return <>{[...NOTE, ...(more ? [more] : [])].map((t) => <span key={t} className="inline-block">{t}</span>)}</>
}

/** LaRa か LuRu を選ぶ、2 枚のカード。value: いまお店にいる子（はじめて聞くときは null） */
export function BuddyCards({ value, onPick }: { value: BuddyId | null; onPick: (id: BuddyId) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3" role="group" aria-label="なかよしの友だち">
      {BUDDIES.map((id) => {
        const c = getCharacter(id), on = value === id
        return (
          <button key={id} type="button" aria-pressed={on} data-testid={`club-buddy-${id}`} onClick={() => onPick(id)}
            className={cx('flex min-h-11 flex-col items-center gap-1 rounded-card border-2 px-2 py-4 text-center', on ? 'border-green-600 bg-green-600/5' : 'border-line bg-paper')}>
            <img src={c.image} alt="" className="size-24 object-contain" />
            <span className="font-display text-[20px] font-extrabold">{c.name}</span>
            <span className="text-[14px] leading-snug text-espresso-700">{HELLO[id].map((t) => <span key={t} className="inline-block">{t}</span>)}</span>
          </button>
        )
      })}
    </div>
  )
}

/** はじめてお店に入ったときに、1 回だけ聞く。選ばずに閉じてもいい（LaRa のまま。設定で選べる） */
export function BuddySheet({ open, onPick, onLater, onClosed }: { open: boolean; onPick: (id: BuddyId) => void; onLater: () => void; onClosed?: () => void }) {
  return (
    <Sheet open={open} onClose={onLater} onClosed={onClosed} title="どっちと、なかよくなる？">
      <div className="flex flex-col gap-4" data-testid="club-buddy-ask">
        <BuddyCards value={null} onPick={onPick} />
        <p className="text-[14px] leading-relaxed text-muted"><BuddyNote more="あとから、設定でかえられるよ。" /></p>
      </div>
    </Sheet>
  )
}
