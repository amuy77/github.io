import * as THREE from 'three'
import type { RoomKit } from './roomPieces'
import type { Season } from '@/features/home/fourSeasons'
import type { BouquetSpot } from '@/features/home/bouquets'
import { flowerColor, posy } from './seasonPieces'

/**
 * 花束の 3D（決まりは features/home/bouquets.ts）: 花びんに、季節の花を数本と葉。原点は花びんの底。
 * スマホの小さな画面で「あ、ふえた」と分かるように、花は花壇より少し大きめ
 */
/** 飾る場所（お店の中の座標。y は、台の上の面） */
export const BOUQUET_AT: Record<BouquetSpot, { at: [number, number, number]; size: number }> = {
  counter: { at: [-0.78, 0.995, 0.68], size: 1.25 },
  table: { at: [0.38, 0.74, 2.14], size: 1.45 },
  table2: { at: [3.02, 0.74, 3.02], size: 1.45 },
  window: { at: [2.58, 0.855, -2.47], size: 1.15 },
  shelf: { at: [-2.93, 1.95, -1.2], size: 1.45 },
}
/** 花びんの色と形（何こめの花束かで、順に変わる） */
const VASES = [0xffffff, 0x9fd8d0, 0xf0b8a0, 0xf4dca0, 0xbfd0e6]
const LEAF = [0x4f8f5a, 0x2f6440, 0x8cc06a]

/** n こめの花束を g の中に作る（n は 1 から） */
export function buildBouquet(k: RoomKit, g: THREE.Object3D, season: Season, n: number) {
  const vase = VASES[n % VASES.length], tall = n % 3 !== 1
  // 花びん: すらっとした形と、まるい形
  if (tall) {
    k.cyl(g, 0.045, 0.06, 0.15, vase, 0, 0.075, 0, { seg: 14, rough: 0.4 }); k.cyl(g, 0.056, 0.046, 0.03, vase, 0, 0.162, 0, { seg: 14, rough: 0.4 })
  } else {
    k.sph(g, 0.082, vase, 0, 0.07, 0, { seg: 14, sy: 0.86, rough: 0.4 }); k.cyl(g, 0.052, 0.044, 0.045, vase, 0, 0.148, 0, { seg: 14, rough: 0.4 })
  }
  const top = 0.17
  // 葉: 花の下で、ふんわり広がる
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + n * 0.7
    k.sph(g, 0.055, LEAF[i % 3], Math.cos(a) * 0.062, top + 0.03 + (i % 2) * 0.02, Math.sin(a) * 0.062, { seg: 6, sy: 0.55, sx: 0.8 })
  }
  // 花: まわりに 5 本・まん中に 1 本。色は、花壇の花の色から（束ねるごとに、組み合わせが変わる）
  for (let i = 0; i < 6; i++) {
    const mid = i === 5, a = (i / 5) * Math.PI * 2 + n * 1.1, r = mid ? 0 : 0.088
    const x = Math.cos(a) * r, z = Math.sin(a) * r, y = top + (mid ? 0.15 : 0.085 + (i % 2) * 0.022)
    k.cyl(g, 0.006, 0.006, y - top + 0.03, LEAF[0], x * 0.75, (y + top) / 2 - 0.01, z * 0.75, { seg: 4, rz: -x * 1.2, rx: z * 1.2 })
    posy(k, g, season, flowerColor(season, i + n), x, y, z)
  }
}
