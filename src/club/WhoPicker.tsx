import { Chip } from '@/components/ui/Chip'
import { useClubMember } from './api'
import { nameOf } from './family'
import { usePlayer } from './kids'

/**
 * 「いま遊んでいるのは、だれ？」。スマホのない子がいるときだけ出る（いなければ、何も出さない・何も聞かない）。
 * 選ぶと、LaRa がその名前で呼んで、メニュー図鑑の「食べたよ」がその人の分になる。選ばなくても、今まで通り遊べる
 */
export function WhoPicker({ title }: { title: string }) {
  const me = useClubMember().data
  const { kids, kid, choose } = usePlayer()
  if (!me || kids.length === 0) return null
  return (
    <section aria-label={title} data-testid="club-who" className="flex flex-col gap-2">
      <h2 className="px-1 text-[14px] font-bold text-espresso-700">{title}</h2>
      <div className="flex flex-wrap gap-2">
        <Chip active={!kid} onClick={() => choose(null)} className="h-11 max-w-full px-4 text-[16px]"><span className="truncate">{nameOf(me)}</span></Chip>
        {kids.map((k) => (
          <Chip key={k.id} active={kid?.id === k.id} onClick={() => choose(k.id)} className="h-11 max-w-full px-4 text-[16px]"><span className="truncate">{k.name}</span></Chip>
        ))}
      </div>
    </section>
  )
}
