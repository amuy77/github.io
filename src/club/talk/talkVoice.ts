import { chatLine } from '@/features/home/chat/chatVoice'
import type { LaraAct } from '@/features/home/chat/acts'
import type { Speaker } from '@/features/home/shop3d/laraVoice'

/**
 * お客さんのお店で話すときに、アプリの側で言う短いセリフ（話しかけられたとき・考えているとき・届かなかったとき・さそいにのるとき）。
 * LaRa の分は、お店側と同じ chatVoice.ts。LuRu の分は、ここ（宮崎弁。店主が確かめて OK = 2026-12-25。
 * 決まりは docs/miyazaki-ben.md と docs/luru-voice.md。守れているかは talkVoice.test.ts）
 */
export type TalkSlot = 'opener' | 'thinking' | 'talkMissed' | `act_${LaraAct}`

export const LURU_TALK_LINES: Record<TalkSlot, string[]> = {
  opener: ['なん？', 'おっ、どんげしたと？', 'オレに用事やと？', 'ん？呼んだ？', 'なんね、なんね？', 'おう！なんかあったと？'],
  thinking: ['んー…ちょっと考えるかい、待っちょって', 'いま考えよるとこやじ…', 'うーん…頭のはっぱ、ぐるぐるしちょる'],
  talkMissed: ['あれ、よう聞こえんかった。もう一回言ってみらんね', 'いま、電波がふわっとしたじ。もう一回、たのむわ'],
  act_outside: ['おう、行こうや！かけっこやじ！', 'いっちゃが！外、てげ気もちいいとよ', '外やね！オレが先に行くかい！'],
  act_inside: ['そうやね、帰ろうか。プリンあるかもしれんし', 'おう、もどろうや', 'うん。ちょっとつかれたとこやった'],
  act_fish: ['おう、しようや！でけーの、つるじ', 'つりやね！オレ、うまいとよ。…たぶん', 'いっちゃが！さおは、オレが持つかい'],
  act_sky: ['おう、見ようや。となり、すわらんね', 'いいね！星、てげ出ちょるじ', '見よう見よう！流れ星、オレが先に見つけるかい'],
  act_treasure: ['おう、さがそうや！さっき、なんか光っちょった', 'たからもの！オレが先に見つけるとよ', 'いっちゃが！すなをほるの、とくいやじ'],
  act_friend: ['おう、呼んでみるわ。…ララー！', 'いっちゃが。ララ、ねちょらんかな', '呼ぶ呼ぶ！ララー、あそぼうやー！'],
  act_dance: ['おどると？…見ちょってよ！', 'いっちゃが！オレのダンス、てげすごいとよ', 'よっしゃ！こけんようにおどるじ'],
  act_ball: ['おう、しようや！ちゃんとそっちにけるかい', 'ボールやね！オレ、てげうまいとよ', 'いっちゃが！思いっきりいくじ'],
  act_farm: ['おう、行こうや！どんだけのびたか、見るじ', 'はたけやね！水やりは、オレがするかい', 'いっちゃが！土のにおい、好きとよ'],
  act_lookout: ['おう、行こうや！てっぺんまで、かけっこやじ', 'ぼうえんきょうやね！オレ、見つけるのうまいとよ', 'いっちゃが！何が見えるか、楽しみやじ'],
  act_isle: ['おう、行こうや！オレが、いちばんにほるじ', 'たからさがしやね！てげ、わくわくするじ', 'いっちゃが！スコップは、オレが持つかい'],
  act_sweets: ['おう、作ろうや！オレ、食べるかかりやじ', 'おかしやね！…プリンも、作れると？', 'いっちゃが！てげでかいの、作ろうや'],
  act_castle: ['おう、お城やね！でっかいの、作ろうや', 'いっちゃが！オレ、王さまの役やじ', 'すなのお城や？オレにまかせんね'],
  act_stars: ['おう、星つなぎやね！行こうや', 'いっちゃが！プリン座、作るじ', 'なに座にする？オレ座でもいいじ'],
  act_tunes: ['おう、音あそびやね！行こうや', 'いっちゃが！オレも、おどるじ', 'どんげな歌にする？プリンの歌？'],
  act_kites: ['おう、たこあげやね！行こうや', 'いっちゃが！てげ高く、あげるじ', 'どんげなたこにする？プリンの形？'],
  act_rolls: ['おう、玉ころがしやね！行こうや', 'いっちゃが！てげ長く、ころがすじ', 'くるりん、入れようや！'],
  act_latte: ['おう、かこうや！オレも、かいてや', 'ラテやね！あわのひげ、つけるじ', 'いっちゃが！てげでかく、かくじ'],
  act_hide: ['おう、しようや！ぜったい、見つからんじ', 'かくれんぼやね！オレ、てげうまいとよ', 'いっちゃが！…どこにかくれるかは、ないしょやじ'],
}

const last: Partial<Record<TalkSlot, string>> = {}

/** 場面のセリフを 1 つ（同じものを続けて言わない） */
export function talkLine(speaker: Speaker, slot: TalkSlot, r: () => number = Math.random): string {
  if (speaker !== 'luru') return chatLine(slot, {}, r)
  const pool = LURU_TALK_LINES[slot]
  let s = pool[Math.floor(r() * pool.length)]
  if (s === last[slot] && pool.length > 1) s = pool[(pool.indexOf(s) + 1) % pool.length]
  last[slot] = s
  return s
}

/** いまは話せないとき（サーバーの準備がまだ など）。care: 気になる話のとちゅう → 電話できるところを、下のボタンで見られることを伝える（ふざけない） */
export const OFF_LINES: Record<Speaker, { off: string; care: string }> = {
  lara: { off: 'ごめんね。いまは、お話しできないみたい。またこんどね', care: 'ごめんね。いまは、うまくお話しできないの。こまっていたら、下の「こまったとき」を見てね' },
  luru: { off: 'ごめん。いまは、話せんみたいやじ。またこんどな', care: 'ごめん。いまは、うまく話せんとよ。こまっちょったら、下の「こまったとき」を見てね' },
}

/** 「ルル、あそぼう」の呼びかけを外す（LuRu が主役のお店では、LuRu は「呼ぶ友だち」ではなく、話している相手） */
export const dropCall = (speaker: Speaker, q: string) => (speaker === 'luru' ? q.replace(/^\s*(luru|ルル|るる)(くん|ちゃん)?[、,。！!\s]*/i, '') : q)
