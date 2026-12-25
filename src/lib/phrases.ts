/**
 * 日本語を「文節」（ことばのまとまり）に分ける。せまい画面で、「見え／るよ」「いっぱいだ／よ」のように、言葉の途中で折れないようにするため。
 * ブラウザに入っている単語の区切り（Intl.Segmenter）に、「助詞やしっぽの言葉は、前の言葉にくっつける」決まりを足したもの。辞書は持たない。
 * まよったら、くっつけておく（長いまとまりは、幅に入らないときだけブラウザが折る）。古いブラウザでは、分けずにそのまま返す
 */
const HIRA = /^[ぁ-んー〜]+$/
const HEAD = /^[ァ-ヴ一-龠々A-Za-z0-9０-９「『（(]/
const OPEN = /[「『（(]$/
const STOP = /[、。！？!?」』）)…・ \n]$/
const ZWSP = '\u200b', NBSP = '\u00a0'
const CLOSE = /^[、。，．！？!?」』）)…・〜ー:：／/%％\s\u00a0]/
const PARTICLES = new Set('は が を に で と も の へ て から まで より だけ しか ので のに けど でも では には とは にも へは への での との をも ても ながら たり なら ば ほど くらい ぐらい など ずつ こそ さえ とか って'.split(' '))
/** 前の言葉のしっぽ。ここの前では折らない */
const TAILS = new Set(('は が を に で と も の へ や し て から まで より だけ しか ので のに けど でも では には とは にも へは への での との をも ても ながら たり なら ば ほど くらい ぐらい など ずつ こそ さえ とか って '
  + 'よ ね わ ぞ さ か な ねぇ ねえ よね だ です ます まし ませ た れ れる られ られる せ せる させ させる ない なく なかっ なきゃ たい たく たら だら だっ だった でし でした しょ でしょ でしょう だろ だろう う よう した したら して てる でる てた でた てて とく とい ちゃ ちゃう ちゃっ そう らしい みたい じゃ じゃん かも かな かしら もん もの こと っけ っちゃ やね やろ やじ じ '
  + 'い る く き え さん くん ちゃん たち する しま しまう いる いた いて いない くる くれる くれた ください みて みる みた みよう おく おいて ある あった ん っ ゃ ゅ ょ ぁ ぇ ぃ ぉ ー 〜').split(' '))

let seg: Intl.Segmenter | null | undefined
const cache = new Map<string, string[]>()

export function phrases(text: string): string[] {
  const hit = cache.get(text)
  if (hit) return hit
  if (seg === undefined) seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('ja', { granularity: 'word' }) : null
  if (!seg) return [text]
  const out: string[] = []
  let cur = '', prev = ''
  for (const { segment: w } of seg.segment(text)) {
    if (cur && breaks(cur, prev, w)) { out.push(cur); cur = '' }
    cur += w; prev = w
  }
  if (cur) out.push(cur)
  if (cache.size > 2000) cache.clear()
  cache.set(text, out)
  return out
}

/** ここまで（cur。さいごの単語は prev）と、次の単語（w）のあいだで、折ってよいか */
function breaks(cur: string, prev: string, w: string): boolean {
  if (CLOSE.test(w) || OPEN.test(prev) || prev === NBSP || /^[っゃゅょぁぃぅぇぉんー〜]/.test(w)) return false
  // 「9 月」「LaRa の」は、空きがあっても離さない
  if (/[0-9０-９] $/.test(cur) || (/[A-Za-z] $/.test(cur) && HIRA.test(w))) return false
  if (STOP.test(prev)) return true
  if (HEAD.test(w)) {
    if (prev === 'お' || prev === 'ご' || w === '方') return false
    // 漢字どうし・カタカナどうし・数とそのうしろ（2まい・480円・スマ＋ホ）は、ひとつの言葉
    if (/[一-龠々]$/.test(prev) && /^[一-龠々]/.test(w)) return false
    if (/[ァ-ヴー]$/.test(prev) && /^[ァ-ヴ]/.test(w)) return false
    if (/[!-~０-９：]$/.test(prev)) return false
    // ひらがな 1 文字だけで始まったまとまり（「て｜げ」のような切れはし）には、くっつける
    return !(cur === prev && prev.length === 1 && HIRA.test(prev))
  }
  // ひらがなの言葉は、助詞のあとに来たときだけ、新しいまとまりにする
  return HIRA.test(w) && w.length > 1 && cur !== prev && PARTICLES.has(prev) && !TAILS.has(w)
}

/** 折ってよいところに、見えないしるしを入れる（CSS の keep-all といっしょに使う。components/ui/Soft.tsx） */
export function soft(text: string): string {
  // 「1 個」「LaRa の」は、数や名前と、うしろの言葉を離さない
  return phrases(text.replace(/([0-9０-９]) (?=[ぁ-んァ-ヴ一-龠])|([A-Za-z]) (?=[ぁ-ん])/g, (_, n?: string, a?: string) => `${n ?? a}${NBSP}`)).join(ZWSP).replace(/ \u200b/g, ' ')
}
