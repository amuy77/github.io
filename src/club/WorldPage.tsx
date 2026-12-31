import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ShopScene, skyColor, type HideEvent, type ScopeSign, type ShopArea, type ShopWeather } from '@/features/home/shop3d/shopScene'
import type { FlightEvent } from '@/features/home/shop3d/kiteFlight'
import type { LatteEvent, RollsEvent } from '@/features/home/shop3d/shopScene'
import { noteRally } from '@/features/home/shop3d/ballPlay'
import { bouquetLine, seasonLine, ballLine, eventLine, findHintLine, fishHintLine, gachaHintLine, farmHintLine, farmReadyLine, scopeHintLine, isleHintLine, hideHintLine, sweetsHintLine, castleHintLine, starsHintLine, tunesHintLine, kitesHintLine, rollsHintLine, latteHintLine, shellHintLine, roomHintLine, yardHintLine, lookHintLine, outHintLine, petLine, terraceHintLine, terraceNewLine, treeHintLine, treeNewLine, treeTapLine, gardenGrewLine, gardenTapLine, greetLine, itemLine, monologue, placeLine, setTasteLines, setVoiceGuest, setVoiceSpeaker, voiceSpeaker, tapLine, voicePitch, weatherReport, type Say, type Speaker, type VoiceCtx } from '@/features/home/shop3d/laraVoice'
import { bubbleLines, bubbleMs } from '@/features/home/shop3d/bubbleLines'
import { outfitFor } from '@/features/home/shop3d/outfit'
import { sound } from '@/features/home/sound'
import { webglAvailable } from '@/features/home/webgl'
import { clubGarden, gardenLook } from '@/features/home/garden'
import { useGardenGrowth } from '@/features/home/useGarden'
import { useSeasonTurn } from '@/features/home/useSeasonTurn'
import { clubTerrace } from '@/features/home/terrace'
import { clubBouquets } from '@/features/home/bouquets'
import { useBouquets } from '@/features/home/useBouquets'
import { useTerraceGrowth } from '@/features/home/useTerrace'
import { treeStage } from '@/features/home/tree'
import { useTreeGrowth, useTreeVisits } from '@/features/home/useTree'
import { PREVIEW_TREE, useClubPreview } from './preview'
import { useWeather } from '@/features/weather/api'
import { WeatherChip } from '@/features/weather/WeatherChip'
import { updateSettings, useSettings } from '@/features/settings/useSettings'
import { LOGO_FULL, WORDMARK } from '@/components/mascot/Mascot'
import { IconArrowLeft, IconChat, IconFish, IconHome, IconPalm, IconSofa, IconSprout, IconSound, IconSoundOff, IconTurnBack } from '@/components/ui/icons'
import { cx } from '@/lib/cx'
import { dayPart, today } from '@/lib/dates'
import { useClubMember, useClubVisits } from './api'
import { pickFind, playKeys, readFinds } from './finds'
import { usePlaySync } from './playSyncContext'
import { useBeachFind } from '@/features/home/useBeachFind'
import { useLookAround } from '@/features/home/useLookAround'
import { LookPad } from '@/features/home/LookPad'
import { useFirstHint } from '@/features/home/useFirstHint'
import { useFishing } from '@/features/home/useFishing'
import { FishingPanel } from '@/features/home/FishingUI'
import { useGacha } from '@/features/home/useGacha'
import { GachaPanel } from '@/features/home/GachaUI'
import { GACHA_NAME } from '@/features/home/gacha'
import { useFarm } from '@/features/home/useFarm'
import { FARM_NAME, FarmPanel } from '@/features/home/FarmUI'
import { moonAt } from '@/features/home/events'
import { SCOPE_NAME, ScopeLens, ScopePanel } from '@/features/home/ScopeUI'
import { ISLE_NAME, IslePanel } from '@/features/home/IsleUI'
import { HIDE_NAME, HideArrow, HideCount, HidePanel } from '@/features/home/HideUI'
import { SWEETS_NAME, SweetsPanel } from '@/features/home/SweetsUI'
import { CASTLE_NAME, CastlePanel } from '@/features/home/CastleUI'
import { STARS_NAME, StarsPanel } from '@/features/home/StarsUI'
import { TUNES_NAME, TunesPanel } from '@/features/home/TunesUI'
import { KITES_NAME, KitesPanel } from '@/features/home/KitesUI'
import { ROLLS_NAME, RollsPanel } from '@/features/home/RollsUI'
import { LATTE_NAME, LattePanel } from '@/features/home/LatteUI'
import { useScope } from '@/features/home/useScope'
import { useIsle } from '@/features/home/useIsle'
import { useHide } from '@/features/home/useHide'
import { useSweets } from '@/features/home/useSweets'
import { useCastle } from '@/features/home/useCastle'
import { useStars, type StarsPlay } from '@/features/home/useStars'
import { useTunes } from '@/features/home/useTunes'
import { useKites } from '@/features/home/useKites'
import { useRolls } from '@/features/home/useRolls'
import { useLatte } from '@/features/home/useLatte'
import { useShells } from '@/features/home/useShells'
import { CatalogSheet, ShellChip } from '@/features/home/ShellsUI'
import { isRoomKind, takeFindShells, type ShopItem } from '@/features/home/shells'
import { useRoom } from '@/features/home/useRoom'
import { RoomEditor } from '@/features/home/RoomUI'
import { useYard } from '@/features/home/useYard'
import { YardEditor } from '@/features/home/YardUI'
import { friendHours, useFriend } from '@/features/home/useFriend'
import { FriendBubble } from '@/features/home/FriendUI'
import { CLUB_VISIT_KEY, VISIT_CHANCE, getCharacter, planVisit, visitedOn, visitorsOf, type CharacterId } from '@/characters'
import { useToast } from '@/components/ui/Toast'
import { findings } from './menuBook'
import { useMenuBook } from './useMenuBook'
import { usePlayer } from './kids'
import { useBuddy } from './buddy'
import { usePublicCalendar } from '@/features/shopCalendar/api'
import { boardSay } from '@/features/shopCalendar/calendar'
import { BuddySheet } from './BuddyPicker'
import { useSeasons } from '@/features/home/useSeasons'
import { SkyButton, SkyPanel } from '@/features/home/SeasonUI'
import { CARD_HALF, CARD_SIZE, jstDay, stampCard } from './stamps'
import { flagFriends, flagSay, flagsFor } from './friendFlags'
import { useFriends } from './friends'
import { worldCounts } from './world'
import { WorldNote } from './WorldNote'
import { CLUB_TALK } from './config'
import { useClubTalk } from './talk/useClubTalk'
import { useTalkScene } from './talk/useTalkScene'
import { ClubTalkBar, ClubTalkBubble } from './talk/ClubTalk'
import type { LaraAct } from '@/features/home/chat/acts'

type ResidentStatus = ReturnType<ShopScene['residentStatus']>
/** 浮いた白いボタン（お店側の「そと / おみせ」と同じ形） */
const FLOAT_BTN = 'pointer-events-auto flex h-11 shrink-0 items-center gap-1 rounded-chip border border-line bg-paper/95 px-3.5 text-[14px] font-bold text-espresso shadow-card backdrop-blur'
/** 吹き出しの最大の幅（px） */
const BUBBLE_MAX = 260
/** 前にこの画面を開いていた時刻（「ひさしぶり」「またすぐ来た」のあいさつに使う。お店側のアプリとは別に覚える） */
const SEEN_KEY = 'lara.club.lastSeen'
const readSeen = () => { try { return Number(localStorage.getItem(SEEN_KEY)) || 0 } catch { return 0 } }
const writeSeen = () => { try { localStorage.setItem(SEEN_KEY, String(Date.now())) } catch { /* private mode */ } }
/** 画面の上のふちにかける空の色（お店の空の色と同じ。時間帯と天気ごと） */
const skyHaze = (part: ReturnType<typeof dayPart>, sky: ShopWeather['sky']) => {
  const c = skyColor(part, sky)
  return `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},0.9)`
}

/**
 * LaRa Club の「LaRa のお店」: お店側のホームと同じ 3D の世界を、お客さんが眺めて遊べる画面。
 * - LaRa はお客さんを呼び名で呼び、お店の人向けの話（トレイ・相談・記録）はしない
 * - 家具をタップすると、ページは開かずに LaRa がその家具のことをひとこと言う（お店の中身は見せない）
 * - スタンプがたまるほど、鉢植えの葉と飾りがふえる（world.ts）。花壇は、来てくれた日にひとつ咲く（features/home/garden.ts）
 * - 昼間は、友達の LuRu が遊びに来ることがある（来店のスタンプを押した日は、かならず）。features/home/useFriend.ts
 * - お店の前の機械で、来店ガチャがまわせる（features/home/gacha.ts。スタンプ 1 個で 1 回。会員証の「ガチャ」から /world?gacha で来ると、すぐ始まる）
 * - はたけでやさいを育てる（features/home/farm.ts。まいた日から 2〜4 日でとれる。かれない・水やりの当番は無い）
 * - 桟橋で釣りができる（features/home/fishing.ts）。図鑑はお店ごとにこの端末に覚える。スタンプを押した日は、えさがふえて、ふしぎな生きものがまじる
 */
export function WorldPage() {
  // 絵が止まったら（ブラウザが 3D を取り上げたら）、わけを言って、開き直せるようにする
  const [lost, setLost] = useState(false)
  const [round, setRound] = useState(0)
  // いちばんの友だち（お店にいる主役）: LaRa か LuRu。ひとりずつ選ぶ（club/buddy.ts）。LuRu にすると、LuRu がお店にいて宮崎弁で話し、LaRa が遊びに来る。
  // サーバーの記録が届く前に聞かないように、合わせ終わるまで待つ。ガチャを回しに来たときは、じゃましない（つぎに来たときに聞く）
  const player = usePlayer()
  const { ready } = usePlaySync()
  const [params] = useSearchParams()
  // ガチャを回しに来たか（?gacha は、回しはじめると消えるので、入ったときに覚えておく）
  const [forGacha] = useState(() => params.has('gacha'))
  const who = useBuddy(ready ? player.buddyKeys : null)
  const buddy: Speaker = who.picked ?? 'lara'
  // talker: セリフの読みこみが済んで、ほんとうに話す人。入れ替えるときは、お店を作り直す（歩いている途中・釣りの途中でも、きれいに始まるように）。
  // null: LuRu のセリフを読みこんでいる間（LaRa を先に出して、すぐ入れ替えたりしない）。
  // met: この画面を開いたまま入れ替わった（選んだばかり）。新しい子は、「さっきも来たね」ではなく、呼び名であいさつする
  const [talker, setTalker] = useState<{ id: Speaker; met: boolean } | null>(() => (buddy === 'lara' ? { id: 'lara', met: false } : null))
  // 聞いているシートが閉じきるまで、入れ替えを待つ（お店の作り直しは重いので、いっしょに始めると、押したのにシートが固まって見える）
  const asking = who.toAsk && !forGacha
  const [sheetUp, setSheetUp] = useState(false)
  if (asking && !sheetUp) setSheetUp(true)   // 開いたことを覚える（閉じ終わりの合図で消す）
  // 念のため: 閉じ終わりの合図が来なくても、4 秒で先へ進む。
  // 短くしすぎない: 描くのが遅い機械では、閉じる動きに 2〜3 秒かかる。その前に入れ替えを始めると、シートが出たまま固まる
  useEffect(() => {
    if (asking || !sheetUp) return
    const id = window.setTimeout(() => setSheetUp(false), 4000)
    return () => window.clearTimeout(id)
  }, [asking, sheetUp])
  useEffect(() => {
    if (asking || sheetUp) return
    let live = true
    setVoiceSpeaker(buddy).then(
      () => { if (live) setTalker((was) => (was?.id === buddy ? was : { id: buddy, met: was !== null })) },
      // セリフが読めなかった（圏外で、まだこのスマホに入っていない）: まっ白にしないで、LaRa のお店を出す
      () => { if (live) setTalker((was) => was ?? { id: 'lara', met: false }) },
    )
    return () => { live = false }
  }, [buddy, asking, sheetUp])
  // お店側のアプリは、いつも LaRa（見本の会員証から戻ったときのために、出るときに戻す）
  useEffect(() => () => { void setVoiceSpeaker('lara') }, [])
  if (!webglAvailable()) return <WorldNote>この端末では、お店の絵を出せないみたい。ごめんね。</WorldNote>
  if (lost) return <WorldNote onRetry={() => { setLost(false); setRound((n) => n + 1) }}>お店の絵が止まっちゃった。もう一度ひらいてみてね。</WorldNote>
  return (
    <>
      {talker && <World key={`${round}:${talker.id}`} talker={talker.id} met={talker.met} onContextLost={() => setLost(true)} />}
      <BuddySheet open={asking} onPick={who.choose} onLater={who.later} onClosed={() => setSheetUp(false)} />
    </>
  )
}

function World({ talker, met, onContextLost }: { talker: Speaker; met: boolean; onContextLost: () => void }) {
  /** お店にいる主役（この画面の間は変わらない。変わるときは、お店ごと作り直す）。met: いま選んだばかり */
  const talkerRef = useRef(talker)
  const metRef = useRef(met)
  const reduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<ShopScene | null>(null)
  const onLostRef = useRef(onContextLost)
  onLostRef.current = onContextLost
  const [area, setArea] = useState<ShopArea>('inside')
  const [bubble, setBubble] = useState<{ text: string; x: number; y: number } | null>(null)
  const bubbleRef = useRef(bubble)
  bubbleRef.current = bubble
  const hideRef = useRef(0)
  const seqRef = useRef<number[]>([])
  /** LaRa がひとりでしゃべり終わる時刻（友達と、吹き出しをゆずりあう） */
  const laraSaying = useRef(0)
  const greetedRef = useRef(false)
  const tapsRef = useRef({ n: 0, at: 0 })
  // 釣り・ガチャをしている間（LaRa のひとりごとや、ほかの知らせは止める）
  const fishOnRef = useRef(false)
  /** 夜空を見ている間（LaRa のことばはパネルに出すので、ひとりごとや案内は言い出さない） */
  const skyOnRef = useRef(false)
  /** 3D の浜辺で、流れついたものが押された（useSeasons が拾う） */
  const driftRef = useRef<(id: string) => void>(() => {})
  /** 模様替えの間（LaRa は、案内やお知らせを言い出さない） */
  const roomEditRef = useRef(false)
  const startFishRef = useRef<() => void>(() => {})
  const tapGachaRef = useRef<() => void>(() => {})
  const startFarmRef = useRef<() => void>(() => {})
  const startScopeRef = useRef<() => void>(() => {})
  const scopeSignRef = useRef<(s: ScopeSign) => void>(() => {})
  const startIsleRef = useRef<() => void>(() => {})
  const startHideRef = useRef<() => void>(() => {})
  const startSweetsRef = useRef<() => void>(() => {})
  const startCastleRef = useRef<() => void>(() => {})
  const tapCastleRef = useRef<(cell: number) => void>(() => {})
  const startStarsRef = useRef<() => void>(() => {})
  const touchStarRef = useRef<StarsPlay['touch']>(() => {})
  const startTunesRef = useRef<() => void>(() => {})
  const tapKaiRef = useRef<(i: number, late?: number) => void>(() => {})
  const startKitesRef = useRef<() => void>(() => {})
  const kitesEventRef = useRef<(e: FlightEvent) => void>(() => {})
  const startRollsRef = useRef<() => void>(() => {})
  const rollsEventRef = useRef<(e: RollsEvent) => void>(() => {})
  const startLatteRef = useRef<() => void>(() => {})
  const latteEventRef = useRef<(e: LatteEvent) => void>(() => {})
  const tapSweetRef = useRef<(u: number, v: number) => void>(() => {})
  /** かくれんぼ: 3D の島のタップを受け取る・いま遊んでいるか */
  const seekRef = useRef<{ on: boolean; onHide: (e: HideEvent) => void }>({ on: false, onHide: () => {} })
  const isleRef = useRef<{ tap: (x: number, z: number) => void; dug: (x: number, z: number) => void }>({ tap: () => {}, dug: () => {} })
  const tapFlagsRef = useRef<() => void>(() => {})
  const tapBedRef = useRef<(bed: number) => void>(() => {})
  const { sound: soundOn } = useSettings()

  // 話す相手はお客さん。呼び名で呼ぶ（画面を離れたら戻す）
  const member = useClubMember().data
  // いま遊んでいるのがスマホのない子なら、その子の呼び名で呼ぶ・その子の「食べたよ」から好みを話す
  const player = usePlayer()
  const name = player.name, asIs = player.kid !== null
  // 浜辺でひろったものは、お店ごとにこの端末に覚える。foundOn: この画面で拾った日（拾った直後に、もう置かないため）
  // はじめてのスマホでは、サーバーの記録が届くまで少しだけ待つ（届く前に「今日のぶん」を始めてしまわないように）
  const { ready, shop: playing } = usePlaySync()
  // shop: だれのお店か（家族とつながっていれば、家族でいっしょのお店）。keys: そのお店の記録の置き場所
  const shop = ready ? playing : null
  const keys = useMemo(() => (shop === null ? null : playKeys(shop)), [shop])
  const shopRef = useRef(shop)
  useEffect(() => { shopRef.current = shop })
  const [foundOn, setFoundOn] = useState<string | null>(null)
  const toast = useToast()
  const toastRef = useRef(toast)
  useEffect(() => { toastRef.current = toast })
  useEffect(() => { setVoiceGuest(name, asIs); return () => setVoiceGuest(null) }, [name, asIs])
  const { book: ate } = useMenuBook(ready && member ? player.menuKey : null)
  // メニュー図鑑から見つけた、その人の好み（「3回ともレモンだよ」）を、ひとりごとに混ぜる（話している人の言い方で）
  useEffect(() => { setTasteLines(findings(ate, today(), talker).map((f) => f.say), talker); return () => setTasteLines([]) }, [ate, talker])

  // スタンプ: LaRa のセリフと、お店のにぎやかさ（葉・飾り）に使う。まだ読めていない間は、スタンプの話はしない
  const visits = useClubVisits().data
  const total = visits?.length ?? 0
  const stampedToday = Boolean(visits?.some((v) => v.day === jstDay(Date.now())))
  const stampsRef = useRef<VoiceCtx['stamps']>(null)
  stampsRef.current = visits ? { total, left: CARD_SIZE - stampCard(total).filled, today: stampedToday, half: stampCard(total).filled === CARD_HALF } : null
  const totalRef = useRef(total)
  totalRef.current = total

  // 照明の時間帯と、宮崎の本物の天気、今日の服（日替わり）
  const [part, setPart] = useState(dayPart)
  const partRef = useRef(part)
  const weather = useWeather()
  const weatherRef = useRef(weather)
  weatherRef.current = weather
  const sky = weather?.now.sky ?? 'clear'
  const fall = weather?.now.fall ?? 0
  const [day, setDay] = useState(today)
  const dayRef = useRef(day)
  useEffect(() => { dayRef.current = day })
  const outfit = outfitFor('auto', day)
  const outfitRef = useRef(outfit)
  /** 主役がしゃべるのを切り上げる */
  function cutBubble() {
    for (const id of seqRef.current) window.clearTimeout(id)
    seqRef.current = []; window.clearTimeout(hideRef.current); laraSaying.current = 0; bubbleRef.current = null; setBubble(null)
  }
  /** お客さんが LaRa と話している間か（下で、会話の部品ができてから入れる） */
  const talkingNow = useRef<() => boolean>(() => false)
  // 遊びに来る友達（LuRu など）。LaRa のひとりごととは、吹き出しをゆずりあう
  const friend = useFriend(sceneRef, ref, {
    max: BUBBLE_MAX, visitKey: CLUB_VISIT_KEY, wet: () => weatherRef.current?.now.sky === 'rain' && weatherRef.current.now.fall > 0,
    quiet: () => skyOnRef.current || roomEditRef.current || seekRef.current.on || talkingNow.current(),
    lara: {
      left: () => (bubbleRef.current ? Math.max(0, laraSaying.current - Date.now()) : 0),
      cut: () => cutBubble(),
      show: (speech) => { if (speech) window.clearTimeout(hideRef.current); setBubble(speech) },
      pitch: voicePitch,
    },
  })
  const friendRef = useRef(friend)
  friendRef.current = friend
  // お客さんと LaRa（LuRu を選んだ人は LuRu）の会話: スイッチが入っているビルドだけ。
  // LaRa をタップすると、ひとことと同時に、下に入力欄が出る。
  // 見本の会員証（お店の人のログイン）では、スイッチが切れていても試せる: お店の LaRa が答える（お客さんのデータベースは使わない）
  const preview = useClubPreview()
  // 話せるのは、会話のスイッチが入っているとき。見本の会員証は、お店の LaRa が答えるので、LaRa が主役のときだけ（LuRu の声は、お客さんの受け口にしか無い）
  const talkOn = !!member && (preview ? talker === 'lara' : CLUB_TALK)
  const talkOnRef = useRef(talkOn)
  talkOnRef.current = talkOn
  // 黒板: タップすると、お店の時間を言う（お店のカレンダー。つづけてタップしたら、いつものひとことと、かわりばんこ）
  const { calendar } = usePublicCalendar()
  const boardTaps = useRef(0)
  const boardRef = useRef<() => Say | null>(() => null)
  boardRef.current = () => (calendar && boardTaps.current++ % 2 === 0 ? boardSay(calendar, voiceSpeaker()) : null)
  const talk = useClubTalk({ who: player.kid?.id ?? null, can: canDo, preview: !!preview, speaker: talker })
  const talkUi = useTalkScene({
    talk, sceneRef, boxRef: ref, doAct,
    onOpen: () => { cutBubble(); friendRef.current.hush(); greetedRef.current = true },
    voice: (text) => sound.voice(text, voicePitch()),
  })
  const talkRef = useRef(talkUi)
  talkRef.current = talkUi
  talkingNow.current = talkUi.on
  /** 画面がほかのことをしている・だれかがしゃべっている（LaRa は、お知らせを言い出さない） */
  const busy = () => fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingNow.current() || !!bubbleRef.current || !greetedRef.current || friendRef.current.saying()
  /** 上に加えて、LaRa が寝ている（案内は、起きているときに） */
  const busyOrAsleep = () => { const st = sceneRef.current?.residentStatus(); return busy() || !st || st.sleeping || st.waking }
  // 花壇: スタンプ 1 個でひとつ咲く。前に見たときより咲いていたら、花壇が見えているときにぽんと咲いて、LaRa が教えてくれる（寝ているときは咲くだけ）
  const garden = useGardenGrowth(sceneRef, visits ? clubGarden(total) : null, {
    seenKey: 'lara.club.gardenSeen', start: clubGarden(0), still: !!reduced,
    busy,
    onNews: (news, scene) => { const st = scene.residentStatus(); if (!st.sleeping && !st.waking) say(scene, gardenGrewLine(news)) },
  })
  // テラスの家具: 来店スタンプがふえると、ひとつずつ届く。届いたら、テラスが見えているときにぽんと出て、LaRa が教えてくれる
  // （見えていなければ 1 日 1 回「テラスに何か届いたよ」と言って、外に出たときに LaRa が案内する）
  const terrace = useTerraceGrowth(sceneRef, visits ? clubTerrace(total) : null, {
    seenKey: 'lara.club.terraceSeen', hintKey: 'lara.club.terraceHint', day, still: !!reduced,
    busy: busyOrAsleep,
    onNews: (arrived, scene) => say(scene, terraceNewLine(arrived)),
    // 「外をタップして」も言うので、おさんぽの案内は、もういらない
    onHint: (scene) => { learnOut(); say(scene, terraceHintLine()) },
  })
  // 花束: 花壇がぜんぶ咲いたあとは、スタンプ 1 個で、花束がひとつ（テラスの知らせが先）
  const bouquets = useBouquets(sceneRef, visits ? clubBouquets(total) : null, {
    seenKey: 'lara.club.bouquetSeen', still: !!reduced,
    busy: () => busyOrAsleep() || terrace.pending(),
    onNews: (news, scene) => say(scene, bouquetLine(news)),
  })
  // 四季: 花壇の植えかえ・桜・紅葉に、1 回だけ気づく
  useSeasonTurn(sceneRef, { who: 'club', day, busy: () => busyOrAsleep() || terrace.pending(), bloom: () => gardenLook(garden()) !== 'bare', onNews: (news, scene) => say(scene, seasonLine(news)) })
  // LaRa の木: みんなのスタンプの合計で育つ（だれの島にも、同じ木）。見せ方はテラスの家具と同じで、テラスの知らせが先
  const tree = useTreeGrowth(sceneRef, useTreeVisits(!!member, preview ? PREVIEW_TREE : null), {
    seenKey: 'lara.club.treeSeen', hintKey: 'lara.club.treeHint', day, still: !!reduced,
    busy: () => busyOrAsleep() || terrace.pending(),
    onNews: (news, scene) => say(scene, treeNewLine(news)),
    onHint: (scene) => { learnOut(); say(scene, treeHintLine()) },
  })
  // 指で見まわす（360°）: いつもの向きから動いたら「向きを戻す」を出す。まだ回したことがない人には、LaRa がはじめの 1 回だけ教える
  const look = useLookAround(sceneRef, {
    hintKey: 'lara.club.lookHint', remake: reduced,
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, lookHintLine()),
  })
  const { onLook, lookBottom } = look
  // ボタンの無い操作: 外をタップするとおでかけすることも、はじめの 1 回だけ教える（自分でできた人には言わない）
  const learnOut = useFirstHint(sceneRef, {
    lesson: 'out', hintKey: 'lara.club.outHint', after: 12_000, remake: reduced,
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, outHintLine()),
  })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const scene = new ShopScene(el, {
      reducedMotion: !!reduced,
      assets: { wordmark: WORDMARK, poster: LOGO_FULL },
      onTap: (h) => {
        if (h === 'ball') { greetedRef.current = true; return }   // ボール: 3D の側で、LaRa がやってきて、こっちへける（onBall）
        if (h === 'friend') { greetedRef.current = true; friendRef.current.tap(scene); return }   // 遊びに来た友達: 宮崎弁でひとこと
        if (h === 'treasure' || h === 'drift') return   // 浜辺に落ちているものは、3D の側で LaRa が拾いに行く（onFind）。流れついたものは onDrift
        // 外のお店のドア: LaRa にお店へ戻ってもらう
        if (h === 'door') { scene.goInside(); return }
        // 桟橋の釣り竿: 釣りを始める
        if (h === 'pier') { startFishRef.current(); return }
        // お店の前のガチャ: 始める・始まっていたら、まわす
        if (h === 'gacha') { tapGachaRef.current(); return }
        // はたけ: 畑の画面へ（始まったら、うねのタップは onFarm）
        if (h === 'farm') { startFarmRef.current(); return }
        // 友だちの旗: だれの旗か、教える
        if (h === 'flags') { tapFlagsRef.current(); return }
        // 見はらし台: ぼうえんきょうをのぞく
        if (h === 'scope') { startScopeRef.current(); return }
        // 小島: たからさがし（始まったら、砂のタップは onIsle）
        if (h === 'isle') { startIsleRef.current(); return }
        // かくれんぼの切りかぶ（始まったら、島のタップは onHide）
        if (h === 'hide') { startHideRef.current(); return }
        // カウンターのショーケース: おかしづくり（始まったら、おかしのタップは onSweet）
        if (h === 'sweets') { startSweetsRef.current(); return }
        // 浜辺のバケツと、すなのお城: お城づくり（始まったら、お城をさわるたびに tapCastle）
        if (h === 'castle') { startCastleRef.current(); return }
        // テラスのおくの青いテント: 星つなぎ（始まったら、星をさわるたびに touch）
        if (h === 'stars') { startStarsRef.current(); return }
        // 浜辺の、流木の台の貝がら: 音あそび（始まったら、たたくたびに tap）
        if (h === 'tunes') { startTunesRef.current(); return }
        // 東の浜辺の、たこの台: たこあげ
        if (h === 'kites') { startKitesRef.current(); return }
        // 浜辺の、たて長の板: ころころコース
        if (h === 'rolls') { startRollsRef.current(); return }
        // カウンターの、コーヒーのきかい: お絵かきラテ
        if (h === 'latte') { startLatteRef.current(); return }
        // 原っぱの立て札: 物を置く画面へ
        if (h === 'yard') { startYardRef.current(); return }
        greetedRef.current = true
        const st = scene.residentStatus()
        if (h === 'resident') {
          const now = Date.now(), taps = tapsRef.current
          taps.n = now - taps.at < 5000 ? taps.n + 1 : 1; taps.at = now
          const words = tapLine(voiceCtx(st), taps.n, !st.arrived)
          // 話せるビルドでは、しゃべるのと同時に会話が始まる（釣り・夜空・模様替えの間は、ひとことだけ）
          if (talkOnRef.current && !fishOnRef.current && !skyOnRef.current && !roomEditRef.current) talkRef.current.tap(words.filter(Boolean).join('\n'))
          else say(scene, words)
          return
        }
        // 家具と花壇: ページは開かない。LaRa がそのことをひとこと（寝ているときは起こさない）
        if (!st.sleeping && !st.waking) say(scene, h === 'garden' ? gardenTapLine(gardenLook(garden()), bouquets()) : h === 'tree' ? treeTapLine(treeStage(tree.shown() ?? 0)) : (h === 'menu' && boardRef.current()) || placeLine(h))
      },
      // 話している間に、ほかの所をタップ: 会話をしまう（書きかけ・考え中なら、しまわない）
      onAway: () => talkRef.current.away(),
      // なでた: 気持ちよさそうにひとこと
      onPet: (asleep) => { greetedRef.current = true; say(scene, petLine(asleep)) },
      // ボールをこっちへけった: はじめの 1 回と、続いたとき・記録を抜いたときに、ひとこと
      onBall: (n) => { const words = ballLine(n, noteRally(playKeys(shopRef.current ?? 0).ball, n)); if (words) say(scene, words) },
      // 浜辺に落ちていたものを拾った: この端末に覚えて（会員証のページに並ぶ）、LaRa が拾ってきたときはひとこと
      onFind: (byLara) => {
        const at = shopRef.current
        if (at === null) return
        const got = pickFind(at, dayRef.current)
        setFoundOn(dayRef.current)
        if (!got) return
        // たからものを拾った日は、貝がらももらえる（1 日 1 回）
        const more = takeFindShells(playKeys(at).shells, dayRef.current)
        toastRef.current(`${got.emoji} ${got.name}を拾った！会員証に入れたよ${more ? `。貝がらも ${more} こ` : ''}`, 'success')
        if (byLara) say(scene, [itemLine(`find.${got.id}`, got.line)])
      },
      onArea: (a) => setArea(a),
      onLook, lookBottom, onCall: learnOut,
      onSound: (e) => sound.play(e),
      onFriend: (e) => friendRef.current.onEvent(scene, e),
      onContextLost: () => onLostRef.current(),
      onDrift: (id) => driftRef.current(id),
      onFarm: (bed) => tapBedRef.current(bed),
      onScope: (s) => scopeSignRef.current(s),
      onIsle: (x, z) => isleRef.current.tap(x, z),
      onDug: (x, z) => isleRef.current.dug(x, z),
      onHide: (e) => seekRef.current.onHide(e),
      onSweet: (u, v) => tapSweetRef.current(u, v),
      onCastle: (cell) => tapCastleRef.current(cell),
      onStars: (kind, i) => touchStarRef.current(kind, i),
      onTunes: (i, late) => tapKaiRef.current(i, late),
      onKites: (e) => kitesEventRef.current(e),
      onRolls: (e) => rollsEventRef.current(e),
      onLatte: (e) => latteEventRef.current(e),
      // くしゃみ・つまずく・本を見つけた・カモメ・流れ星 などの直後に、ときどきひとこと
      onSay: (e) => {
        // 開いてすぐは、あいさつが先（つまずいた「てへ。」が、来たばかりの人へのひとことめにならないように）
        if (!reduced && !greetedRef.current) return
        if (fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingNow.current() || bubbleRef.current || friendRef.current.saying() || Math.random() > 0.8) return
        const l = eventLine(e, weatherRef.current?.now.sky === 'rain')
        if (l) say(scene, l)
      },
    })
    setArea('inside')
    scene.setMode(partRef.current)
    scene.setWeather(weatherRef.current ? { sky: weatherRef.current.now.sky, fall: weatherRef.current.now.fall } : null)
    scene.setResidentOutfit(outfitRef.current)
    scene.setResidentKind(talkerRef.current)
    scene.setResident(true)
    scene.setCounts({ ...worldCounts(totalRef.current), garden: garden(), terrace: terrace.shown(), tree: tree.shown(), bouquets: bouquets() })
    friendRef.current.forget()   // 作り直した世界には、友達はもういない
    sceneRef.current = scene
    const w = window as unknown as { __lara?: ShopScene }
    w.__lara = scene   // デバッグ・確認用
    return () => { scene.dispose(); sceneRef.current = null; if (w.__lara === scene) delete w.__lara }
  }, [reduced, garden, terrace, tree, bouquets, onLook, lookBottom, learnOut])
  // 浜辺に 1 日 1 つ落ちているもの: 画面に見えている砂浜のどこかに置く（会員が分かるまで・今日もう拾っていたら置かない）
  useBeachFind(sceneRef, ref, {
    day, waiting: shop !== null && (foundOn ?? readFinds(shop).pickedOn) !== day, remake: reduced, hintKey: 'lara.club.findHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, findHintLine()),
  })

  // 桟橋の釣り: 図鑑はお店ごとにこの端末に覚える。スタンプを押した日は、えさがふえて、ふしぎな生きものがまじる。
  // まだ釣りをしたことがない人には、LaRa がはじめの 1 回だけ教える
  const fishing = useFishing(sceneRef, {
    storeKey: keys?.fish ?? null, shellKey: keys?.shells ?? null,
    day, visited: stampedToday, still: !!reduced, remake: reduced,
    sea: () => ({ part: partRef.current, sky: weatherRef.current?.now.sky ?? 'clear', month: new Date().getMonth() + 1 }),
    hintKey: 'lara.club.fishHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, fishHintLine()),
  })
  // 貝がらとカタログ: お店ごとにこの端末に覚える。釣り・浜辺のたからもの・スタンプを押した日のおまけでたまる
  const shells = useShells(sceneRef, {
    storeKey: keys?.shells ?? null, fishKey: keys?.fish ?? null,
    day, visited: stampedToday, remake: reduced, hintKey: 'lara.club.shellHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, shellHintLine()),
  })
  // 来店ガチャ: スタンプ 1 個で 1 回。出るのはアプリの中のものだけ。何回まわしたかはお店ごとに覚える
  const gacha = useGacha(sceneRef, {
    storeKey: keys?.gacha ?? null, shellKey: keys?.shells ?? null,
    book: shells.book, day, total: visits ? total : null, seed: `club/${shop ?? 0}`, still: !!reduced, remake: reduced, hintKey: 'lara.club.gachaHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, gachaHintLine()),
  })
  // はたけ: たねをまいて、何日かしたらとれる。家族でいっしょのお店なら、畑もいっしょ
  const farm = useFarm(sceneRef, {
    storeKey: keys?.farm ?? null, shellKey: keys?.shells ?? null, day, seed: `club/${shop ?? 0}`, remake: reduced, hintKey: 'lara.club.farmHint', readyKey: 'lara.club.farmReady',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, farmHintLine()),
    onReady: (scene) => say(scene, farmReadyLine()),
  })
  // 見はらし台のぼうえんきょう: 時間・本物の天気・きせつで、見えるものがかわる。家族でいっしょのお店なら、見えるものも、見つけたものもいっしょ
  const scope = useScope(sceneRef, {
    storeKey: keys?.scope ?? null, shellKey: keys?.shells ?? null, day, seed: `club/${shop ?? 0}`, remake: reduced, hintKey: 'lara.club.scopeHint',
    now: () => ({ part: partRef.current, sky: weatherRef.current?.now.sky ?? 'clear', month: Number(day.slice(5, 7)), moon: moonAt(new Date()).lit > 0.5 }),
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, scopeHintLine()),
  })
  // 小島のたからさがし: 橋をわたった先の砂に、毎日 3 つうまっている。家族でいっしょのお店なら、うまっている所も、見つけたものもいっしょ
  const isle = useIsle(sceneRef, {
    storeKey: keys?.isle ?? null, shellKey: keys?.shells ?? null, day, seed: `club/${shop ?? 0}`, remake: reduced, hintKey: 'lara.club.isleHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, isleHintLine()),
  })
  // かくれんぼ: LaRa は島のどこかに、LuRu はヤシの木のとなりに、かくれる（お店側と LaRa Club で同じ遊び）
  const hide = useHide(sceneRef, {
    storeKey: keys?.hide ?? null, shellKey: keys?.shells ?? null, day, remake: reduced, hintKey: 'lara.club.hideHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, hideHintLine()),
    onJoin: () => friendRef.current.join(talker === 'luru' ? 'lara' : 'luru'),
  })
  // LaRa とおかしづくり: 作ったおかしは、カウンターのショーケースに並ぶ（お店側と LaRa Club で同じ遊び）
  const sweets = useSweets(sceneRef, {
    storeKey: keys?.sweets ?? null, shellKey: keys?.shells ?? null, day, remake: reduced, hintKey: 'lara.club.sweetsHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, sweetsHintLine()),
  })
  // すなのお城づくり: 作ったお城は、浜辺にずっと立っている（お店側と LaRa Club で同じ遊び）
  const castle = useCastle(sceneRef, {
    storeKey: keys?.castle ?? null, shellKey: keys?.shells ?? null, day, remake: reduced, hintKey: 'lara.club.castleHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, castleHintLine()),
  })
  // 星つなぎ: 作った星座は、テントの板と、はれた夜の空に出る（お店側と LaRa Club で同じ遊び）
  const stars = useStars(sceneRef, {
    storeKey: keys?.stars ?? null, shellKey: keys?.shells ?? null, day, remake: reduced, hintKey: 'lara.club.starsHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, starsHintLine()),
  })
  // 貝がらの音あそび: いちばんあたらしい歌は、LaRa がおさんぽのとちゅうで鳴らしている（お店側と LaRa Club で同じ遊び）
  const tunes = useTunes(sceneRef, {
    storeKey: keys?.tunes ?? null, shellKey: keys?.shells ?? null, day, remake: reduced, hintKey: 'lara.club.tunesHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, tunesHintLine()),
  })
  // たこあげ: あげたたこは、島の空にずっと浮かんでいる（お店側と LaRa Club で同じ遊び）。風は、本物の宮崎の風
  const kites = useKites(sceneRef, {
    storeKey: keys?.kites ?? null, shellKey: keys?.shells ?? null, day, remake: reduced, hintKey: 'lara.club.kitesHint',
    now: () => ({ part: partRef.current, sky: weatherRef.current?.now.sky ?? 'clear', month: Number(day.slice(5, 7)) }),
    wind: weather?.now.wind ?? null,
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, kitesHintLine()),
  })
  // ころころコース: 浜べの板は、いちばんあたらしいコースのまま（お店側と LaRa Club で同じ遊び）
  const rolls = useRolls(sceneRef, {
    storeKey: keys?.rolls ?? null, shellKey: keys?.shells ?? null, day, remake: reduced, hintKey: 'lara.club.rollsHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, rollsHintLine()),
  })
  // お絵かきラテ: カウンターの小さなカップは、いちばんあたらしい絵のまま（お店側と LaRa Club で同じ遊び）
  const latte = useLatte(sceneRef, {
    storeKey: keys?.lattes ?? null, shellKey: keys?.shells ?? null, day, remake: reduced, hintKey: 'lara.club.latteHint',
    busy: busyOrAsleep,
    onHint: (scene) => say(scene, latteHintLine()),
  })
  // 模様替え: カタログで買った家具やかべ紙を、お店の中に自分で置く（置き方は、お店ごとにこの端末に覚える）
  const room = useRoom(sceneRef, {
    storeKey: keys?.room ?? null, shellKey: keys?.shells ?? null,
    owned: shells.book.owned, remake: reduced, hintKey: 'lara.club.roomHint',
  })
  // 原っぱに物を置く: カタログで買った物・ガチャの物を、好きなマスに自分で置く
  const yard = useYard(sceneRef, {
    storeKey: keys?.yard ?? null, shellKey: keys?.shells ?? null,
    owned: shells.book.owned, remake: reduced, hintKey: 'lara.club.yardHint',
  })
  useEffect(() => { roomEditRef.current = room.edit || yard.edit })
  // 季節と行事（お店側と同じ）: 夜空を見る・行事の日の飾りとおくりもの・あらしのあとに流れついたもの。お店ごとに覚える
  const seasons = useSeasons(sceneRef, {
    mine: stars.newest,
    storeKey: keys?.events ?? null, shellKey: keys?.shells ?? null,
    day, weather, remake: reduced,
    busy,
    canSay: () => { const st = sceneRef.current?.residentStatus(); return !!st && !st.sleeping && !st.waking },
    say: (scene, lines) => say(scene, lines),
    toast: (text) => toast(text, 'success'),
  })
  useEffect(() => { skyOnRef.current = seasons.sky.watching; driftRef.current = seasons.drift.pick })
  const [catalogOpen, setCatalogOpen] = useState(false)
  /** カタログで買ったあと: カタログを閉じて、置かれたところを見せる。LaRa が起きていたらひとこと */
  function onBought(item: ShopItem) {
    setCatalogOpen(false)
    const scene = sceneRef.current
    let wait: number
    const lines = [itemLine(`shop.${item.id}`, item.line)]
    if (isRoomKind(item.kind)) {
      // お店の中のもの: 家具とかべ飾りは空いている場所に置かれ、かべ紙・ゆか・ラグはすぐ替わる。LaRa が外にいるときは、少しの間お店の中を見せる
      const put = room.bought(item)
      wait = put.wait
      const piece = item.kind === 'furn' || item.kind === 'art'
      toast(!piece ? `${item.name}に替えたよ` : put.slot ? `${item.name}を、${put.slot.name}に置いたよ` : `${item.name}は、しまってあるよ。「模様替え」で置いてね`, 'success')
      if (piece && !put.slot) sound.play({ kind: 'emote', ch: '☆' })
      // はじめての家具: 「模様替え」で場所を変えられることを、1 回だけ教える
      if (piece && room.hintOnce()) lines.push(...roomHintLine())
    } else if (item.kind === 'yard') {
      // 原っぱのもの: 空いているところに 1 つ置いて、カメラが見に行く。のこりは、立て札から自分で置く
      const put = yard.bought(item)
      wait = put.wait
      toast(put.piece ? `${item.name}を、原っぱに置いたよ` : `原っぱがいっぱいなので、${item.name}はしまってあるよ`, 'success')
      if (yard.hintOnce()) lines.push(...yardHintLine())
    } else if (item.kind === 'wear') {
      // ガチャで出た、身につけるもの: もう付けているので、LaRa のそばへ寄って見せる
      wait = scene?.showResident() ?? 0
    } else {
      toast(item.kind === 'float' ? `${item.name}に替えたよ` : `${item.name}を、${item.where}に置いたよ`, 'success')
      // 飾りは、カメラがそこへ寄って、ぽんと現れる
      wait = item.kind === 'decor' && scene ? scene.showDecor(item.id) : 0
    }
    if (!scene) return
    // LaRa のひとことは、いつもの眺めに戻ってから（寝ているとき・釣りの間は言わない）
    if (wait) {
      // LaRa は画面からいなくなるので、出ている吹き出しはしまう
      for (const id of seqRef.current) window.clearTimeout(id)
      seqRef.current = []
      window.clearTimeout(hideRef.current)
      bubbleRef.current = null
      setBubble(null)
      awayUntil.current = Date.now() + wait + 400
    }
    window.clearTimeout(boughtTimer.current)
    boughtTimer.current = window.setTimeout(() => {
      const st = sceneRef.current?.residentStatus()
      if (sceneRef.current === scene && st && !st.sleeping && !st.waking && !fishOnRef.current && !skyOnRef.current) say(scene, lines)
    }, wait ? wait + 500 : 0)
  }
  const boughtTimer = useRef(0)
  /** カメラが飾りを見に出かけていて、LaRa が画面にいない間（この時刻まで） */
  const awayUntil = useRef(0)
  useEffect(() => () => window.clearTimeout(boughtTimer.current), [])
  /** 釣りを始める（「つり」のボタンと、桟橋の釣り竿のタップ）。会員が分かるまでは始めない */
  function startFishing() {
    if (!fishing.ready) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    // 見に出かける LaRa の「いってきます」が、桟橋を向いた画面に出ないように、先に「釣りの間」にしておく
    fishOnRef.current = true
    fishing.start()
  }
  /** ガチャを始める（機械のタップと、会員証の「ガチャ」から） */
  function startGacha() {
    if (!gacha.ready) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    gacha.start()
  }
  /** 出ている吹き出しを、しまう（カメラが機械や畑へ寄るので） */
  function hushNow() {
    for (const id of seqRef.current) window.clearTimeout(id)
    seqRef.current = []; window.clearTimeout(hideRef.current); bubbleRef.current = null; setBubble(null)
  }
  /** 畑の画面を始める（畑のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startFarm() {
    if (!farm.ready || farm.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    farm.start()
  }
  /** ぼうえんきょうをのぞく（見はらし台のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startScope() {
    if (!scope.ready || scope.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    scope.start()
  }
  /** 小島のたからさがしを始める（小島のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startIsle() {
    if (!isle.ready || isle.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    isle.start()
  }
  /** かくれんぼを始める（切りかぶのタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startHide() {
    if (!hide.ready || hide.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    hide.start()
  }
  /** おかしづくりを始める（カウンターのショーケースのタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startSweets() {
    if (!sweets.ready || sweets.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    sweets.start()
  }
  /** お城づくりを始める（浜辺のバケツか、お城のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startCastle() {
    if (!castle.ready || castle.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    castle.start()
  }
  /** 星つなぎを始める（テラスのおくの青いテントのタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startStars() {
    if (!stars.ready || stars.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    stars.start()
  }
  /** 音あそびを始める（浜辺の貝がらの台のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startTunes() {
    if (!tunes.ready || tunes.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); kites.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    tunes.start()
  }
  /** たこあげを始める（東の浜辺の、たこの台のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startKites() {
    if (!kites.ready || kites.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); rolls.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    kites.start()
  }
  /** ころころコースを始める（浜辺の、たて長の板のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startRolls() {
    if (!rolls.ready || rolls.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); latte.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    rolls.start()
  }
  /** お絵かきラテを始める（カウンターの、コーヒーのきかいのタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startLatte() {
    if (!latte.ready || latte.on) return
    talkRef.current.leave()
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop()
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    latte.start()
  }
  useEffect(() => { startFarmRef.current = startFarm; tapBedRef.current = farm.tap; startScopeRef.current = startScope; scopeSignRef.current = scope.sign; startIsleRef.current = startIsle; isleRef.current = isle; startHideRef.current = startHide; seekRef.current = hide; startSweetsRef.current = startSweets; tapSweetRef.current = sweets.tap; startCastleRef.current = startCastle; tapCastleRef.current = castle.tap; startStarsRef.current = startStars; touchStarRef.current = stars.touch; startTunesRef.current = startTunes; tapKaiRef.current = tunes.tap; startKitesRef.current = startKites; kitesEventRef.current = kites.event; startRollsRef.current = startRolls; rollsEventRef.current = rolls.event; startLatteRef.current = startLatte; latteEventRef.current = latte.event })
  useEffect(() => { fishOnRef.current = fishing.on || gacha.on || farm.on || scope.on || isle.on || hide.on || sweets.on || castle.on || stars.on || tunes.on || kites.on || rolls.on || latte.on; startFishRef.current = startFishing; tapGachaRef.current = () => { if (gacha.on) gacha.turn(); else startGacha() } })
  // 会員証の「ガチャ」から来たとき: 会員とスタンプが読めたら、すぐ始める（1 回だけ）
  const [params, setParams] = useSearchParams()
  const wantGacha = params.has('gacha')
  useEffect(() => {
    if (!wantGacha || !gacha.ready) return
    const id = window.setTimeout(() => { setParams({}, { replace: true }); if (!fishOnRef.current && !roomEditRef.current) tapGachaRef.current() }, 700)
    return () => window.clearTimeout(id)
  }, [wantGacha, gacha.ready, setParams])
  /** 模様替えを始める（釣りの途中なら、釣りは終える） */
  function startRoomEdit() {
    talkRef.current.leave()
    if (fishOnRef.current) { fishing.stop(); gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop() }
    if (skyOnRef.current) stopSky()
    room.start()
  }
  /** 原っぱに物を置く画面を始める（釣りの途中・話の途中なら、それを閉じてから） */
  function startYardEdit() {
    if (!yard.ready) return
    talkRef.current.leave()
    if (fishOnRef.current) { fishing.stop(); gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop() }
    if (skyOnRef.current) stopSky()
    yard.start()
  }
  const startYardRef = useRef(startYardEdit)
  useEffect(() => { startYardRef.current = startYardEdit })
  /** 夜空を見る（釣りの途中なら、釣りは終える） */
  function startSky() {
    talkRef.current.leave()
    if (fishOnRef.current) { fishing.stop(); gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop() }
    greetedRef.current = true
    skyOnRef.current = true
    seasons.sky.start()
  }
  function stopSky() {
    skyOnRef.current = false
    seasons.sky.stop()
  }

  /** さそわれたら、LaRa がいま本当に始められること（友だちを呼ぶのは、お客さんのお店では、まだ無い） */
  function canDo(): LaraAct[] {
    const scene = sceneRef.current
    if (!scene) return []
    return [...scene.playable(), ...(fishing.ready && !fishing.on ? ['fish' as const] : []), ...(farm.ready && !farm.on ? ['farm' as const] : []), ...(scope.ready && !scope.on ? ['lookout' as const] : []), ...(isle.ready && !isle.on && isle.left ? ['isle' as const] : []), ...(hide.ready && !hide.on ? ['hide' as const] : []), ...(sweets.ready && !sweets.on ? ['sweets' as const] : []), ...(castle.ready && !castle.on ? ['castle' as const] : []), ...(stars.ready && !stars.on ? ['stars' as const] : []), ...(tunes.ready && !tunes.on ? ['tunes' as const] : []), ...(kites.ready && !kites.on ? ['kites' as const] : []), ...(rolls.ready && !rolls.on ? ['rolls' as const] : []), ...(latte.ready && !latte.on ? ['latte' as const] : []), ...(seasons.sky.open ? ['sky' as const] : [])]
  }
  /** さそいにのって、本当に始める */
  function doAct(a: LaraAct) {
    const scene = sceneRef.current
    if (!scene) return
    if (a === 'outside') scene.goOutside()
    else if (a === 'inside') scene.goInside()
    else if (a === 'fish') startFishing()
    else if (a === 'sky') startSky()
    else if (a === 'farm') startFarm()
    else if (a === 'lookout') startScope()
    else if (a === 'isle') startIsle()
    else if (a === 'hide') startHide()
    else if (a === 'sweets') startSweets()
    else if (a === 'castle') startCastle()
    else if (a === 'stars') startStars()
    else if (a === 'tunes') startTunes()
    else if (a === 'kites') startKites()
    else if (a === 'rolls') startRolls()
    else if (a === 'latte') startLatte()
    else if (a === 'treasure') scene.fetchTreasure()
    else if (a === 'ball') scene.askBall()
    else if (a === 'dance') scene.askDance()
  }

  /** セリフを選ぶための今の様子。お店の数字（レシピ・ネタ・記録）は渡さない */
  function voiceCtx(st: ResidentStatus): VoiceCtx {
    const d = new Date()
    return {
      activity: st.activity, life: st.life, hour: st.hour, sleeping: st.sleeping, waking: st.waking, worried: false,
      outfit: outfitRef.current, month: d.getMonth() + 1, weekday: d.getDay(),
      inbox: 0, answers: 0, recipes: 0, clips: 0, streak: 0, menuToday: false,
      weather: weatherRef.current ? { sky: weatherRef.current.now.sky, temp: weatherRef.current.now.temp } : null,
      stamps: stampsRef.current,
    }
  }
  /** LaRa の頭の上に吹き出しを出す。並びは 1 つずつ続けて出し、最後のが消えるまで歩き出さない。画面の端で切れないよう左右を寄せる */
  function say(scene: ShopScene, lines: Say) {
    const texts = lines.filter(Boolean)
    if (!texts.length) return
    // 話している間: 吹き出しを 2 つ出さない。ひとことは、会話のつづきになる（返事が出ているときは、言わない）
    if (talkingNow.current()) { talkRef.current.tap(texts.join('\n')); return }
    for (const id of seqRef.current) window.clearTimeout(id)
    seqRef.current = []
    // 友達がしゃべっている途中なら、そちらは切り上げる（タップの返事などは、すぐ言いたいので）
    friendRef.current.hush()
    const start = () => {
      window.clearTimeout(hideRef.current)
      const show = (text: string) => {
        const pos = scene.residentScreenPos(), box = ref.current?.getBoundingClientRect()
        if (!pos || !box) return
        sound.voice(text, voicePitch())
        const half = Math.min(BUBBLE_MAX / 2 + 16, box.width / 2)
        const next = { text, x: Math.min(Math.max(pos.x - box.left, half), box.width - half), y: pos.y - box.top }
        // 「いましゃべっている」は、画面が描き直されるのを待たずにすぐ伝える（その一瞬に、ひとりごとが上からかぶさって大事なひとことを消さないように）
        bubbleRef.current = next
        setBubble(next)
      }
      let at = 0
      texts.forEach((text, i) => {
        if (i === 0) show(text)
        else seqRef.current.push(window.setTimeout(() => show(text), at))
        at += bubbleMs(text)
      })
      hideRef.current = window.setTimeout(() => setBubble(null), at)
      laraSaying.current = Date.now() + at
      scene.holdResident(at / 1000 + 0.5)
    }
    // カタログで買った飾りを見に、カメラが出かけている間は言わない（LaRa が画面にいない）。いつもの眺めに戻ってから言う
    const away = awayUntil.current - Date.now()
    if (away > 0) seqRef.current.push(window.setTimeout(() => { if (sceneRef.current === scene) start() }, away + 50))
    else start()
  }

  // まわりの音: この画面にいる間だけ。お店の中では波が遠くにかすかに、外では近くに。夜は虫の声
  useEffect(() => { sound.activate(true); return () => sound.activate(false) }, [])
  useEffect(() => { sound.ambient({ outside: area === 'outside' || area === 'going-in' ? 1 : 0, night: part === 'night', rain: sky === 'rain' ? fall : 0 }) }, [area, part, sky, fall])
  // 天気・スタンプの数・服が変わったら、お店に映す
  useEffect(() => { sceneRef.current?.setWeather(weather ? { sky, fall } : null) }, [weather, sky, fall])
  useEffect(() => { sceneRef.current?.setCounts(worldCounts(total)) }, [total])
  useEffect(() => { outfitRef.current = outfit; sceneRef.current?.setResidentOutfit(outfit) }, [outfit])

  // 友だちの旗: 友だちが「今いるよ」を見せてくれている間だけ、お店の前に立つ（club/friendFlags.ts）。LaRa から言いだすことはしない
  const friendList = useFriends('slow'), whose = player.kid?.id ?? null
  const flags = useMemo(() => flagFriends(friendList, whose, jstDay(Date.now())), [friendList, whose])
  useEffect(() => { sceneRef.current?.setFriendFlags(flagsFor(flags)) }, [flags, reduced])
  function tapFlags() {
    const scene = sceneRef.current
    if (!scene || !flags.length) return
    greetedRef.current = true
    const st = scene.residentStatus(), words = flagSay(flags, talker)
    // 寝ているときは、起こさない（下に出すだけ）
    if (st.sleeping || st.waking) toast(words.join('。'))
    else say(scene, words)
  }
  useEffect(() => { tapFlagsRef.current = tapFlags })

  // ひとりごと: 開いて 2.5〜4 秒後に最初のあいさつ、その後は 20〜40 秒おき（寝ているときは寝言をもっとまれに）。
  // LaRa が止まっているときだけ。吹き出しが出ているとき、画面が隠れているとき、動きを減らす設定のときは出さない
  useEffect(() => {
    if (reduced) return
    const last = readSeen(), gap = Date.now() - last
    const away = !last || metRef.current ? 'normal' : gap > 2 * 86400_000 ? 'long' : gap < 10 * 60_000 ? 'soon' : 'normal'
    const opened = Date.now()
    let id = 0
    const speak = () => {
      const scene = sceneRef.current
      const st = scene?.residentStatus()
      // あいさつは、歩いている途中でも立ち止まって言う。開いてすぐのときだけ（遅れて出ると、来たばかりのように聞こえる）
      const greet = !greetedRef.current && Date.now() - opened < 12_000
      if (!scene || !st || document.hidden || fishOnRef.current || skyOnRef.current || talkingNow.current() || bubbleRef.current || friendRef.current.saying() || !(st.arrived || st.sleeping || greet)) { id = window.setTimeout(speak, greet ? 1000 : 4000); return }
      greetedRef.current = true
      const ctx = voiceCtx(st)
      say(scene, greet ? greetLine(ctx, away) : monologue(ctx))
      id = window.setTimeout(speak, st.sleeping ? 40000 + Math.random() * 30000 : 20000 + Math.random() * 20000)
    }
    id = window.setTimeout(speak, 2500 + Math.random() * 1500)
    return () => window.clearTimeout(id)
  }, [reduced])

  // 友達が遊びに来る: 昼間に、日に 1 回だけ。来店のスタンプを押した日は、かならず来る（スタンプが読めるまでは決めない）。
  // 釣り・夜空・模様替え・シートの間は、終わるまで待つ
  const known = !!visits
  useEffect(() => {
    if (reduced || !known || !friendHours(new Date().getHours())) return
    const c = visitorsOf(talker).find((f) => (stampedToday ? !visitedOn(f.id, today(), CLUB_VISIT_KEY) : planVisit(f.id, VISIT_CHANCE.often, today(), CLUB_VISIT_KEY)))
    if (!c) return
    let id = 0
    const come = () => {
      if (document.hidden || fishOnRef.current || skyOnRef.current || roomEditRef.current) { id = window.setTimeout(come, 4000); return }
      friendRef.current.visit(c.id)
    }
    id = window.setTimeout(come, 15_000 + Math.random() * 20_000)
    return () => window.clearTimeout(id)
  }, [reduced, known, stampedToday, talker])
  // デバッグ・確認用: window.__laraVisit('luru')。画面を離れたら消す
  useEffect(() => {
    const w = window as unknown as { __laraVisit?: (id: CharacterId) => void }
    w.__laraVisit = friend.visit
    return () => { delete w.__laraVisit }
  }, [friend.visit])

  // 開いている間は「最後に見た時刻」を更新（次に開いたときのあいさつ用）
  useEffect(() => {
    writeSeen()
    const id = window.setInterval(writeSeen, 60_000)
    document.addEventListener('visibilitychange', writeSeen)
    return () => { writeSeen(); window.clearInterval(id); document.removeEventListener('visibilitychange', writeSeen) }
  }, [])
  useEffect(() => () => { window.clearTimeout(hideRef.current); for (const id of seqRef.current) window.clearTimeout(id) }, [])
  // 開いたままでも、時間帯（朝・昼・夕・夜の灯り）と日付（服）が変わるように、ときどき見直す
  useEffect(() => {
    const tick = () => {
      setDay(today())
      const p = dayPart()
      if (p !== partRef.current) { partRef.current = p; sceneRef.current?.setMode(p); setPart(p) }
    }
    const id = window.setInterval(tick, 60 * 1000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])

  // お店の中にいる・外から帰ってくる途中（それ以外は「おみせ」を出す）
  const toOutside = area === 'inside' || area === 'going-in'

  /** ふだんの眺め（遊び・話・模様替えの間ではない）: 見わたすボタンを出す */
  const freeLook = !talkUi.talking && !fishing.on && !gacha.on && !farm.on && !scope.on && !isle.on && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && !seasons.sky.watching && !room.edit && !yard.edit
  return (
    <div className="fixed inset-0 z-10 bg-oat-50" data-testid="club-world">
      <div ref={ref} className="absolute inset-0" />
      {/* 空のかすみ: 上のふちを空の色でうっすら覆って、ボタンを見やすくする（お店の奥は海と空） */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28" style={{ background: `linear-gradient(to bottom, ${skyHaze(part, sky)}, transparent)` }} />
      {/* ぼうえんきょうをのぞいている間: 丸いレンズ（まわりを暗くする） */}
      <ScopeLens scope={scope} />

      {/* 上: 会員証へ戻る・いまの宮崎の空・音 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 pl-[max(16px,var(--safe-left))] pr-[max(16px,var(--safe-right))] pt-[calc(10px+var(--safe-top))]">
        <div className="flex flex-col items-start gap-2">
          <Link to="/" aria-label="会員証にもどる" className={FLOAT_BTN}><IconArrowLeft size={20} /> 会員証</Link>
          {/* 押すと LaRa が天気を教えてくれる */}
          {weather && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && <WeatherChip large who={getCharacter(talker).name} weather={weather} night={part === 'night'} onTap={() => {
            const scene = sceneRef.current
            if (!scene) return
            sound.play({ kind: 'click' })
            greetedRef.current = true
            say(scene, weatherReport(weather, { sleeping: scene.residentStatus().sleeping }))
          }} />}
          {/* いま持っている貝がら。押すとカタログ */}
          <ShellChip large shells={shells} onOpen={() => { sound.play({ kind: 'click' }); shells.opened(); setCatalogOpen(true) }} />
        </div>
        <div className="flex flex-col items-end gap-2">
          {/* 音を出す / 消す（波・足音・LaRa の声）。iPhone は本体の消音スイッチにも従う */}
          <button type="button" aria-label={soundOn ? '音を消す' : '音を出す'} aria-pressed={soundOn} data-testid="world-sound"
            className={cx(FLOAT_BTN, 'w-11 justify-center rounded-full px-0')} onClick={() => { updateSettings({ sound: !soundOn }); if (!soundOn) sound.play({ kind: 'click' }) }}>
            {soundOn ? <IconSound size={20} /> : <IconSoundOff size={20} />}
          </button>
          {/* 見わたす: まわす・島ぜんたい（動かすのは、世界をなぞるだけ）。遊びや話の間は出さない */}
          {freeLook && <LookPad sceneRef={sceneRef} onTap={() => sound.play({ kind: 'click' })} />}
        </div>
      </div>

      {/* LaRa の吹き出し */}
      <AnimatePresence>
        {bubble && !talkUi.talking && !yard.edit && (
          <motion.div key={bubble.text + bubble.x} role="status" aria-label={`${getCharacter(talker).name} のひとこと`} initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
            className="pointer-events-none absolute w-max -translate-x-1/2 -translate-y-full rounded-card border border-line bg-paper px-3 py-2 text-[14px] font-bold shadow-card"
            style={{ left: bubble.x, top: bubble.y - 8, maxWidth: BUBBLE_MAX }}>
            {bubbleLines(bubble.text).map((line, i) => <span key={i} className="block">{line}</span>)}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 話しかけたときの吹き出し（頭の上で、返事をする） */}
      <ClubTalkBubble ui={talkUi} talk={talk} name={getCharacter(talker).name} />

      {/* かくれんぼ: さがしている子がいるほうの矢じるし・「もういいかーい」の目かくし */}
      <HideArrow hide={hide} />
      <HideCount hide={hide} />

      {/* 遊びに来た友達（LuRu など）の吹き出し */}
      <FriendBubble bubble={friend.bubble} max={BUBBLE_MAX} className="text-[14px]" />

      {/* 下: することのボタン（多いときは上へ折り返す）。おでかけは、庭や浜辺をタップ（ボタンは置かない。はじめの 1 回だけ LaRa が教える） */}
      {!room.edit && !yard.edit && <div ref={look.low} className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 pb-[calc(12px+var(--safe-bottom))] pl-[max(16px,var(--safe-left))] pr-[max(16px,var(--safe-right))]">
        {/* LaRa をタップしただけの間は、ボタンを残す。入力欄にさわったら、すぐ送れる言葉に替わる */}
        {!seasons.sky.watching && !gacha.on && !farm.on && !scope.on && !isle.on && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && (!talkUi.talking || talkUi.casual) && <div className="flex flex-wrap-reverse items-end gap-2">
          {/* 見えないけれど、キーボードと読み上げでは押せる（3D の絵の中は、指でしかさわれないので） */}
          {talkOn && !talkUi.talking && !fishing.on && <button type="button" aria-label={`${getCharacter(talker).name} と話す`} className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); talkUi.open() }}><IconChat size={20} /> 話す</button>}
          {!fishing.on && toOutside && <button type="button" aria-label="そと（お店の外へ）" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); talkUi.leave(); sceneRef.current?.goOutside() }}><IconPalm size={20} /> そと</button>}
          {!fishing.on && gacha.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startGacha() }}>{GACHA_NAME}</button>}
          {!fishing.on && farm.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startFarm() }}>{FARM_NAME}</button>}
          {!fishing.on && scope.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startScope() }}>{SCOPE_NAME}</button>}
          {!fishing.on && isle.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startIsle() }}>{ISLE_NAME}</button>}
          {!fishing.on && hide.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startHide() }}>{HIDE_NAME}</button>}
          {!fishing.on && sweets.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startSweets() }}>{SWEETS_NAME}</button>}
          {!fishing.on && castle.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startCastle() }}>{CASTLE_NAME}</button>}
          {!fishing.on && stars.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startStars() }}>{STARS_NAME}</button>}
          {!fishing.on && tunes.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startTunes() }}>{TUNES_NAME}</button>}
          {!fishing.on && kites.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startKites() }}>{KITES_NAME}</button>}
          {!fishing.on && rolls.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startRolls() }}>{ROLLS_NAME}</button>}
          {!fishing.on && latte.ready && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startLatte() }}>{LATTE_NAME}</button>}
          {!fishing.on && flags.length > 0 && <button type="button" className={cx(FLOAT_BTN, 'key-only')} onClick={() => { sound.play({ kind: 'click' }); tapFlags() }}>友だちの旗</button>}
          {/* 桟橋で釣りをする（カメラが桟橋へ。LaRa は来られるときは見に来る）。会員が分かるまでは出さない */}
          {!fishing.on && fishing.ready && (
            <button type="button" aria-label="つりをする" className={FLOAT_BTN} onClick={() => { sound.play({ kind: 'click' }); startFishing() }}><IconFish size={20} /> つり</button>
          )}
          {/* LaRa が外にいる間だけ: お店にもどる（出かける途中なら引き返す）。お店をタップしても同じ */}
          {!fishing.on && !toOutside && <button type="button" aria-label="お店にもどる" className={FLOAT_BTN} onClick={() => { sound.play({ kind: 'click' }); talkUi.leave(); sceneRef.current?.goInside() }}><IconHome size={20} /> おみせ</button>}
          {/* 模様替え（お店の中のものを、ひとつでも持っているときだけ）: 置き場所のしるしが出て、置くものをえらべる */}
          {!fishing.on && room.has && (
            <button type="button" aria-label="模様替えをする" className={cx(FLOAT_BTN, !toOutside && 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startRoomEdit() }}><IconSofa size={20} /> 模様替え</button>
          )}
          {/* 原っぱに物を置く: LaRa が外にいる間、模様替えの代わりに出る（原っぱの立て札をタップしても同じ） */}
          {!fishing.on && yard.ready && <button type="button" aria-label="原っぱに物を置く" className={cx(FLOAT_BTN, toOutside && 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startYardEdit() }}><IconSprout size={20} /> 原っぱ</button>}
          {/* 晴れた夜・花火の夜: 夜空を見る（特別な夜は名前が変わる）。会員が分かるまでは出さない */}
          {!fishing.on && <SkyButton sky={seasons.sky} className={FLOAT_BTN} onStart={() => { sound.play({ kind: 'click' }); startSky() }} />}
          {/* 指で見まわして、いつもの向きから動いているときだけ: いつもの向きへ戻す */}
          {look.turned && (
            <button type="button" className={FLOAT_BTN} onClick={() => { sound.play({ kind: 'click' }); look.reset() }}><IconTurnBack size={20} /> 向きを戻す</button>
          )}
        </div>}
        {/* 話している間: 入力欄・AI だという知らせ・こまったとき */}
        {talkUi.talking && !fishing.on && !gacha.on && !farm.on && !scope.on && !isle.on && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && !seasons.sky.watching && <ClubTalkBar ui={talkUi} talk={talk} can={canDo()} name={getCharacter(talker).name} />}
        {/* 釣りをしている間: 投げる・ひく・釣れたもの・図鑑 */}
        <FishingPanel fishing={fishing} guest visited={stampedToday} />
        {/* ガチャの間: まわす・出たもの・あつめたもの */}
        <GachaPanel gacha={gacha} shells={shells} room={room} guest onShow={(item) => { gacha.stop(); onBought(item) }} onRoomEdit={startRoomEdit} onYardEdit={startYardEdit} />
        {/* 畑の画面の間: たねをえらぶ・とれたもの・図かん（見まわしていたら、向きを戻すボタンも） */}
        {(farm.on || isle.on) && look.turned && <div className="flex"><button type="button" className={FLOAT_BTN} onClick={() => { sound.play({ kind: 'click' }); look.reset() }}><IconTurnBack size={20} /> 向きを戻す</button></div>}
        <FarmPanel farm={farm} />
        {/* ぼうえんきょうをのぞいている間: どっちを見るとよいか・見つけたもの */}
        <ScopePanel scope={scope} />
        {/* 小島のたからさがしの間: どれくらい近いか・見つけたもの・図かん */}
        <IslePanel isle={isle} />
        {/* かくれんぼの間: 手がかり・見つけた子・図かん */}
        <HidePanel hide={hide} />
        {/* おかしづくりの間: かたち・クリーム・のせるもの・できあがり・図かん */}
        <SweetsPanel sweets={sweets} />
        <CastlePanel castle={castle} />
        <StarsPanel stars={stars} />
        <TunesPanel tunes={tunes} />
        <KitesPanel kites={kites} />
        <RollsPanel rolls={rolls} />
        <LattePanel latte={latte} />
        {/* 夜空を見ている間: LaRa のことば・ねがいごと・もどる */}
        <SkyPanel sky={seasons.sky} onStop={() => { sound.play({ kind: 'click' }); stopSky() }} />
      </div>}
      {/* 模様替えの間は、下のボタンの代わりに: 置き場所のボタン・かべ紙やゆかを替える・おわる */}
      {room.edit && (
        <RoomEditor room={room} owned={shells.book.owned} sceneRef={sceneRef} bottomClass="pb-[calc(12px+var(--safe-bottom))]"
          above={look.turned && <button type="button" className={FLOAT_BTN} onClick={() => { sound.play({ kind: 'click' }); look.reset() }}><IconTurnBack size={20} /> 向きを戻す</button>} />
      )}
      {yard.edit && (
        <YardEditor yard={yard} owned={shells.book.owned} sceneRef={sceneRef} bottomClass="pb-[calc(12px+var(--safe-bottom))]"
          above={look.turned && <button type="button" className={FLOAT_BTN} onClick={() => { sound.play({ kind: 'click' }); look.reset() }}><IconTurnBack size={20} /> 向きを戻す</button>} />
      )}
      <CatalogSheet shells={shells} room={room} yard={yard} open={catalogOpen} onClose={() => setCatalogOpen(false)} guest onBought={onBought} onRoomEdit={() => { setCatalogOpen(false); startRoomEdit() }} onYardEdit={() => { setCatalogOpen(false); startYardEdit() }} />
    </div>
  )
}

export default WorldPage
