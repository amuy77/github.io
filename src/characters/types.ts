import type { FigureKind } from '@/features/home/shop3d/laraFigure'

/** キャラの名簿に載せる 1 人分。新しい友達は、ここに合わせた定義を 1 つ作って index.ts の名簿に足す */
export type CharacterId = 'lara' | 'luru'
/** resident: お店に住んでいる（LaRa）。friend: ときどき遊びに来る */
export type CharacterRole = 'resident' | 'friend'

/** 1 回のセリフ（吹き出しの並び。続けてしゃべる） */
export type Say = string[]

/**
 * 遊びに来る友達のセリフ。*Reply は、お店にいる主役の返し（LaRa なら標準語、LuRu なら宮崎弁）。
 * どれも 1 つの吹き出しは 22 文字くらいまで
 */
export interface FriendLines {
  /** お店に来たとき */
  arrive: Say[]
  /** LaRa を「わっ！」と驚かせたとき */
  prank: Say[]
  prankReply: Say[]
  /** 自分がつまずいた・失敗したとき（いたずらのバチ） */
  oops: Say[]
  oopsReply: Say[]
  /** タップされたとき */
  tap: Say[]
  /** 遊んでいる間のひとりごと */
  idle: Say[]
  /** 帰るとき */
  leave: Say[]
  leaveReply: Say[]
  /** お店の外（庭・テラス・浜辺）で遊ぶときのセリフ */
  outside: {
    /** 外にいる LaRa のところへ来たとき */
    arrive: Say[]
    /** お店の中で「外で遊ぼう」とさそうとき */
    invite: Say[]
    inviteReply: Say[]
    /** 出かける LaRa についていくとき / いっしょにお店へ入ってきたとき */
    follow: Say[]
    comeIn: Say[]
    /** 外で遊んでいる間のひとりごと / 雨の日 */
    idle: Say[]
    rain: Say[]
  }
}

export interface CharacterDef {
  id: CharacterId
  name: string
  /** 読み */
  kana: string
  role: CharacterRole
  /** 設定画面に出す短い紹介 */
  profile: string
  /** 2D の絵（背景を抜いた PNG） */
  image: string
  /** 紹介の 4 コマなど（あれば） */
  comic?: string
  /** 3D の体（laraFigure.ts のどの形で作るか） */
  figure: FigureKind
  /** 遊びに来る側のときのセリフ（お店にいる主役のセリフは voiceLines.ts / laraVoice.ts） */
  lines?: FriendLines
  /** 声の高さ（sound.voice の base。無ければ LaRa の高さ） */
  pitch?: number
}
