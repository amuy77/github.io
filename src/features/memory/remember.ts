import { isPrivateTalk, isSecretLike, type MemoryKind } from '../../../supabase/functions/_shared/laraMemory'

/** 「〜って覚えて」と言われたときの中身。ask = 何を覚えるのか分からない、secret = パスワードや番号、private = ないしょの話（ふたりとも見えるので、おぼえない） */
export type Remember = { kind: MemoryKind; text: string } | 'ask' | 'secret' | 'private'

const TAIL = /(?:って(?:こと)?を?|[とを、。\s])*(?:覚え|おぼえ)(?:ておいて|といて|とって|て)(?:ね|よ|くれる|ください|下さい|ほしい)*[。!！?？〜\s]*$/
const HEAD = /^(?:(?:LaRa|ララ)[、\s]*)?(?:覚え|おぼえ)(?:ておいて|といて|とって|て)(?:ね|ください|ほしい(?:の|こと)?(?:が|は)?(?:ある(?:の|んだけど)?)?)?[:：、。\s]+(\S.*)$/i
/** お店のことではなく、ふたりのこと */
const PERSONAL = /好き|好み|苦手|嫌い|きらい|派だ|誕生日|記念日/

/** 「覚えて」と言われているなら、その中身。Claude を呼ばずに、その場でおぼえる（お金がかからない） */
export function parseRemember(input: string): Remember | null {
  const t = input.trim()
  const head = t.match(HEAD)
  if (!head && !TAIL.test(t)) return null
  const text = (head ? head[1] : t.replace(TAIL, '')).replace(/\s+/g, ' ').trim()
  if (text.length < 4 || /^(これ|それ|あれ|いまの|今の|さっきの)(こと|話|はなし)?$/.test(text)) return 'ask'
  if (isSecretLike(text)) return 'secret'
  if (isPrivateTalk(text)) return 'private'
  return { kind: PERSONAL.test(text) ? 'person' : 'shop', text: text.slice(0, 200) }
}

/** 「なに覚えてる？」のような、短い聞き方（長い文なら相談として考える） */
export const asksMemory = (input: string) => input.trim().length <= 16 && /(?:覚え|おぼえ)(?:てる|ている|てます|ています|たこと|てくれてる)/.test(input)
