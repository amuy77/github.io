import type { CharacterDef } from '../types'
import { LURU_LINES } from './lines'

const BASE = import.meta.env.BASE_URL

/** LaRa の幼なじみ（公式設定は docs/characters.md）。宮崎のヤシの木がモチーフの雄猫（耳は無い）。いたずら大好きなヤンチャな男の子。絵は public/brand/luru*.{png,jpg} */
export const LURU: CharacterDef = {
  id: 'luru',
  name: 'LuRu',
  kana: 'ルル',
  role: 'friend',
  profile: 'LaRa の幼なじみ。宮崎のヤシの木がモチーフの男の子（耳は無いけど雄猫）。やんちゃでいたずら好き、ちょっぴりおバカ。でも人情に厚くて、友だちのためならまっ先に動く。宮崎弁で話す。',
  image: `${BASE}brand/luru.png`,
  comic: `${BASE}brand/luru-comic.jpg`,
  figure: 'luru',
  lines: LURU_LINES,
  pitch: 380,
}
