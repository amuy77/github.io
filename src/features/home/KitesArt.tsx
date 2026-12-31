import { useId, type ReactNode } from 'react'
import { TAIL_AT, faceOf, tailColors, tailMarks, type Mark } from './kiteFace'
import type { Kite, MeetId } from './kites'

const Marks = ({ list }: { list: readonly Mark[] }) => <>{list.map((m, i) => <path key={i} d={m.d} fill={m.fill ?? 'none'} stroke={m.line} strokeWidth={m.w} strokeLinecap="round" strokeLinejoin="round" />)}</>

/** たこ 1 つ。tail: しっぽも（小さく見せるところでは、紙だけ） */
export function KiteArt({ kite, tail = true, className, title }: { kite: Kite; tail?: boolean; className?: string; title?: string }) {
  const id = useId(), f = faceOf(kite), [tx, ty] = TAIL_AT[kite.shape]
  return (
    <svg viewBox={tail ? '-58 -58 116 156' : '-58 -58 116 116'} className={className} {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true })}>
      <clipPath id={id}><path d={f.outline} /></clipPath>
      {tail && <g transform={`translate(${tx} ${ty})`}><Marks list={tailMarks(kite.tail, tailColors(kite))} /></g>}
      <path d={f.outline} fill={f.fill} />
      <g clipPath={`url(#${id})`}><Marks list={f.marks} /></g>
      <path d={f.outline} fill="none" stroke={f.edge} strokeWidth={2.4} strokeLinejoin="round" />
      <Marks list={f.over} />
    </svg>
  )
}

const CLOUD = '#ffffff', LINE = '#b9c9d3'
const Puff = ({ d, fill = CLOUD, line = LINE }: { d: string; fill?: string; line?: string }) => <path d={d} fill={fill} stroke={line} strokeWidth={2} strokeLinejoin="round" />
/** 空で会うもの（48 × 48） */
const MEET_ART: Record<MeetId, ReactNode> = {
  wata: <><path d="M24 28v17" stroke="#c9a578" strokeWidth={3} strokeLinecap="round" /><Puff d="M13 33a8 8 0 0 1-4-14a9 9 0 0 1 9-11a10 10 0 0 1 16 3a8 8 0 0 1 5 13a7 7 0 0 1-8 9a11 11 0 0 1-18 0z" fill="#fbd3e2" line="#e6a4bf" /><path d="M16 24q8-10 16-2M20 28q5-5 9-1" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" /></>,
  donut: <><path fillRule="evenodd" d="M24 8a17 14.5 0 1 0 .1 0zM24 17.5a6.5 5 0 1 1-.1 0z" fill={CLOUD} stroke={LINE} strokeWidth={2} /><path d="M12 19q4-7 11-7.5M37 27q-2 5-7 7" fill="none" stroke="#dfeaf0" strokeWidth={3} strokeLinecap="round" /></>,
  kutsu: <><Puff d="M17 6h14q2 0 2 2v15q8 2 9 9q0 7-7 7H20q-6 0-6-7V8q0-2 3-2z" /><path d="M15 12h17M15 17h17" stroke="#8ec7dd" strokeWidth={3} /><path d="M34 38q1-6 7-7" fill="none" stroke="#dfeaf0" strokeWidth={3} strokeLinecap="round" /></>,
  fusen: <><path d="M24 33q-4 5 0 8t-1 6" fill="none" stroke="#a98f6f" strokeWidth={1.8} strokeLinecap="round" /><path d="M24 4c9 0 13 7 13 13c0 8-7 14-13 16c-6-2-13-8-13-16c0-6 4-13 13-13zM21 33h6l-3-3z" fill="#e4604f" stroke="#b8473a" strokeWidth={1.6} strokeLinejoin="round" /><path d="M17 15q1-5 6-6" fill="none" stroke="#ffc9bf" strokeWidth={3} strokeLinecap="round" /></>,
  shabon: <>{[[19, 20, 13], [35, 31, 8], [36, 13, 5]].map(([x, y, r]) => <g key={x}><circle cx={x} cy={y} r={r} fill="#dff3f8" fillOpacity={0.75} stroke="#9ccfe0" strokeWidth={1.8} /><path d={`M${x - r * 0.55} ${y - r * 0.1}a${r * 0.6} ${r * 0.6} 0 0 1 ${r * 0.5} ${-r * 0.5}`} fill="none" stroke="#fff" strokeWidth={2.4} strokeLinecap="round" /><path d={`M${x + r * 0.1} ${y + r * 0.62}q${r * 0.4} 0 ${r * 0.52} ${-r * 0.42}`} fill="none" stroke="#f3b6cf" strokeWidth={2} strokeLinecap="round" /></g>)}</>,
  kami: <><path d="M5 25L43 9L31 39L22 30z" fill="#fff" stroke="#a9b7bf" strokeWidth={2} strokeLinejoin="round" /><path d="M43 9L22 30L20 40L27 34.5z" fill="#d7e2e8" stroke="#a9b7bf" strokeWidth={2} strokeLinejoin="round" /></>,
  boushi: <><ellipse cx={24} cy={30} rx={20} ry={8} fill="#ecc887" stroke="#c29a55" strokeWidth={2} /><path d="M12.5 28q0-17 11.5-17t11.5 17q-11 5-23 0z" fill="#f3d59b" stroke="#c29a55" strokeWidth={2} /><path d="M12.6 24.5q11 5 22.8 0v4q-11 5-23 0z" fill="#e4705a" /></>,
  watage: <>{[[15, 14, -0.3], [33, 12, 0.2], [26, 27, 0]].map(([x, y, a]) => <g key={x} transform={`translate(${x} ${y}) rotate(${a * 57})`}><path d="M0 0v13" stroke="#b79b72" strokeWidth={1.6} /><path d="M0 0L-8-4M0 0L-5-8M0 0L0-9M0 0L5-8M0 0L8-4" stroke="#fffaf0" strokeWidth={2.4} strokeLinecap="round" /><path d="M-9-4Q0-14 9-4" fill="none" stroke="#d8d2c2" strokeWidth={1.4} /><ellipse cy={14} rx={1.8} ry={3} fill="#8f7146" /></g>)}</>,
  uchiwa: <><path d="M24 28v17" stroke="#c29a6b" strokeWidth={4} strokeLinecap="round" /><path d="M24 4a17 15 0 0 1 12 25q-12 5-24 0a17 15 0 0 1 12-25z" fill="#5fb0cf" stroke="#3d86a6" strokeWidth={2} /><circle cx={24} cy={17} r={7} fill="#e4604f" /><path d="M9 24q5-4 10 0t10 0t10 0" fill="none" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" /></>,
  momiji: <><path d="M24 34v11" stroke="#a4532f" strokeWidth={2.4} strokeLinecap="round" /><path d="M24 4l4.5 10l7-4l-1.5 9l10 1l-7 7l4 6l-11-1L24 38l-6-6l-11 1l4-6l-7-7l10-1l-1.5-9l7 4z" fill="#e0633a" stroke="#b3482a" strokeWidth={1.8} strokeLinejoin="round" /><path d="M24 12v22M24 26l-11-5M24 26l11-5" stroke="#f3a06f" strokeWidth={1.6} strokeLinecap="round" /></>,
  yuki: <g stroke="#7fbfdd" strokeWidth={3} strokeLinecap="round">{[0, 60, 120].map((a) => <path key={a} transform={`rotate(${a} 24 24)`} d="M24 5v38M24 12l-5-5M24 12l5-5M24 36l-5 5M24 36l5 5" />)}</g>,
  amatsubu: <><path d="M24 4c8 11 14 17 14 26a14 14 0 0 1-28 0c0-9 6-15 14-26z" fill="#8fcbe6" stroke="#5a9fc0" strokeWidth={2} strokeLinejoin="round" /><path d="M17 28q0 7 6 9" fill="none" stroke="#e6f6fc" strokeWidth={3} strokeLinecap="round" /></>,
  ichiban: <><path d="M24 4l6 13l14 1.5l-10.5 9.5l3 14L24 35l-12.5 7l3-14L4 18.5L18 17z" fill="#f7cf57" stroke="#d3a02c" strokeWidth={2} strokeLinejoin="round" /><path d="M19 23v2M29 23v2M21 28q3 2.5 6 0" stroke="#4a2d1e" strokeWidth={2} strokeLinecap="round" fill="none" /></>,
  oyasumi: <><Puff d="M12 38a8 8 0 0 1-2-15a9 9 0 0 1 10-8a10 10 0 0 1 17 5a8 8 0 0 1 1 16a4 4 0 0 1-3 2z" fill="#dfe3f4" line="#a5add0" /><path d="M17 27q2.5 2.5 5 0M27 27q2.5 2.5 5 0" fill="none" stroke="#5b5f86" strokeWidth={2} strokeLinecap="round" /><path d="M36 14h6l-6 6h6M42 5h4l-4 4h4" fill="none" stroke="#8a90ba" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></>,
}
/** 空で会うもの 1 つ。unseen: まだ会っていない（影だけ） */
export function MeetArt({ id, unseen, className }: { id: MeetId; unseen?: boolean; className?: string }) {
  return <svg viewBox="0 0 48 48" className={className} style={unseen ? { filter: 'brightness(0)', opacity: 0.16 } : undefined} aria-hidden>{MEET_ART[id]}</svg>
}
