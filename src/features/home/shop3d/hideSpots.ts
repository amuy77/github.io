import type { HideId } from '../hide'
import { GACHA, HILL, PALMS, SHIP, SIGNBOARD, SLIDE } from './outside'

/**
 * かくれんぼの場所（決まりは features/home/hide.ts）。この遊びの間、カメラは手前（海の側）から、低く、まっすぐ奥を見る（HIDE_PITCH）。
 * うしろは見えないので、LaRa は物のうしろで、体を地面の下へ少し沈めて立っている（in の y）。体の高さは、三日月のてっぺんまで 1.2 くらい
 */
export const HIDE_PITCH = 1.15
export interface HideSpot {
  /** タップするところ（その物のまん中） */
  at: [number, number, number]
  /** かくれているところ。はじめは、さらに SINK だけ深く（どんな服・ぼうしでも、はみ出さないように） */
  in: [number, number, number]
  /** 顔を出すとき、そこからどれだけ動くか */
  peek: [number, number, number]
  /** 見つかって、とび出すところ */
  out: [number, number]
  /** そこを見るときの、カメラの x（手前のヤシの木の葉っぱで、かくれないように。無ければ、その場所の正面） */
  cam?: number
  /** 沈まない（シーツの下から、足が見えている） */
  feet?: true
  /** 押したときに飛びちるもの */
  puff: 'leaf' | 'sand' | 'dust'
}
export const SINK = 1.6
/** この遊びの間だけ出る物の場所 */
export const HIDE_PROPS = {
  taru: [-1.5, 9.8], shigemi: [-4.35, 7.3], hako: [-10.2, 8.5], sheets: [9.1, 5.0], kasa: [13.4, 9.8], sunayama: [17.7, 5.0], tento: [21.8, 5.7],
} as const satisfies Partial<Record<HideId, [number, number]>>
const P = HIDE_PROPS
export const HIDE_SPOTS: Record<HideId, HideSpot> = {
  kanban: { at: [SIGNBOARD[0], 0.5, SIGNBOARD[1]], in: [SIGNBOARD[0], -0.42, SIGNBOARD[1] - 0.5], peek: [0.42, 0.24, 0], out: [SIGNBOARD[0] + 0.15, SIGNBOARD[1] + 0.95], puff: 'dust' },
  gacha: { at: [GACHA.at[0], 0.6, GACHA.at[1]], in: [GACHA.at[0], -0.2, GACHA.at[1] - 0.42], peek: [0.5, 0.12, 0], out: [GACHA.at[0] - 0.95, GACHA.at[1] + 0.35], puff: 'dust' },
  taru: { at: [P.taru[0], 0.5, P.taru[1]], in: [P.taru[0], -0.52, P.taru[1] - 0.62], peek: [0.36, 0.4, 0], out: [P.taru[0] + 0.2, P.taru[1] + 0.95], puff: 'sand' },
  shigemi: { at: [P.shigemi[0], 0.5, P.shigemi[1]], in: [P.shigemi[0], -0.42, P.shigemi[1] - 0.5], peek: [0.2, 0.46, 0], out: [P.shigemi[0] + 0.1, P.shigemi[1] + 1.35], puff: 'leaf' },
  hako: { at: [P.hako[0], 0.55, P.hako[1]], in: [P.hako[0], -0.35, P.hako[1] - 0.72], peek: [-0.62, 0.3, 0], out: [P.hako[0] + 0.1, P.hako[1] + 1.05], puff: 'sand' },
  fune: { at: [SHIP.x, 0.75, SHIP.z], in: [SHIP.x + 0.35, -0.42, SHIP.z], peek: [0, 0.62, 0], out: [SHIP.x + 0.5, SHIP.z + 1.45], puff: 'dust' },
  sheets: { at: [P.sheets[0], 0.95, P.sheets[1]], in: [P.sheets[0] - 0.1, 0, P.sheets[1] - 0.5], peek: [-1.35, 0, 0], out: [P.sheets[0] - 0.2, P.sheets[1] + 1.05], feet: true, puff: 'dust' },
  kasa: { at: [P.kasa[0], 0.65, P.kasa[1]], in: [P.kasa[0], -0.25, P.kasa[1] - 0.72], peek: [-1.0, 0.24, 0], out: [P.kasa[0] - 0.1, P.kasa[1] + 1.0], puff: 'sand' },
  sunayama: { at: [P.sunayama[0], 0.4, P.sunayama[1]], in: [P.sunayama[0], -0.9, P.sunayama[1] - 0.25], peek: [0, 0.8, 0], out: [P.sunayama[0] + 0.1, P.sunayama[1] + 1.35], cam: 17.2, puff: 'sand' },
  tento: { at: [P.tento[0], 0.6, P.tento[1]], in: [P.tento[0], -0.5, P.tento[1]], peek: [0, 0.5, 0.1], out: [P.tento[0], P.tento[1] + 1.5], cam: 21.7, puff: 'dust' },
  suberidai: { at: [SLIDE.x, 0.8, SLIDE.top1], in: [SLIDE.x, 0, SLIDE.ladder - 0.55], peek: [0.72, 0, 0], out: [SLIDE.x + 1.0, SLIDE.end + 0.5], cam: 21.7, puff: 'dust' },
  oka: { at: [HILL.x + 1.4, HILL.h + 0.3, HILL.z], in: [HILL.x + 2.2, -0.35, HILL.z - 2.2], peek: [0, 0.75, 0], out: [HILL.x + 3.1, HILL.z + 3.6], cam: 21.4, puff: 'leaf' },
}
/** そこを見るときの、カメラの x */
export const camOf = (id: HideId) => HIDE_SPOTS[id].cam ?? HIDE_SPOTS[id].at[0]
export interface HidePalm { i: number; name: string; at: [number, number]; stand: [number, number] }
/** LuRu が、となりで「ヤシの木のまね」をする木（手前の浜にあって、よく見える木だけ） */
export const HIDE_PALMS: readonly HidePalm[] = ([[0, '西のはまべのヤシの木', -0.8], [3, 'お店の左のヤシの木', 0.8], [1, 'テラスの前のヤシの木', 0.8], [8, '公園の前のヤシの木', 0.8], [9, '東のはまべのヤシの木', 0.8]] as const)
  .map(([k, name, dx], i) => ({ i, name, at: [PALMS[k][0], PALMS[k][1]], stand: [PALMS[k][0] + dx, PALMS[k][1] + 0.12] }))
/** さがす間に、見に行けるはし（カメラの x） */
export const HIDE_X: [number, number] = [-22.2, 24.4]
