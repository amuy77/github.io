import type { Sky } from './jma'

export const SKY_WORD: Record<Sky, string> = { clear: '晴れ', cloudy: 'くもり', rain: '雨', snow: '雪' }
/** 空ごとの色（アイコン・グラフ）。晴れ=からし、くもり=灰、雨=青、雪=うす青 */
export const SKY_COLOR: Record<Sky, string> = { clear: '#C8922E', cloudy: '#8A8179', rain: '#4E7FA6', snow: '#7FA9C4' }
