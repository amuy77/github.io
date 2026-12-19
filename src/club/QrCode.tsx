import { useMemo } from 'react'
import { QR_QUIET, qrMatrix } from './qr'

/** QR コード（白地に黒・まわりに白い余白 4 マス）。読み取りやすさが大事なので、色は変えない */
export function QrCode({ text, size = 220, label }: { text: string; size?: number; label: string }) {
  const { n, d } = useMemo(() => {
    const m = qrMatrix(text)
    let path = ''
    m.forEach((row, r) => row.forEach((dark, c) => { if (dark) path += `M${c + QR_QUIET} ${r + QR_QUIET}h1v1h-1z` }))
    return { n: m.length + QR_QUIET * 2, d: path }
  }, [text])
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" className="rounded-[10px] bg-white">
      <rect width={n} height={n} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  )
}
