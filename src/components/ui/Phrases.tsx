/**
 * 文を、かたまり（| で区切る）ごとに折り返す。日本語はどこででも折れるので、せまい画面で「見 / る」「まわせ / るよ」のように
 * 1〜2 文字だけ下の行に落ちるのを防ぐ。かたまりの中では折れないので、1 つは短く（8 文字くらいまで）。
 * 並びは inline のまま（読み上げの文は、変わらない）
 */
export function Phrases({ text }: { text: string }) {
  return <>{text.split('|').map((t, i) => <span key={i} className="whitespace-nowrap">{t}</span>)}</>
}
