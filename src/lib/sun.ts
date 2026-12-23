/**
 * 宮崎の日の出・日の入り（その日の 0 時からの分。日本時間）。
 * NOAA の式で、日付と場所だけから出す（通信はしない）。ずれは 1〜2 分
 */
const LAT = 31.91, LON = 131.42
const RAD = Math.PI / 180

export function sunTimes(d: Date): { rise: number; set: number } {
  const day = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86_400_000)
  const g = (2 * Math.PI / 365) * (day - 1)
  // 均時差（分）と、太陽の赤緯
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  // 90.833 度: 太陽の上のふちが見えるところ（空気で曲がるぶんも入れる）
  const ha = Math.acos(Math.cos(90.833 * RAD) / (Math.cos(LAT * RAD) * Math.cos(dec)) - Math.tan(LAT * RAD) * Math.tan(dec)) / RAD
  const noon = 720 - 4 * LON - eq + 540
  return { rise: noon - 4 * ha, set: noon + 4 * ha }
}
