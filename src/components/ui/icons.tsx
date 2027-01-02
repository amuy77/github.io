import type { SVGProps } from 'react'

type P = SVGProps<SVGSVGElement> & { size?: number }
const base = (size: number, p: P) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true, ...p,
})

export const IconHome = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M3 11.5 12 4l9 7.5" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></svg>)
export const IconPin = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M12 17v5" /><path d="M8 3h8l-1 6 3 3H6l3-3z" /></svg>)
export const IconBook = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4z" /><path d="M20 4h-6a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h7z" /></svg>)
export const IconCalendar = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>)
export const IconPlus = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M12 5v14M5 12h14" /></svg>)
export const IconInbox = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M3 13l2.5-8h13L21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M3 13h5l1.5 3h5L16 13h5" /></svg>)
export const IconSettings = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>)
export const IconSearch = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>)
export const IconStar = ({ size = 22, filled = false, ...p }: P & { filled?: boolean }) => (<svg {...base(size, p)} fill={filled ? 'currentColor' : 'none'}><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z" /></svg>)
/** 会員証（カードと QR のしるし） */
export const IconCard = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M7 9.5h4v4H7z" /><path d="M14 10h3.5M14 13h3.5" /></svg>)
export const IconCamera = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>)
export const IconImage = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="m21 16-5-5-8 8" /></svg>)
export const IconLink = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5" /></svg>)
export const IconTrash = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>)
export const IconChevronLeft = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="m15 5-7 7 7 7" /></svg>)
export const IconChevronRight = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="m9 5 7 7-7 7" /></svg>)
export const IconCheck = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="m5 12 5 5L20 7" /></svg>)
export const IconX = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M6 6l12 12M18 6 6 18" /></svg>)
export const IconSparkles = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" /></svg>)
export const IconEdit = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 20h4l10.5-10.5a2 2 0 0 0 0-2.8l-1.2-1.2a2 2 0 0 0-2.8 0L4 16z" /><path d="m13 7 4 4" /></svg>)
export const IconClipboard = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><rect x="6" y="5" width="12" height="16" rx="2" /><path d="M9 5V3h6v2M9 11h6M9 15h4" /></svg>)
export const IconNote = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M5 4h11l3 3v13H5z" /><path d="M8 10h8M8 14h6" /></svg>)
export const IconPlanner = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><rect x="4" y="4" width="16" height="17" rx="2" /><path d="m8 10 1.5 1.5L12 9M8 16l1.5 1.5L12 15M14.5 10.5H17M14.5 16.5H17" /></svg>)
export const IconBulb =({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M9 18h6M10 21h4" /><path d="M8 13a5 5 0 1 1 8 0c-1 1-1.5 2-1.5 3h-5c0-1-.5-2-1.5-3z" /></svg>)
export const IconFire = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M12 3c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.5.5-2.5 1.5-3.5.2 1.2.8 2 1.5 2.5C11.5 8 11 5.5 12 3z" /></svg>)
export const IconChart = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>)
/** 向きを戻す（左回りの矢印） */
export const IconTurnBack = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 12a8 8 0 1 0 2.6-5.9" /><path d="M4 4.5V9h4.5" /></svg>)
/** つり（魚。頭が左） */
export const IconFish = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M2.5 12C5 7.6 8.6 6 12 6c2.8 0 5 1.5 6.5 4l3-2.5v9l-3-2.5c-1.5 2.5-3.7 4-6.5 4-3.4 0-7-1.6-9.5-6z" /><path d="M7.5 11.2v.1" /></svg>)
/** ぼうえんきょう（三脚つき） */
export const IconScope = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="m3.5 12.6 13.6-6.8 2.4 4.8-13.6 6.8z" /><path d="m15.2 6.8 2.4 4.8" /><path d="M11.5 14.6 8.5 21M12.5 14.1 15.5 21" /></svg>)
/** 小島のたからさがし（スコップ） */
export const IconShovel = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="m15.500 3.500 5 5M18 6l-7.500 7.500" /><path d="m7.500 10.500 6 6c-1.500 2.500-5 4.500-9.500 4 -.5-4.500 1-8 3.500-10z" /></svg>)
/** かくれんぼ（しげみから出ている三日月の耳） */
export const IconPeek = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M6.500 13.500C5 9.500 5.500 6 7.500 3.500c.6 2.700 2 3.700 4.500 3.700s3.900-1 4.500-3.700c2 2.500 2.500 6 1 10" /><path d="M10 11v.6M14 11v.6" /><path d="M2.500 20.500c.3-4 3.200-6 5.700-4.300 1.300-2.500 6.300-2.500 7.600 0 2.500-1.700 5.400.3 5.700 4.300z" /></svg>)
/** おかしづくり（カップケーキ） */
export const IconCupcake = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M5.500 13h13l-1.700 7.500H7.200z" /><path d="M5.500 13a3 3 0 0 1 .8-5.800 5.800 5.800 0 0 1 11.400 0 3 3 0 0 1 .8 5.800" /><path d="M10 15.500v2.500M14 15.500v2.500" /></svg>)
/** すなのお城（とう 2 つと、もんと、はた） */
export const IconCastle = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 20.500v-10h1.800V12h1.700v-1.500h1.800V13h5.400v-2.500h1.800V12h1.700v-1.500H20v10z" /><path d="M10 20.500V18a2 2 0 0 1 4 0v2.500" /><path d="M12 13V4l4 1.800-4 1.800" /></svg>)
/** 星座（線でつながった、4 つの星） */
export const IconConstellation = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M6.600 7 11.500 9.700M13.600 12.200 15.200 16M17 16.200 18.700 7.900" /><circle cx="5" cy="6" r="1.900" /><circle cx="13" cy="10.500" r="1.900" /><circle cx="16" cy="18" r="1.900" /><circle cx="19" cy="6" r="1.900" /></svg>)
/** 音符（ふたつ、つながった形） */
export const IconMusic = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M9 17.500V6l10-2.200v11.500" /><path d="M9 9.800l10-2.200" /><ellipse cx="6.500" cy="17.600" rx="2.600" ry="2.200" /><ellipse cx="16.500" cy="15.400" rx="2.600" ry="2.200" /></svg>)
/** たこ（ひしがたの紙と、しっぽ） */
export const IconKite = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M14 2.500l6.500 6.200L12.500 16 7 7.500z" /><path d="M14 2.500l-1.500 13.500M7 7.500l13.500 1.200" /><path d="M12.500 16c-1.500 1.200-.8 2.800-2.600 3.200S7 17.800 5.400 18.800 4.400 21 3 21.500" /></svg>)
/** ころころコース（玉と、つづら折りの坂） */
export const IconRoll = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><circle cx="6" cy="5" r="2.500" /><path d="M3 9.500l15 3.200M21 15.500L6 18.700M3 21.500h18" /></svg>)
/** お絵かきラテ（カップと、湯気） */
export const IconLatte = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 11h13v3a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z" /><path d="M17 12.500h1.500a2.5 2.5 0 0 1 0 5H16" /><path d="M8 8c-1-1.5 1-2.5 0-4M13 8c-1-1.5 1-2.5 0-4" /></svg>)
/** おようふくづくり（ロープにほしたシャツ） */
export const IconClothes = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M2 5.500q10 3 20 0" /><path d="M8.500 7 3.500 10.500l2.300 4L8 13.300V21h8v-7.700l2.200 1.200 2.300-4L15.500 7c-1.500 2.200-5.500 2.200-7 0z" /></svg>)
/** 貝がら（ゲームの中のお金。扇の形） */
export const IconShell = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M12 20 4.4 13.5a8 8 0 1 1 15.2 0z" /><path d="M12 20V3.4M12 20 7.9 5M12 20l4.1-15" /></svg>)
/** 模様替え（ソファ） */
export const IconSofa = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M6 11V8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3" /><path d="M3 13a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v5H3z" /><path d="M6 18v2M18 18v2" /></svg>)
/** 右への矢印（向きは style の rotate で変える） */
export const IconArrow = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>)
/** まわす */
export const IconTurn = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 4.5V9h-4.5" /></svg>)
/** 左へ回す / 右へ回す（3D の世界を見わたすボタン）と、島ぜんたい */
export const IconSpinLeft = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M19 15.5a7.5 7.5 0 0 0-14-3.6" /><path d="M4.4 7.2v4.9h4.9" /></svg>)
export const IconSpinRight = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M5 15.5a7.5 7.5 0 0 1 14-3.6" /><path d="M19.6 7.2v4.9h-4.9" /></svg>)
export const IconIsland = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4.5 17.5c1.6-2.6 4.2-4 7.5-4s5.9 1.4 7.5 4" /><path d="M12 13.5c0-2.9.4-4.9 1.3-6.8" /><path d="M13.3 6.7c-1.2-1.5-3.2-1.9-4.9-.9M13.3 6.7c.9-1.6 2.8-2.3 4.6-1.6M13.3 6.7c-.3-1.4.1-2.7 1-3.6" /><path d="M2.5 20.5c1.6-1 3.1-1 4.75 0s3.15 1 4.75 0 3.1-1 4.75 0 3.15 1 4.75 0" /></svg>)
/** 原っぱ（芽） */
export const IconSprout = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M12 20v-8" /><path d="M12 12c0-3.5-2.500-6-7-6 0 4 2.500 6 7 6zM12 10c0-3 2.200-5 6.500-5 0 3.500-2.200 5.500-6.500 5.500" /><path d="M4 20h16" /></svg>)
export const IconArrowLeft = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M19 12H5M11 6l-6 6 6 6" /></svg>)
export const IconLogout = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" /></svg>)
export const IconSun = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>)
export const IconMoon = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>)
export const IconCube = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" /><path d="M12 12l8-4.5M12 12v9M12 12 4 7.5" /></svg>)
/** 話しかける（吹き出し） */
export const IconChat = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-8.5L6 20v-3.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5z" /><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" /></svg>)
export const IconHeart = ({ size = 22, filled = false, ...p }: P & { filled?: boolean }) => (<svg {...base(size, p)} fill={filled ? 'currentColor' : 'none'}><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.3 4.5 6.8 4.5c2 0 3.6 1.1 5.2 3 1.6-1.9 3.2-3 5.2-3 3.5 0 5.4 3.5 4.1 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" /></svg>)
/** 贈りもの（スタンプのごほうび） */
export const IconGift = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v8h14v-8M12 8v12M12 8C9 8 7.2 6.8 7.2 5.2S9.6 3 12 8c2.4-5 4.8-4.4 4.8-2.8S15 8 12 8z" /></svg>)
/** ヤシの木（お店の外へ） */
export const IconPalm = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M12 21c0-5 .6-8 2-11" /><path d="M14 10c-1.6-2.4-4.6-3.3-7.2-1.8M14 10c1-2.4 3.9-3.6 6.6-2.6M14 10c-.6-2.5-2.6-4.4-5.2-4.8M14 10c1.4-1.5 2-3.6 1.4-5.6" /><path d="M7.5 21h9" /></svg>)
export const IconGrid = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>)
// 天気（ホームの上の天気ボタン）: くもり・雨・雪（晴れは IconSun、夜の晴れは IconMoon）
export const IconCloud = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M7 18.5h10a4 4 0 0 0 .7-7.94A6 6 0 0 0 6.2 11.6 3.5 3.5 0 0 0 7 18.5z" /></svg>)
export const IconRain = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M7 14.5h10a4 4 0 0 0 .7-7.94A6 6 0 0 0 6.2 7.6 3.5 3.5 0 0 0 7 14.5z" /><path d="M8.5 18l-1 3M12.5 18l-1 3M16.5 18l-1 3" /></svg>)
export const IconSnow = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M7 14.5h10a4 4 0 0 0 .7-7.94A6 6 0 0 0 6.2 7.6 3.5 3.5 0 0 0 7 14.5z" /><path d="M8 18.5h.01M12 18.5h.01M16 18.5h.01M10 21.5h.01M14 21.5h.01" /></svg>)
export const IconBell = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2.2 2.2 0 0 0 4 0" /></svg>)
export const IconQr = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><path d="M14 14h2v2h-2zM18 14h2M14 18v2M18 18h2v2h-2z" /></svg>)
/** 音が出ている / 消してある（スピーカー） */
export const IconSound = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 9.5h3l5-4v13l-5-4H4z" /><path d="M15.5 9a4.2 4.2 0 0 1 0 6" /><path d="M18 6.5a7.8 7.8 0 0 1 0 11" /></svg>)
export const IconSoundOff = ({ size = 22, ...p }: P) => (<svg {...base(size, p)}><path d="M4 9.5h3l5-4v13l-5-4H4z" /><path d="m16 9.5 5 5M21 9.5l-5 5" /></svg>)
