import { phonesIn } from '../../../supabase/functions/_shared/laraRules'

/** LaRa の返事に電話の窓口が出てきたら、押すとすぐかけられるようにする */
export function PhoneLinks({ text }: { text: string }) {
  const phones = phonesIn(text)
  if (!phones.length) return null
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {phones.map((n) => <a key={n} href={`tel:${n.replaceAll('-', '')}`} aria-label={`${n} に電話する`} className="inline-flex min-h-11 items-center rounded-chip border border-green-600/40 bg-paper px-3 text-[14px] font-bold text-green-700">📞 {n}</a>)}
    </div>
  )
}
