import { useEffect, useRef, useState } from 'react'
import { SettingsChip } from '@/features/settings/SettingsChip'
import { HomeModeChip } from '@/features/settings/HomeModeChip'
import { AlbumChip } from '@/features/home/AlbumChip'
import { AgendaChip } from '@/features/planner/AgendaChip'
import { cx } from '@/lib/cx'
import { useNavigate } from 'react-router'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { noteRally } from './ballPlay'
import { ShopScene, skyColor, type ScopeSign, type HideEvent, type Hotspot, type ShopArea, type ShopWeather } from './shopScene'
import type { FlightEvent } from './kiteFlight'
import type { LatteEvent, RollsEvent } from './shopScene'
import { seasonLine, ballLine, eventLine, findHintLine, fishHintLine, gachaHintLine, farmHintLine, farmReadyLine, scopeHintLine, isleHintLine, hideHintLine, sweetsHintLine, castleHintLine, starsHintLine, tunesHintLine, kitesHintLine, rollsHintLine, latteHintLine, roomHintLine, yardHintLine, shellHintLine, bouquetLine, gardenGrewLine, gardenTapLine, greetLine, lookHintLine, monologue, outHintLine, petLine, talkHintLine, tapLine, terraceHintLine, terraceNewLine, treeHintLine, treeNewLine, treeTapLine, weatherReport, type Say, type VoiceCtx } from './laraVoice'
import { bubbleLines, bubbleMs } from './bubbleLines'
import { paths } from '@/app/routes'
import { IconCard, IconChat, IconFish, IconHome, IconPalm, IconSofa, IconSprout, IconTurnBack, IconX } from '@/components/ui/icons'
import { dayPart, formatMD, today } from '@/lib/dates'
import { LOGO_FULL, WORDMARK } from '@/components/mascot/Mascot'
import { useGardenDays, type HomeCounts } from '../useCounts'
import { gardenLook, shopGarden } from '@/features/home/garden'
import { useSeasonTurn } from '@/features/home/useSeasonTurn'
import { useGardenGrowth } from '@/features/home/useGarden'
import { shopTerrace } from '@/features/home/terrace'
import { shopBouquets } from '@/features/home/bouquets'
import { useBouquets } from '@/features/home/useBouquets'
import { useTerraceGrowth } from '@/features/home/useTerrace'
import { treeStage } from '@/features/home/tree'
import { useTreeGrowth, useTreeVisits } from '@/features/home/useTree'
import { clubConfigured } from '@/club/config'
import { useSettings } from '@/features/settings/useSettings'
import { outfitFor } from './outfit'
import { AnswerMark, AskButtons, TalkBar, TalkBubbleBody } from '@/features/home/chat/LaraTalk'
import type { LaraAct } from '../chat/acts'
import { ASK_MS, mayAsk, noteAsk, noteAskNo, pickAsk, readAsk } from '../chat/askOut'
import { chatLine } from '../chat/chatVoice'
import { useLaraTalk } from '@/features/home/chat/useLaraTalk'
import { useLaraVoice } from '@/features/memory/lines'
import { useUnseenAnswers } from '@/features/home/chat/unseenAnswers'
import { useMenuLogs } from '@/features/menu/hooks'
import { useAgendaLine } from '@/features/planner/api'
import { recordedLine, takeJustRecorded } from '@/features/game/justRecorded'
import { noteOutfit, noteSaying, pickTreasure, readAlbum } from '@/features/home/album'
import { useBeachFind } from '@/features/home/useBeachFind'
import { useLookAround } from '@/features/home/useLookAround'
import { LookPad } from '@/features/home/LookPad'
import { useFirstHint } from '@/features/home/useFirstHint'
import { noteTopic, topicSoon } from '@/features/home/talkPace'
import { useFishing } from '@/features/home/useFishing'
import { useSeasons } from '@/features/home/useSeasons'
import { SkyButton, SkyPanel } from '@/features/home/SeasonUI'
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
import { useToast } from '@/components/ui/Toast'
import { sound } from '@/features/home/sound'
import { useWeather } from '@/features/weather/api'
import { WeatherChip } from '@/features/weather/WeatherChip'
import { FRIENDS, VISIT_CHANCE, planVisit, takeFriendCall, type CharacterId } from '@/characters'
import { friendHours, useFriend } from '@/features/home/useFriend'
import { FriendBubble } from '@/features/home/FriendUI'

type Place = Exclude<Hotspot, 'resident' | 'friend' | 'door' | 'garden' | 'treasure' | 'pier' | 'drift' | 'ball' | 'gacha' | 'tree' | 'yard' | 'farm' | 'flags' | 'scope' | 'isle' | 'hide' | 'sweets' | 'castle' | 'stars' | 'tunes' | 'kites' | 'rolls' | 'latte'>
const HOT: Record<Place, { em: string; name: string; sub: string; to: string }> = {
  clips: { em: '📌', name: 'ネタ帳', sub: '気になったお店・SNS・ワインやビールのメモ', to: paths.clips },
  recipes: { em: '📖', name: 'レシピ', sub: 'ジャンル別のレシピカード', to: paths.recipes },
  menu: { em: '🗓️', name: 'きろく', sub: '今日出したメニューの記録と、週・月のふりかえり', to: paths.menu },
  inbox: { em: '📬', name: 'トレイ', sub: 'LaRa が読んだものが届く場所', to: paths.inbox },
  add: { em: '📝', name: '足す', sub: 'ネタ・お店・今日の記録', to: paths.add },
}

type ResidentStatus = ReturnType<ShopScene['residentStatus']>
/** 画面の上のふちにかける空の色（shopScene の空の色と同じ。時間帯と天気ごと） */
const skyHaze = (part: ReturnType<typeof dayPart>, sky: ShopWeather['sky']) => {
  const c = skyColor(part, sky)
  return `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${part === 'night' ? 0.9 : 0.92})`
}
/** 下に浮いている白いボタン（つり・おみせ・模様替え など） */
const AREA_BTN = 'flex h-11 shrink-0 items-center gap-1 rounded-chip border border-line bg-paper/95 px-3.5 text-[14px] font-bold shadow-card backdrop-blur'
/** 吹き出しの最大の幅（px）。短いセリフは 1 行に収まる */
const BUBBLE_MAX = 240
/** 前にアプリを開いていた時刻（「ひさしぶり」「またすぐ来た」のあいさつに使う） */
const SEEN_KEY = 'lara.lastSeen'
/** LaRa のほうからさそった記録（chat/askOut.ts）と、手のあいたときのひとことが、さそいになる割合・タップの返事がさそいになる割合 */
const ASK_KEY = 'lara.home.ask'
const ASK_CHANCE = 0.45, TAP_ASK_CHANCE = 0.25
/** 前に開いてからこれだけたっていたら、LaRa がかけよってくる */
const WELCOME_GAP = 60 * 60_000
/** LaRa をタップして始まった会話を、何もしないまま置いておける時間（読む分は足す） */
const CASUAL_MS = 15_000
const readSeen = () => { try { return Number(localStorage.getItem(SEEN_KEY)) || 0 } catch { return 0 } }
const writeSeen = () => { try { localStorage.setItem(SEEN_KEY, String(Date.now())) } catch { /* private mode */ } }

export function ShopHome({ counts, streak, leaves = 0, decor = 0, worried = false, onContextLost }: { counts: HomeCounts; streak: number; leaves?: number; decor?: number; worried?: boolean; onContextLost?: () => void }) {
  const nav = useNavigate()
  const onContextLostRef = useRef(onContextLost)
  onContextLostRef.current = onContextLost
  const reduced = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const toast = useToast()
  const toastRef = useRef(toast)
  useEffect(() => { toastRef.current = toast })
  const badgeRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<ShopScene | null>(null)
  const [picked, setPicked] = useState<Place | null>(null)
  /** LaRa がお店の中にいるか外にいるか（「おみせ」のボタンの表示） */
  const [area, setArea] = useState<ShopArea>('inside')
  /** ask があれば、LaRa からのさそい（「いいよ！」「あとでね」が付く） */
  const [bubble, setBubble] = useState<{ text: string; x: number; y: number; ask?: LaraAct } | null>(null)
  /** LaRa がひとりでしゃべり終わる時刻（友達と、吹き出しをゆずりあう） */
  const laraSaying = useRef(0)
  /** LaRa がさいごに自分から言ったこと（言っている途中に話しかけたら、その話のつづきになる） */
  const saidRef = useRef('')
  /** 入力欄に書きかけの文（あるうちは、ほかの所をタップしても会話をしまわない） */
  const draftRef = useRef('')
  /** さそいにのって、これから始めること */
  const nextAct = useRef<LaraAct | null>(null)
  const { friends: friendPrefs } = useSettings()
  // 話しかけている間: LaRa はこっちを向いて立ち止まり、頭の上の吹き出しで答える
  const [talking, setTalking] = useState(false)
  const [head, setHead] = useState<{ x: number; y: number; w: number; hx: number } | null>(null)
  // 新しいことばと、呼び名
  useLaraVoice()
  /** タップして始まった会話で、まだ何も送っていない・入力欄にもさわっていない（何もしなければ、LaRa は自分のことに戻る） */
  const [casual, setCasual] = useState(false)
  const talk = useLaraTalk({ counts, streak, active: talking && !casual, can: canDo, onAskNo: () => noteAskNo(ASK_KEY, Date.now()) })
  const talkingRef = useRef(talking)
  talkingRef.current = talking
  const answers = useUnseenAnswers().length
  // 今日の予定と ToDo（Planner）。あれば最初のあいさつの後に言い、下の案内にも出す
  const agenda = useAgendaLine()
  const agendaRef = useRef(agenda)
  agendaRef.current = agenda
  // 予定は開くたびに 1 回だけ LaRa が口で言う（下のカードは出さない）。言ったかどうかと、すぐ言わせるための呼び出し
  const agendaSaidRef = useRef(false)
  const speakSoonRef = useRef<() => void>(() => {})
  const answersRef = useRef(answers)
  answersRef.current = answers
  // 照明の時間帯。開いたままでも 1 分ごとに見直す
  const [part, setPart] = useState(dayPart)
  // 宮崎の本物の天気（設定でオフ、またはまだ取れていないときは null = いつもの晴れ）。お店の空・灯り・雨・LaRa の言葉に映す
  const weather = useWeather()
  const weatherRef = useRef(weather)
  weatherRef.current = weather
  const sky = weather?.now.sky ?? 'clear'
  const fall = weather?.now.fall ?? 0
  const partRef = useRef(part)
  const worriedRef = useRef(worried)
  const pickedRef = useRef(picked)
  const bubbleRef = useRef(bubble)
  const hideRef = useRef(0)
  const seqRef = useRef<number[]>([])
  // セリフに使う今の数（レシピ・ネタ・確認待ち・連続記録）と、今日のメニューがもう記録されているか
  const [day, setDay] = useState(today)
  const dayRef = useRef(day)
  useEffect(() => { dayRef.current = day })
  // 浜辺のたからものを最後に拾った日（今日なら、もう落ちていない）
  const [foundOn, setFoundOn] = useState(() => readAlbum().pickedOn)
  // お店のほかの人が、もう拾っていた（お店の島は、みんなで 1 つ。features/play/useShopPlaySync.ts）
  useEffect(() => { const on = () => setFoundOn(readAlbum().pickedOn); window.addEventListener('lara-finds', on); return () => window.removeEventListener('lara-finds', on) }, [])
  const menuToday = (useMenuLogs(day, day).data?.length ?? 0) > 0
  const dataRef = useRef({ counts, streak, leaves, decor, menuToday })
  // 最初のあいさつをもう済ませたか（先にタップしたり話しかけたりしたら、それをあいさつ代わりにする）
  const greetedRef = useRef(false)
  // 続けてタップされた回数（数秒あくと 1 に戻る）
  const tapsRef = useRef({ n: 0, at: 0 })
  // 釣り・ガチャ・畑をしている間（LaRa のひとりごとや、ほかの知らせは止める）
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
  const tapBedRef = useRef<(bed: number) => void>(() => {})
  pickedRef.current = picked; bubbleRef.current = bubble; dataRef.current = { counts, streak, leaves, decor, menuToday }
  // 遊びに来る友達（LuRu など）。LaRa のひとりごと・会話とは、吹き出しをゆずりあう
  const friend = useFriend(sceneRef, ref, {
    max: BUBBLE_MAX, wet: () => weatherRef.current?.now.sky === 'rain' && weatherRef.current.now.fall > 0,
    talking: () => talkingRef.current, quiet: () => skyOnRef.current || roomEditRef.current || seekRef.current.on,
    lara: {
      left: () => (bubbleRef.current ? Math.max(0, laraSaying.current - Date.now()) : 0),
      cut: () => {
        for (const id of seqRef.current) window.clearTimeout(id)
        seqRef.current = []; window.clearTimeout(hideRef.current); laraSaying.current = 0; bubbleRef.current = null; setBubble(null)
      },
      show: (speech) => { if (speech) { window.clearTimeout(hideRef.current); saidRef.current = speech.text } setBubble(speech) },
    },
  })
  const friendRef = useRef(friend)
  friendRef.current = friend
  // 服: 設定（おまかせ / 固定）と今日の日付で決まる。開いたまま日付が変わっても着替えるよう、日付はときどき見直す
  const { outfit: outfitPref } = useSettings()
  const outfit = outfitFor(outfitPref, day)
  const outfitRef = useRef(outfit)
  // 今日の服を、アルバムの服の図鑑に
  useEffect(() => { noteOutfit(outfit) }, [outfit])
  // 花壇: 記録した日に育つ。前に見たときより育っていたら、花壇が見えているときにぽんと育って、LaRa が教えてくれる（寝ているときは育つだけ）
  const gardenDays = useGardenDays().data
  const garden = useGardenGrowth(sceneRef, gardenDays == null ? null : shopGarden(gardenDays), {
    seenKey: 'lara.home.gardenSeen', start: shopGarden(0), still: !!reduced,
    busy: () => fishOnRef.current || skyOnRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current,
    onNews: (news, scene) => { const st = scene.residentStatus(); if (!st.sleeping && !st.waking) say(scene, gardenGrewLine(news)) },
  })
  // テラスの家具: 花壇と同じ「記録した日」がふえると、ひとつずつ届く。届いたら、テラスが見えているときにぽんと出て、LaRa が教えてくれる
  // （見えていなければ 1 日 1 回「テラスに何か届いたよ」と言って、外に出たときに LaRa が案内する）
  const terrace = useTerraceGrowth(sceneRef, gardenDays == null ? null : shopTerrace(gardenDays), {
    seenKey: 'lara.home.terraceSeen', hintKey: 'lara.home.terraceHint', day, still: !!reduced,
    busy: () => { const st = sceneRef.current?.residentStatus(); return fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current || !st || st.sleeping || st.waking },
    onNews: (arrived, scene) => say(scene, terraceNewLine(arrived)),
    // 「外をタップして」も言うので、おさんぽの案内は、もういらない
    onHint: (scene) => { learnOut(); say(scene, terraceHintLine()) },
  })
  // 花束: 花壇がぜんぶ咲いたあと、記録した日がふえると、LaRa がお店に飾る（テラスの知らせが先）
  const bouquets = useBouquets(sceneRef, gardenDays == null ? null : shopBouquets(gardenDays), {
    seenKey: 'lara.home.bouquetSeen', still: !!reduced,
    busy: () => terrace.pending() || !quiet(),
    onNews: (news, scene) => say(scene, bouquetLine(news)),
  })
  // 四季: 花壇の植えかえ・桜・紅葉に、LaRa が 1 回だけ気づく
  useSeasonTurn(sceneRef, {
    who: 'shop', day,
    busy: () => { const st = sceneRef.current?.residentStatus(); return terrace.pending() || fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current || !st || st.sleeping || st.waking },
    bloom: () => gardenLook(garden()) !== 'bare',
    onNews: (news, scene) => say(scene, seasonLine(news)),
  })
  // LaRa の木: お客さんのスタンプの合計で育つ（お客さんの島と同じ木）。LaRa Club を始めるまでは、種を植えたところ
  const tree = useTreeGrowth(sceneRef, useTreeVisits(clubConfigured), {
    seenKey: 'lara.home.treeSeen', hintKey: 'lara.home.treeHint', day, still: !!reduced,
    busy: () => { const st = sceneRef.current?.residentStatus(); return terrace.pending() || fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current || !st || st.sleeping || st.waking },
    onNews: (news, scene) => say(scene, treeNewLine(news)),
    onHint: (scene) => { learnOut(); say(scene, treeHintLine()) },
  })
  // 指で見まわす（360°）: いつもの向きから動いたら「向きを戻す」を出す。まだ回したことがない人には、LaRa がはじめの 1 回だけ教える
  const look = useLookAround(sceneRef, {
    hintKey: 'lara.home.lookHint', remake: reduced,
    busy: () => { const st = sceneRef.current?.residentStatus(); return fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current || !st || st.sleeping || st.waking },
    onHint: (scene) => say(scene, lookHintLine()),
  })
  const { onLook, lookBottom } = look
  // ボタンの無い操作: LaRa をタップすると話せること・外をタップするとおでかけすることも、はじめの 1 回だけ教える（自分でできた人には言わない）
  const quiet = () => { const st = sceneRef.current?.residentStatus(); return !fishOnRef.current && !skyOnRef.current && !roomEditRef.current && !talkingRef.current && !pickedRef.current && !bubbleRef.current && greetedRef.current && !!st && !st.sleeping && !st.waking }
  const learnTalk = useFirstHint(sceneRef, { lesson: 'talk', hintKey: 'lara.home.talkHint', after: 8_000, remake: reduced, busy: () => !quiet(), onHint: (scene) => say(scene, talkHintLine()) })
  const learnOut = useFirstHint(sceneRef, { lesson: 'out', hintKey: 'lara.home.outHint', after: 12_000, remake: reduced, busy: () => !quiet(), onHint: (scene) => say(scene, outHintLine()) })

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const scene = new ShopScene(el, {
      reducedMotion: !!reduced,
      badgeEl: badgeRef.current,
      assets: { wordmark: WORDMARK, poster: LOGO_FULL },
      onTap: (h) => {
        if (h === 'flags') return   // 友だちの旗は、お客さんのお店だけ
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
        if (h === 'resident') {
          greetedRef.current = true
          learnTalk()
          const now = Date.now(), taps = tapsRef.current
          taps.n = now - taps.at < 5000 ? taps.n + 1 : 1; taps.at = now
          const st = scene.residentStatus()
          const words = tapLine(voiceCtx(st), taps.n, !st.arrived)
          // たまに、「つり、しない？」とさそってくる
          const ask = taps.n === 1 && !talkingRef.current && !bubbleRef.current?.ask && !st.sleeping && !st.waking && Math.random() < TAP_ASK_CHANCE ? talkRefs.current.askNow() : null
          // 釣り・夜空の間は、下が別のパネルなので、ひとことだけ。ふだんは、しゃべるのと同時に会話が始まる
          if (fishOnRef.current || skyOnRef.current) say(scene, words)
          else if (ask) talkRefs.current.tap(chatLine(`ask_${ask}`), ask)
          else talkRefs.current.tap(words.join('\n'))
          return
        }
        if (h === 'friend') {
          friendRef.current.tap(scene)
          return
        }
        // 外のお店のドア: LaRa にお店へ戻ってもらう
        if (h === 'door') { scene.goInside(); return }
        // 花壇: 開くページは無い。LaRa が花壇のことをひとこと（寝ているとき・話しかけている間は言わない）
        if (h === 'garden') {
          const st = scene.residentStatus()
          if (!talkingRef.current && !st.sleeping && !st.waking) { greetedRef.current = true; say(scene, gardenTapLine(gardenLook(garden()), bouquets())) }
          return
        }
        // LaRa の木: いまの姿のことを、ひとこと
        if (h === 'tree') {
          const st = scene.residentStatus()
          if (!talkingRef.current && !st.sleeping && !st.waking) { greetedRef.current = true; say(scene, treeTapLine(treeStage(tree.shown() ?? 0))) }
          return
        }
        if (h === 'treasure' || h === 'drift') return   // 浜辺に落ちているもの: 3D の側で LaRa が拾いに行く（onFind）。流れついたものは onDrift
        if (h === 'ball') { greetedRef.current = true; return }   // ボール: 3D の側で、LaRa がやってきて、こっちへける（onBall）
        // 桟橋の釣り竿: 釣りを始める
        if (h === 'pier') { startFishRef.current(); return }
        // お店の前のガチャ: 始める・始まっていたら、まわす
        if (h === 'gacha') { tapGachaRef.current(); return }
        // はたけ: 畑の画面へ（始まったら、うねのタップは onFarm）
        if (h === 'farm') { startFarmRef.current(); return }
        // 原っぱの立て札: 物を置く画面へ
        if (h === 'yard') { startYardRef.current(); return }
        if (talkingRef.current) talkRefs.current.leave()
        setPicked(h)
      },
      onAway: () => talkRefs.current.away(),
      // なでた: 気持ちよさそうにひとこと（会話は始まらない。話している途中なら、そのひとことも会話のつづきになる）
      onPet: (asleep) => {
        greetedRef.current = true
        const words = petLine(asleep)
        if (talkingRef.current) talkRefs.current.tap(words.join('\n'))
        else if (!pickedRef.current && !bubbleRef.current?.ask) say(scene, words)
      },
      // ボールをこっちへけった: はじめの 1 回と、続いたとき・記録を抜いたときに、ひとこと
      onBall: (n) => {
        const words = ballLine(n, noteRally('lara.home.ballBest', n))
        if (words && !talkingRef.current && !pickedRef.current) say(scene, words)
      },
      // 浜辺に落ちていたものを拾った: アルバムへ。LaRa が拾ってきたときは、ひとこと
      onFind: (byLara) => {
        const got = pickTreasure(dayRef.current)
        setFoundOn(dayRef.current)
        if (!got) return
        // たからものを拾った日は、貝がらももらえる（1 日 1 回）
        const more = takeFindShells('lara.shells', dayRef.current)
        toastRef.current(`${got.emoji} ${got.name}を拾った！アルバムに入れたよ${more ? `。貝がらも ${more} こ` : ''}`, 'success')
        if (byLara && !talkingRef.current) say(scene, [got.line])
      },
      onArea: (a) => { setArea(a); if (a === 'outside' || a === 'going-out') setPicked(null) },
      onLook, lookBottom, onCall: learnOut,
      onSound: (e) => sound.play(e),
      onFriend: (e) => friendRef.current.onEvent(scene, e),
      onContextLost: () => onContextLostRef.current?.(),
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
      // くしゃみ・つまずく・寝落ちから起きる・本を見つけた・カモメ・流れ星 などの直後に、ときどきひとこと
      onSay: (e) => {
        // 開いてすぐは、あいさつが先（つまずいた「てへ。」が、来たばかりの人へのひとことめにならないように）
        if (!reduced && !greetedRef.current) return
        if (fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || pickedRef.current || bubbleRef.current || friendRef.current.saying() || Math.random() > 0.8) return
        const l = eventLine(e, weatherRef.current?.now.sky === 'rain')
        if (l) say(scene, l)
      },
    })
    setArea('inside')
    scene.setMode(partRef.current)
    scene.setWeather(weatherRef.current ? { sky: weatherRef.current.now.sky, fall: weatherRef.current.now.fall } : null)
    scene.setResidentOutfit(outfitRef.current)
    scene.setResident(true)
    // 省エネ設定の切り替えで作り直したときも、本・葉っぱ・心配顔は今の値のまま。友達は作り直したシーンにはいないので忘れる
    const d = dataRef.current
    scene.setCounts({ books: Math.min(24, d.counts.recipes), cards: Math.min(12, d.counts.clips), leaves: d.leaves, decor: d.decor, chalk: Math.min(30, d.counts.menuLogs), inbox: d.counts.inbox, garden: garden(), terrace: terrace.shown(), tree: tree.shown(), bouquets: bouquets() })
    scene.setResidentMood(worriedRef.current ? 'worried' : 'idle')
    friendRef.current.forget()
    sceneRef.current = scene
    const w = window as unknown as { __lara?: ShopScene }
    w.__lara = scene   // デバッグ用
    ;(window as unknown as { __laraSound?: typeof sound }).__laraSound = sound
    return () => { scene.dispose(); sceneRef.current = null; if (w.__lara === scene) delete w.__lara }
  }, [reduced, garden, terrace, tree, bouquets, onLook, lookBottom, learnTalk, learnOut])
  // 浜辺に 1 日 1 つ落ちているもの: 画面に見えている砂浜のどこかに置く（今日もう拾っていたら置かない）
  useBeachFind(sceneRef, ref, {
    day, waiting: foundOn !== day, remake: reduced, hintKey: 'lara.home.findHint',
    busy: () => { const st = sceneRef.current?.residentStatus(); return fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current || !st || st.sleeping || st.waking },
    onHint: (scene) => say(scene, findHintLine()),
  })

  // 桟橋の釣り: 図鑑はこの端末に覚える。今日の記録をつけた日は、えさがふえて、ふしぎな生きものがまじる。
  // まだ釣りをしたことがない人には、LaRa がはじめの 1 回だけ教える
  const fishing = useFishing(sceneRef, {
    storeKey: 'lara.fish', shellKey: 'lara.shells', day, visited: menuToday, still: !!reduced, remake: reduced,
    sea: () => ({ part: partRef.current, sky: weatherRef.current?.now.sky ?? 'clear', month: new Date().getMonth() + 1 }),
    hintKey: 'lara.home.fishHint',
    busy: () => { const st = sceneRef.current?.residentStatus(); return fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current || !st || st.sleeping || st.waking },
    onHint: (scene) => say(scene, fishHintLine()),
  })
  // 貝がらとカタログ: 釣り・浜辺のたからもの・今日の記録でたまる。買った飾りは島に置かれて、うきは釣りで使う
  const shells = useShells(sceneRef, {
    storeKey: 'lara.shells', fishKey: 'lara.fish', day, visited: menuToday, remake: reduced, hintKey: 'lara.home.shellHint',
    busy: () => { const st = sceneRef.current?.residentStatus(); return fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current || !st || st.sleeping || st.waking },
    onHint: (scene) => say(scene, shellHintLine()),
  })
  // 来店ガチャ（お店側は、記録をつけた日に 1 回）。お客さんの LaRa Club と同じ遊び
  const gacha = useGacha(sceneRef, {
    storeKey: 'lara.gacha', shellKey: 'lara.shells', book: shells.book, day, total: gardenDays ?? null, seed: 'shop',
    still: !!reduced, remake: reduced, hintKey: 'lara.home.gachaHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, gachaHintLine()),
  })
  // はたけ: たねをまいて、何日かしたらとれる（お客さんの LaRa Club と同じ遊び）
  const farm = useFarm(sceneRef, {
    storeKey: 'lara.farm', shellKey: 'lara.shells', day, seed: 'shop', remake: reduced, hintKey: 'lara.home.farmHint', readyKey: 'lara.home.farmReady',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, farmHintLine()),
    onReady: (scene) => say(scene, farmReadyLine()),
  })
  // 見はらし台のぼうえんきょう: 時間・本物の天気・きせつで、見えるものがかわる（お客さんの LaRa Club と同じ遊び）
  const scope = useScope(sceneRef, {
    storeKey: 'lara.scope', shellKey: 'lara.shells', day, seed: 'shop', remake: reduced, hintKey: 'lara.home.scopeHint',
    now: () => ({ part: partRef.current, sky: weatherRef.current?.now.sky ?? 'clear', month: Number(day.slice(5, 7)), moon: moonAt(new Date()).lit > 0.5 }),
    busy: () => !quiet(),
    onHint: (scene) => say(scene, scopeHintLine()),
  })
  // 小島のたからさがし: 橋をわたった先の砂に、毎日 3 つうまっている（お客さんの LaRa Club と同じ遊び）
  const isle = useIsle(sceneRef, {
    storeKey: 'lara.isle', shellKey: 'lara.shells', day, seed: 'shop', remake: reduced, hintKey: 'lara.home.isleHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, isleHintLine()),
  })
  // かくれんぼ: LaRa は島のどこかに、LuRu はヤシの木のとなりに、かくれる（お店側と LaRa Club で同じ遊び）
  const hide = useHide(sceneRef, {
    storeKey: 'lara.hide', shellKey: 'lara.shells', day, remake: reduced, hintKey: 'lara.home.hideHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, hideHintLine()),
    onJoin: () => friendRef.current.join('luru'),
  })
  // LaRa とおかしづくり: 作ったおかしは、カウンターのショーケースに並ぶ（お店側と LaRa Club で同じ遊び）
  const sweets = useSweets(sceneRef, {
    storeKey: 'lara.sweets', shellKey: 'lara.shells', day, remake: reduced, hintKey: 'lara.home.sweetsHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, sweetsHintLine()),
  })
  // すなのお城づくり: 作ったお城は、浜辺にずっと立っている（お店側と LaRa Club で同じ遊び）
  const castle = useCastle(sceneRef, {
    storeKey: 'lara.castle', shellKey: 'lara.shells', day, remake: reduced, hintKey: 'lara.home.castleHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, castleHintLine()),
  })
  // 星つなぎ: 作った星座は、テントの板と、はれた夜の空に出る（お店側と LaRa Club で同じ遊び）
  const stars = useStars(sceneRef, {
    storeKey: 'lara.stars', shellKey: 'lara.shells', day, remake: reduced, hintKey: 'lara.home.starsHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, starsHintLine()),
  })
  // 貝がらの音あそび: いちばんあたらしい歌は、LaRa がおさんぽのとちゅうで鳴らしている（お店側と LaRa Club で同じ遊び）
  const tunes = useTunes(sceneRef, {
    storeKey: 'lara.tunes', shellKey: 'lara.shells', day, remake: reduced, hintKey: 'lara.home.tunesHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, tunesHintLine()),
  })
  // たこあげ: あげたたこは、島の空にずっと浮かんでいる（お店側と LaRa Club で同じ遊び）。風は、本物の宮崎の風
  const kites = useKites(sceneRef, {
    storeKey: 'lara.kites', shellKey: 'lara.shells', day, remake: reduced, hintKey: 'lara.home.kitesHint',
    now: () => ({ part: partRef.current, sky: weatherRef.current?.now.sky ?? 'clear', month: Number(day.slice(5, 7)) }),
    wind: weather?.now.wind ?? null,
    busy: () => !quiet(),
    onHint: (scene) => say(scene, kitesHintLine()),
  })
  // ころころコース: 浜べの板は、いちばんあたらしいコースのまま（お店側と LaRa Club で同じ遊び）
  const rolls = useRolls(sceneRef, {
    storeKey: 'lara.rolls', shellKey: 'lara.shells', day, remake: reduced, hintKey: 'lara.home.rollsHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, rollsHintLine()),
  })
  // お絵かきラテ: カウンターの小さなカップは、いちばんあたらしい絵のまま（お店側と LaRa Club で同じ遊び）
  const latte = useLatte(sceneRef, {
    storeKey: 'lara.lattes', shellKey: 'lara.shells', day, remake: reduced, hintKey: 'lara.home.latteHint',
    busy: () => !quiet(),
    onHint: (scene) => say(scene, latteHintLine()),
  })
  // 模様替え: カタログで買った家具やかべ紙を、お店の中に自分で置く（置き方は、この端末に覚える）
  const room = useRoom(sceneRef, { storeKey: 'lara.room', shellKey: 'lara.shells', owned: shells.book.owned, remake: reduced, hintKey: 'lara.home.roomHint' })
  // 原っぱに物を置く: カタログで買った物・ガチャの物を、好きなマスに自分で置く
  const yard = useYard(sceneRef, { storeKey: 'lara.yard', shellKey: 'lara.shells', owned: shells.book.owned, remake: reduced, hintKey: 'lara.home.yardHint' })
  useEffect(() => { roomEditRef.current = room.edit || yard.edit })
  // 季節と行事: 晴れた夜は「夜空を見る」（花火・流れ星・お月見…）、行事の日は飾りとおくりもの、あらしのあとは浜辺に流れついたもの
  const seasons = useSeasons(sceneRef, {
    mine: stars.newest,
    storeKey: 'lara.events', shellKey: 'lara.shells', day, weather, remake: reduced,
    busy: () => fishOnRef.current || skyOnRef.current || roomEditRef.current || talkingRef.current || !!pickedRef.current || !!bubbleRef.current || !greetedRef.current,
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
    const lines = [item.line]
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
    // LaRa のひとことは、いつもの眺めに戻ってから（寝ているとき・釣りの間・話の途中は言わない）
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
      if (sceneRef.current === scene && st && !st.sleeping && !st.waking && !talkingRef.current && !fishOnRef.current && !skyOnRef.current) say(scene, lines)
    }, wait ? wait + 500 : 0)
  }
  const boughtTimer = useRef(0)
  /** カメラが飾りを見に出かけていて、LaRa が画面にいない間（この時刻まで） */
  const awayUntil = useRef(0)
  useEffect(() => () => window.clearTimeout(boughtTimer.current), [])
  /** 釣りを始める: 話しかけている途中・家具の案内が出ているときは、それを閉じてから */
  function startFishing() {
    if (skyOnRef.current) stopSky()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    // 見に出かける LaRa の「いってきます」が、桟橋を向いた画面に出ないように、先に「釣りの間」にしておく
    fishOnRef.current = true
    fishing.start()
  }
  /** ガチャを始める（お店の前の機械のタップ）: 釣りの途中・話しかけている途中・家具の案内が出ているときは、それを閉じてから */
  function startGacha() {
    if (!gacha.ready) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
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
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    farm.start()
  }
  /** ぼうえんきょうをのぞく（見はらし台のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startScope() {
    if (!scope.ready || scope.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    scope.start()
  }
  /** 小島のたからさがしを始める（小島のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startIsle() {
    if (!isle.ready || isle.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    isle.start()
  }
  /** かくれんぼを始める（切りかぶのタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startHide() {
    if (!hide.ready || hide.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    hide.start()
  }
  /** おかしづくりを始める（カウンターのショーケースのタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startSweets() {
    if (!sweets.ready || sweets.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    sweets.start()
  }
  /** お城づくりを始める（浜辺のバケツか、お城のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startCastle() {
    if (!castle.ready || castle.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    castle.start()
  }
  /** 星つなぎを始める（テラスのおくの青いテントのタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startStars() {
    if (!stars.ready || stars.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    stars.start()
  }
  /** 音あそびを始める（浜辺の貝がらの台のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startTunes() {
    if (!tunes.ready || tunes.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); kites.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    tunes.start()
  }
  /** たこあげを始める（東の浜辺の、たこの台のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startKites() {
    if (!kites.ready || kites.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); rolls.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    kites.start()
  }
  /** ころころコースを始める（浜辺の、たて長の板のタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startRolls() {
    if (!rolls.ready || rolls.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); latte.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    rolls.start()
  }
  /** お絵かきラテを始める（カウンターの、コーヒーのきかいのタップ）: ほかのことをしている途中なら、それを閉じてから */
  function startLatte() {
    if (!latte.ready || latte.on) return
    if (skyOnRef.current) stopSky()
    if (fishing.on) fishing.stop()
    gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    fishOnRef.current = true
    hushNow()
    friendRef.current.hush()
    latte.start()
  }
  useEffect(() => { startFarmRef.current = startFarm; tapBedRef.current = farm.tap; startScopeRef.current = startScope; scopeSignRef.current = scope.sign; startIsleRef.current = startIsle; isleRef.current = isle; startHideRef.current = startHide; seekRef.current = hide; startSweetsRef.current = startSweets; tapSweetRef.current = sweets.tap; startCastleRef.current = startCastle; tapCastleRef.current = castle.tap; startStarsRef.current = startStars; touchStarRef.current = stars.touch; startTunesRef.current = startTunes; tapKaiRef.current = tunes.tap; startKitesRef.current = startKites; kitesEventRef.current = kites.event; startRollsRef.current = startRolls; rollsEventRef.current = rolls.event; startLatteRef.current = startLatte; latteEventRef.current = latte.event })
  useEffect(() => { fishOnRef.current = fishing.on || gacha.on || farm.on || scope.on || isle.on || hide.on || sweets.on || castle.on || stars.on || tunes.on || kites.on || rolls.on || latte.on; startFishRef.current = startFishing; tapGachaRef.current = () => { if (gacha.on) gacha.turn(); else startGacha() } })
  /** 夜空を見る: 釣りの途中・話しかけている途中・家具の案内が出ているときは、それを閉じてから */
  function startSky() {
    if (fishOnRef.current) { fishing.stop(); gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop() }
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    greetedRef.current = true
    skyOnRef.current = true
    seasons.sky.start()
  }
  function stopSky() {
    skyOnRef.current = false
    seasons.sky.stop()
  }
  /** 模様替えを始める: 釣りの途中・話しかけている途中・家具の案内が出ているときは、それを閉じてから */
  function startRoomEdit() {
    if (fishOnRef.current) { fishing.stop(); gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop() }
    if (skyOnRef.current) stopSky()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    room.start()
  }
  /** 原っぱに物を置く画面を始める（釣りの途中・話の途中なら、それを閉じてから） */
  function startYardEdit() {
    if (fishOnRef.current) { fishing.stop(); gacha.stop(); farm.stop(); scope.stop(); isle.stop(); hide.stop(); sweets.stop(); castle.stop(); stars.stop(); tunes.stop(); kites.stop(); rolls.stop(); latte.stop() }
    if (skyOnRef.current) stopSky()
    if (talkingRef.current) leaveTalk()
    setPicked(null)
    yard.start()
  }
  const startYardRef = useRef(startYardEdit)
  useEffect(() => { startYardRef.current = startYardEdit })

  /** セリフを選ぶための今の様子（シーンの様子 + 心配・服・日付・数） */
  function voiceCtx(st: ResidentStatus): VoiceCtx {
    const d = new Date(), { counts: c, streak: s, menuToday: done } = dataRef.current
    return {
      activity: st.activity, life: st.life, hour: st.hour, sleeping: st.sleeping, waking: st.waking, worried: worriedRef.current,
      outfit: outfitRef.current, month: d.getMonth() + 1, weekday: d.getDay(),
      inbox: c.inbox, answers: answersRef.current, recipes: c.recipes, clips: c.clips, streak: s, menuToday: done,
      weather: weatherRef.current ? { sky: weatherRef.current.now.sky, temp: weatherRef.current.now.temp } : null,
    }
  }
  /** LaRa の頭の上に吹き出しを出す。並びは 1 つずつ続けて出し、最後のが消えるまで歩き出さない。位置はこの画面の中の座標に直し、画面の端で切れないよう左右を寄せる。ask: 最後のひとことがさそいなら、さそっていること */
  function say(scene: ShopScene, lines: Say, ask?: LaraAct) {
    const texts = lines.filter(Boolean)
    if (!texts.length) return
    for (const id of seqRef.current) window.clearTimeout(id)
    seqRef.current = []
    // 友達がしゃべっている途中なら、そちらは切り上げる（タップの返事などは、すぐ言いたいので）
    friendRef.current.hush()
    const start = () => {
      window.clearTimeout(hideRef.current)
      const show = (text: string, last: boolean) => {
        const pos = scene.residentScreenPos(), box = ref.current?.getBoundingClientRect()
        if (!pos || !box) return
        noteSaying(text)
        sound.voice(text)
        const half = Math.min(BUBBLE_MAX / 2 + 16, box.width / 2)
        const next = { text, x: Math.min(Math.max(pos.x - box.left, half), box.width - half), y: pos.y - box.top, ask: last ? ask : undefined }
        // 「いましゃべっている」は、画面が描き直されるのを待たずにすぐ伝える（その一瞬に、ひとりごとが上からかぶさって大事なひとことを消さないように）
        bubbleRef.current = next
        setBubble(next)
      }
      let at = 0
      texts.forEach((text, i) => {
        const last = i === texts.length - 1
        if (i === 0) show(text, last)
        else seqRef.current.push(window.setTimeout(() => show(text, last), at))
        at += last && ask ? ASK_MS : bubbleMs(text)
      })
      hideRef.current = window.setTimeout(() => setBubble(null), at)
      laraSaying.current = Date.now() + at
      saidRef.current = texts.join('\n')
      scene.holdResident(at / 1000 + 0.5)
      if (ask) scene.turnToYou(at / 1000 + 0.5)
    }
    // カタログで買った飾りを見に、カメラが出かけている間は言わない（LaRa が画面にいない）。いつもの眺めに戻ってから言う
    const away = awayUntil.current - Date.now()
    if (away > 0) seqRef.current.push(window.setTimeout(() => { if (sceneRef.current === scene) start() }, away + 50))
    else start()
  }

  /** いま LaRa といっしょにできること（さそわれたら、本当に始める） */
  function canDo(): LaraAct[] {
    const scene = sceneRef.current
    if (!scene) return []
    return [
      ...scene.playable(),
      ...(fishing.on ? [] : ['fish' as const]),
      ...(farm.on ? [] : ['farm' as const]),
      ...(scope.on ? [] : ['lookout' as const]),
      ...(isle.on || !isle.left ? [] : ['isle' as const]),
      ...(hide.on ? [] : ['hide' as const]),
      ...(sweets.on ? [] : ['sweets' as const]),
      ...(castle.on ? [] : ['castle' as const]),
      ...(stars.on ? [] : ['stars' as const]),
      ...(tunes.on ? [] : ['tunes' as const]),
      ...(kites.on ? [] : ['kites' as const]),
      ...(rolls.on ? [] : ['rolls' as const]),
      ...(latte.on ? [] : ['latte' as const]),
      ...(seasons.sky.open ? ['sky' as const] : []),
      ...(!reduced && !friendRef.current.here() && FRIENDS.length && friendHours(new Date().getHours()) ? ['friend' as const] : []),
    ]
  }
  /** LaRa のほうからさそうこと（さそっていいときだけ。選んだら、さそったことにする） */
  function askNow(): LaraAct | null {
    const book = readAsk(ASK_KEY), now = Date.now(), wx = weatherRef.current?.now
    if (fishOnRef.current || skyOnRef.current || roomEditRef.current || !mayAsk(book, today(), now)) return null
    const act = pickAsk(canDo(), { hour: new Date().getHours(), wet: (wx?.fall ?? 0) > 0, last: book.last })
    if (act) noteAsk(ASK_KEY, act, today(), now)
    return act
  }
  /** ひとりごとの吹き出しのさそいに答えた: 返事をひとこと言ってから、本当に始める */
  function answerAsk(yes: boolean) {
    const scene = sceneRef.current, act = bubbleRef.current?.ask
    if (!scene || !act) return
    sound.play({ kind: 'click' })
    greetedRef.current = true
    const go = yes && canDo().includes(act), text = chatLine(go ? 'askYes' : 'askNo')
    if (!yes) noteAskNo(ASK_KEY, Date.now())
    say(scene, [text])
    window.clearTimeout(askTimer.current)
    if (go) askTimer.current = window.setTimeout(() => {
      // 返事のあいだに、話しかけられた・ほかのことを始めたときは、そっちを先に
      if (sceneRef.current === scene && !talkingRef.current && !fishOnRef.current && !skyOnRef.current && !roomEditRef.current && canDo().includes(act)) doAct(act)
    }, Math.min(1600, bubbleMs(text)))
  }
  const askTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(askTimer.current), [])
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
    else if (a === 'friend') friendRef.current.visit(FRIENDS[0].id)
    else if (a === 'ball') scene.askBall()
    else scene.askDance()
  }
  /** 会話を始める。tapped は、LaRa をタップしたときのひとこと（頭の上の「答えがきたよ」・キーボードからなら無し）。tappedAsk: それがさそいなら、さそっていること */
  function startTalk(tapped?: string, tappedAsk?: LaraAct) {
    // ちょうど何かつぶやいていたら、その話のつづきから（さそっていたら、そのまま返事ができる）
    const on = bubbleRef.current && saidRef.current ? bubbleRef.current : null
    const said = on ? saidRef.current : tapped, ask = on ? on.ask : tappedAsk
    window.clearTimeout(askTimer.current)
    window.clearTimeout(hideRef.current)
    for (const id of seqRef.current) window.clearTimeout(id)
    seqRef.current = []; laraSaying.current = 0
    friendRef.current.hush()
    bubbleRef.current = null; draftRef.current = ''; nextAct.current = null
    setBubble(null); setPicked(null); setCasual(tapped !== undefined); setTalking(true)
    talkingRef.current = true
    greetedRef.current = true
    sceneRef.current?.setListening(true)
    if (said) noteSaying(said.replace(/\n/g, ' '))
    talk.start(said, ask)
  }
  function endTalk() {
    nextAct.current = null; draftRef.current = ''
    talkingRef.current = false
    setTalking(false)
    sceneRef.current?.setListening(false)
  }
  /** ×: 会話も消す */
  function stopTalk() { endTalk(); talk.stop() }
  /** しまうだけ（30 分は、続きから話せる） */
  function leaveTalk() { endTalk(); talk.leave() }
  const talkRefs = useRef({ tap: (_: string, _ask?: LaraAct) => {}, leave: () => {}, away: () => {}, act: (_: LaraAct) => {}, askNow: (): LaraAct | null => null })
  talkRefs.current = {
    askNow,
    tap: (words, ask) => { if (!talkingRef.current) startTalk(words, ask); else if (talk.chatter(words)) noteSaying(words.replace(/\n/g, ' ')) },
    leave: leaveTalk,
    // ほかの所をタップ: 書きかけの文がある・考えているところなら、しまわない
    away: () => { if (draftRef.current.trim() || talk.busy) return; const a = nextAct.current; leaveTalk(); if (a) doAct(a) },
    act: (a) => { leaveTalk(); doAct(a) },
  }
  // さそいにのったら、返事を読めるだけ待ってから、本当に始める（続けて何か送ったときは、その返事のあとで）
  const lineAct = talk.line?.act, lineQ = talk.line?.q ?? '', lineNow = talk.line?.text ?? '', thinkingNow = talk.thinking
  useEffect(() => {
    if (!talking) return
    if (lineAct) nextAct.current = lineAct
    else if (/やめ|待って|まって|あとで/.test(lineQ)) nextAct.current = null   // 「やっぱりやめとく」
    if (!nextAct.current || thinkingNow) return
    let id = 0
    const go = () => {
      const a = nextAct.current
      if (!a) return
      if (draftRef.current.trim()) { id = window.setTimeout(go, 800); return }
      talkRefs.current.act(a)
    }
    id = window.setTimeout(go, Math.min(5000, bubbleMs(lineNow)))
    return () => window.clearTimeout(id)
  }, [talking, lineAct, lineQ, lineNow, thinkingNow])
  // タップしただけの会話は、何もしなければ、少しして LaRa が自分のことに戻る
  const idle = talking && casual && !!talk.line && !thinkingNow && !talk.line.q && !talk.line.plan && talk.line.more === undefined
  useEffect(() => {
    if (!idle) return
    const id = window.setTimeout(() => talkRefs.current.leave(), CASUAL_MS + lineNow.length * 90)
    return () => window.clearTimeout(id)
  }, [idle, lineNow])
  // 返事が変わるたびに小さな仕草
  const mood = talk.line?.mood, lineText = talk.line?.text
  useEffect(() => { if (talking && mood) sceneRef.current?.residentReply(mood) }, [talking, mood, lineText])
  // おしゃべりの返事にも声を
  useEffect(() => { if (talking && lineText) sound.voice(lineText) }, [talking, lineText])
  // まわりの音: ホームにいる間だけ。お店の中では波が遠くにかすかに、外では近くに。夜は虫の声
  useEffect(() => { sound.activate(true); return () => sound.activate(false) }, [])
  useEffect(() => { sound.ambient({ outside: area === 'outside' || area === 'going-in' ? 1 : 0, night: part === 'night', rain: sky === 'rain' ? fall : 0 }) }, [area, part, sky, fall])
  // 天気が変わったら、お店の空・灯り・雨に映す
  useEffect(() => { sceneRef.current?.setWeather(weather ? { sky, fall } : null) }, [weather, sky, fall])
  // 吹き出しは LaRa の頭の上に。回したときにもついていくよう、話している間はときどき位置を見直す
  useEffect(() => {
    if (!talking) return
    const place = () => {
      const pos = sceneRef.current?.residentScreenPos(), box = ref.current?.getBoundingClientRect()
      if (!pos || !box) return
      const w = Math.min(300, box.width - 24)
      const x = Math.round(Math.min(Math.max(pos.x - box.left, w / 2 + 12), box.width - w / 2 - 12)), y = Math.round(pos.y - box.top)
      const hx = Math.round(pos.x - box.left)
      // 頭は息をするたびに少し上下するので、数 px の揺れでは吹き出しを動かさない（ボタンが押しやすいように）
      const near = (a: number, b: number) => Math.abs(a - b) < 4
      setHead((h) => (h && near(h.x, x) && near(h.y, y) && h.w === w && near(h.hx, hx) ? h : { x, y, w, hx }))
    }
    place()
    // はじめは、カメラが LaRa に寄っていくので、こまめに
    let id = window.setInterval(place, 100)
    const calm = window.setTimeout(() => { window.clearInterval(id); id = window.setInterval(place, 250) }, 2500)
    return () => { window.clearTimeout(calm); window.clearInterval(id) }
  }, [talking])

  // ひとりごと: 開いて 2.5〜4 秒後に最初のあいさつ（久しぶり・さっきも来た・時間帯で変わる）、その後は 20〜40 秒おき（寝ているときは寝言をもっとまれに）。
  // LaRa が止まっているときだけ。家具のカードや吹き出しが出ているとき、話しかけているとき、画面が隠れているとき、動きを減らす設定のときは出さない
  useEffect(() => {
    if (reduced) return
    const last = readSeen(), gap = Date.now() - last
    const away = !last ? 'normal' : gap > 2 * 86400_000 ? 'long' : gap < 10 * 60_000 ? 'soon' : 'normal'
    const opened = Date.now()
    const justRecorded = takeJustRecorded()
    let id = 0
    // しばらくぶりに開いたら、LaRa がかけよってきて手をふる（記録してきたときは、黒板へ書きに行くほうを）
    const welcome = window.setTimeout(() => {
      if (last && gap > WELCOME_GAP && !justRecorded && !greetedRef.current && !talkingRef.current && !fishOnRef.current && !skyOnRef.current) sceneRef.current?.welcome()
    }, 900)
    const speak = () => {
      const scene = sceneRef.current
      const st = scene?.residentStatus()
      // ふだんは止まっているときだけ話す。開いたときのあいさつと予定は、歩いている途中でも立ち止まって言う（郵便受けへ歩いていくと言いそびれるので）
      const firstWords = (!greetedRef.current && Date.now() - opened < 12_000) || (!agendaSaidRef.current && !!agendaRef.current && Date.now() - opened < 60_000)
      if (!scene || !st || document.hidden || fishOnRef.current || skyOnRef.current || pickedRef.current || talkingRef.current || bubbleRef.current || friendRef.current.saying() || !(st.arrived || st.sleeping || firstWords)) { id = window.setTimeout(speak, firstWords ? 1000 : 4000); return }
      const ctx = voiceCtx(st)
      // あいさつは開いてすぐのときだけ（遅れて出ると、来たばかりのように聞こえる）
      const greet = !greetedRef.current && Date.now() - opened < 12_000
      greetedRef.current = true
      // 記録してから戻ってきたら、あいさつの代わりに黒板へ書きに行って、そのことを言う
      const recorded = greet && justRecorded && !ctx.sleeping
      if (recorded) scene.writeChalk()
      // 予定: まだ言っていなくて、開いてから 1 分以内なら言う（あいさつに間に合えば続けて、間に合わなければ届いたときに）
      const agendaNow = !agendaSaidRef.current && agendaRef.current && !ctx.sleeping && Date.now() - opened < 60_000 ? agendaRef.current : null
      if (agendaNow) agendaSaidRef.current = true
      // ときどき、ひとりごとのかわりに「つり、しない？」とさそう
      // さそうのも、ほかの知らせや案内と続けては言わない（talkPace.ts）
      const ask = !greet && !agendaNow && !ctx.sleeping && !ctx.waking && !topicSoon() && Math.random() < ASK_CHANCE ? talkRefs.current.askNow() : null
      if (ask) noteTopic()
      if (ask) say(scene, [chatLine(`ask_${ask}`)], ask)
      else say(scene, greet ? [...(recorded ? recordedLine() : greetLine(ctx, away)), ...(agendaNow ? [agendaNow] : [])] : agendaNow ? [agendaNow] : monologue(ctx))
      id = window.setTimeout(speak, st.sleeping ? 40000 + Math.random() * 30000 : 20000 + Math.random() * 20000)
    }
    id = window.setTimeout(speak, 2500 + Math.random() * 1500)
    // 予定があいさつの後に届いたら、次のひとことを待たずに少ししてから言う
    speakSoonRef.current = () => { if (greetedRef.current && !agendaSaidRef.current && Date.now() - opened < 60_000) { window.clearTimeout(id); id = window.setTimeout(speak, 1500) } }
    return () => { window.clearTimeout(welcome); window.clearTimeout(id); speakSoonRef.current = () => {} }
  }, [reduced])
  useEffect(() => { if (agenda) speakSoonRef.current() }, [agenda])
  // 友達が遊びに来る: 設定画面の「今すぐ呼ぶ」ならすぐ。そうでなければ昼間に、設定の頻度で日に 1 回だけ抽選（来る日は開いてから 15〜45 秒後）
  useEffect(() => {
    const called = takeFriendCall()
    if (called) { const id = window.setTimeout(() => friendRef.current.visit(called), 1500); return () => window.clearTimeout(id) }
    if (reduced || !friendHours(new Date().getHours())) return
    const c = FRIENDS.find((f) => planVisit(f.id, VISIT_CHANCE[friendPrefs[f.id] ?? 'sometimes'], today()))
    if (!c) return
    const id = window.setTimeout(() => friendRef.current.visit(c.id), 15_000 + Math.random() * 30_000)
    return () => window.clearTimeout(id)
  // 開いたときに 1 回だけ決める
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // デバッグ・確認用: window.__laraVisit('luru')・window.__laraAsk('fish')（LaRa がさそう）。画面を離れたら消す
  useEffect(() => {
    const w = window as unknown as { __laraVisit?: (id: CharacterId) => void; __laraAsk?: (a: LaraAct) => void }
    w.__laraVisit = friend.visit
    w.__laraAsk = (a) => { if (sceneRef.current) say(sceneRef.current, [chatLine(`ask_${a}`)], a) }
    return () => { delete w.__laraVisit; delete w.__laraAsk }
  })

  // 開いている間は「最後に見た時刻」を更新（次に開いたときのあいさつ用）
  useEffect(() => {
    writeSeen()
    const id = window.setInterval(writeSeen, 60_000)
    document.addEventListener('visibilitychange', writeSeen)
    return () => { writeSeen(); window.clearInterval(id); document.removeEventListener('visibilitychange', writeSeen) }
  }, [])
  useEffect(() => () => { window.clearTimeout(hideRef.current); for (const id of seqRef.current) window.clearTimeout(id) }, [])

  useEffect(() => {
    sceneRef.current?.setCounts({ books: Math.min(24, counts.recipes), cards: Math.min(12, counts.clips), leaves, decor, chalk: Math.min(30, counts.menuLogs), inbox: counts.inbox })
  }, [counts, leaves, decor])

  useEffect(() => { worriedRef.current = worried; sceneRef.current?.setResidentMood(worried ? 'worried' : 'idle') }, [worried])

  useEffect(() => { outfitRef.current = outfit; sceneRef.current?.setResidentOutfit(outfit) }, [outfit])
  useEffect(() => {
    const tick = () => setDay(today())
    const id = window.setInterval(tick, 10 * 60 * 1000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])
  // 照明の時間帯（朝・昼・夕・夜）も、開いたままで変わるように 1 分ごとに見直す
  useEffect(() => {
    const tick = () => { const p = dayPart(); if (p !== partRef.current) { partRef.current = p; sceneRef.current?.setMode(p); setPart(p) } }
    const id = window.setInterval(tick, 60 * 1000)
    document.addEventListener('visibilitychange', tick)
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])

  const info = picked ? HOT[picked] : null
  /** ひとりごとの吹き出しがさそいで、いま答えられるか */
  const canAnswer = !!bubble?.ask && !talking && !fishing.on && !gacha.on && !farm.on && !scope.on && !isle.on && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && !seasons.sky.watching && !room.edit && !yard.edit
  // お店の中にいる・外から帰ってくる途中（それ以外は「おみせ」を出す）
  const toOutside = area === 'inside' || area === 'going-in'
  /** うしろが暗い（夜・ぼうえんきょうをのぞいている間） */
  const onDark = part === 'night' || (scope.on && scope.seeing)
  /** ふだんの眺め（遊び・話・模様替えの間ではない）: 見わたすボタンを出す */
  const freeLook = !talking && !fishing.on && !gacha.on && !farm.on && !scope.on && !isle.on && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && !seasons.sky.watching && !room.edit && !yard.edit
  /** 指で見まわして、いつもの向きから動いているときだけ: いつもの向きへ戻す */
  const turnBack = look.turned && <button type="button" className={cx(AREA_BTN, 'pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); look.reset() }}><IconTurnBack size={20} /> 向きを戻す</button>
  /** 家具のページを開く: その家具へカメラが寄ってから、ページへ */
  const openPlace = (h: Place) => { sound.play({ kind: 'click' }); const sc = sceneRef.current; if (!sc) { nav(HOT[h].to); return } void sc.focusOn(h).then(() => nav(HOT[h].to)) }

  return (
    <div className="fixed inset-x-0 top-0 bottom-[calc(var(--tabbar-h)+var(--safe-bottom))] md:bottom-0 md:left-[var(--rail-w)] md:[--safe-left:0px]">
      <div ref={ref} className="absolute inset-0" />
      <div ref={badgeRef} className="pointer-events-none absolute hidden -translate-x-1/2 -translate-y-1/2 rounded-chip bg-brick-500 px-1.5 text-center text-[12px] font-bold leading-[22px] text-white shadow-card" style={{ minWidth: 22, height: 22 }} />

      {/* 相談の答えが届いていたら、LaRa の頭の上に（LaRa をタップしても同じ） */}
      <AnswerMark on={answers > 0 && !talking && !bubble && !fishing.on && !gacha.on && !farm.on && !scope.on && !isle.on && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && !seasons.sky.watching && !room.edit && !yard.edit && !info} boxRef={ref} at={() => sceneRef.current?.residentScreenPos()} onOpen={() => startTalk()} />

      {/* 空のかすみ: 上のふちを空の色でうっすら覆って、店名と日付を読みやすくする（お店の奥は海と空） */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-28" style={{ background: `linear-gradient(to bottom, ${skyHaze(part, sky)}, transparent)` }} />
      {/* ぼうえんきょうをのぞいている間: 丸いレンズ（まわりを暗くする） */}
      <ScopeLens scope={scope} />
      {/* 上部: ブランド + 日付 + 3D/2D の切り替え + 設定 */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 pl-4 pr-[max(16px,var(--safe-right))] pt-[calc(10px+var(--safe-top))] max-[359px]:pl-3 max-[359px]:pr-3">
        {/* 夜と、ぼうえんきょうの間は、うしろが暗いので、店名と日付を明るい色に */}
        {/* 右の 4 つに文字が付いたので、左は少し小さく（スマホの幅で 1 行に収まるように） */}
        <div className="shrink-0">
          <div className={cx('font-display text-[22px] font-extrabold leading-none tracking-wide', onDark && 'text-oat-50')}>LaRa</div>
          <div className={cx('mt-1 whitespace-nowrap text-[11px] font-bold tracking-wider', onDark ? 'text-oat-200/80' : 'text-muted')}>{formatMD(today())}</div>
          {/* いまの宮崎の空と気温。押すと LaRa が天気を教えてくれる */}
          <div className="mt-1.5 flex flex-col items-start gap-1.5">
            {weather && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && <WeatherChip weather={weather} night={part === 'night'} onTap={() => {
              const scene = sceneRef.current
              if (!scene || talkingRef.current) return
              sound.play({ kind: 'click' })
              greetedRef.current = true
              say(scene, weatherReport(weather, { sleeping: scene.residentStatus().sleeping }))
            }} />}
            {/* いま持っている貝がら。押すとカタログ */}
            <ShellChip shells={shells} onOpen={() => { sound.play({ kind: 'click' }); shells.opened(); setCatalogOpen(true) }} />
          </div>
        </div>
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5 max-[359px]:gap-1">
            <AgendaChip />
            <AlbumChip where="浜辺" />
            <HomeModeChip showing="3d" />
            <SettingsChip />
          </div>
          {/* 見わたす: まわす・島ぜんたい（動かすのは、世界をなぞるだけ）。遊びや話の間は出さない */}
          {freeLook && <LookPad sceneRef={sceneRef} onTap={() => sound.play({ kind: 'click' })} />}
        </div>
      </div>

      {/* 住人の吹き出し */}
      <AnimatePresence>
        {bubble && !yard.edit && (
          <motion.div key={bubble.text + bubble.x} initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
            className={cx('absolute w-max -translate-x-1/2 -translate-y-full rounded-card border border-line bg-paper px-3 py-2 text-[13px] font-bold shadow-card', !canAnswer && 'pointer-events-none')}
            style={{ left: bubble.x, top: bubble.y - 8, maxWidth: BUBBLE_MAX }}>
            {/* 長いセリフは、句読点のところで 2 行に分ける（1 文字だけが 2 行目に落ちないように） */}
            <div role="status" aria-label="LaRa のひとこと">{bubbleLines(bubble.text).map((line, i) => <span key={i} className="block">{line}</span>)}</div>
            {/* さそわれたら、ひと押しで答えられる（答えなくても、少ししたら消えるだけ） */}
            {canAnswer && <AskButtons onAnswer={answerAsk} />}
          </motion.div>
        )}
      </AnimatePresence>

      {/* かくれんぼ: さがしている子がいるほうの矢じるし・「もういいかーい」の目かくし */}
      <HideArrow hide={hide} />
      <HideCount hide={hide} />

      {/* 遊びに来た友達（LuRu など）の吹き出し */}
      <FriendBubble bubble={friend.bubble} max={BUBBLE_MAX} />

      {/* 話しかけたときの返事の吹き出し。出るときだけふわっと。消えるときはすぐ消す
          （消えるアニメーションは、次の返事や「やめる」が重なると途中で止まって吹き出しが残ることがあるので使わない） */}
      {talking && talk.line && head && (
        <>
          <motion.div key={talk.line.text} role="status" aria-label="LaRa の返事" initial={{ opacity: 0, y: 6, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            className="absolute z-10 -translate-x-1/2 -translate-y-full transition-[left,top] duration-100 ease-linear overflow-y-auto overscroll-contain rounded-card border border-line bg-paper px-3.5 py-2.5 text-[14px] font-bold leading-relaxed shadow-card"
            style={{ left: head.x, top: head.y - 10, width: 'max-content', maxWidth: head.w, maxHeight: Math.max(120, head.y - 70) }}>
            <TalkBubbleBody talk={talk} onLink={(to) => { leaveTalk(); nav(to) }} />
          </motion.div>
          <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-hidden
            className="pointer-events-none absolute z-10 size-3 -translate-x-1/2 rotate-45 border-r border-b border-line bg-paper transition-[left,top] duration-100 ease-linear" style={{ left: head.hx, top: head.y - 16.5 }} />
        </>
      )}

      {/* 下部: 案内シート。枠そのものはタップを受け止めない（ボタンの無いところは、うしろの庭や浜辺にさわれる） */}
      {!room.edit && !yard.edit && <div ref={look.low} className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2 pb-3 pl-4 pr-[max(16px,var(--safe-right))]">
        {/* 小物を選んだときは、その名前と「開く」。× で閉じられる。出ていても下のボタンは消さない */}
        {info && !talking && !fishing.on && !gacha.on && !farm.on && !scope.on && !isle.on && !hide.on && !sweets.on && !castle.on && !stars.on && !tunes.on && !kites.on && !rolls.on && !latte.on && !seasons.sky.watching && (
          <motion.div layout role="group" aria-label={info.name} className="pointer-events-auto flex items-center gap-2 rounded-card border border-line bg-paper/95 py-2 pl-4 pr-1 shadow-card backdrop-blur sm:gap-3">
            <span className="text-[26px]" aria-hidden>{info.em}</span>
            <div className="min-w-0 flex-1">
              <p className="font-display truncate text-[15px] font-bold">{info.name}</p>
              <p className="truncate text-xs text-muted">{info.sub}</p>
            </div>
            <button type="button" className="h-10 shrink-0 rounded-chip bg-green-600 px-3 text-[14px] font-bold text-white" onClick={() => picked && openPlace(picked)}>開く →</button>
            <button type="button" aria-label="閉じる" onClick={() => setPicked(null)} className="hit grid size-10 shrink-0 place-items-center rounded-full text-muted"><IconX size={18} /></button>
          </motion.div>
        )}
        {(fishing.on || farm.on || isle.on) && look.turned && <div className="flex">{turnBack}</div>}
        {/* 釣りをしている間は、下のボタンの代わりに: 投げる・ひく・釣れたもの・図鑑 */}
        {fishing.on ? <FishingPanel fishing={fishing} guest={false} visited={menuToday} /> : gacha.on ? <GachaPanel gacha={gacha} shells={shells} room={room} guest={false} onShow={(item) => { gacha.stop(); onBought(item) }} onRoomEdit={startRoomEdit} onYardEdit={startYardEdit} /> : farm.on ? <FarmPanel farm={farm} /> : scope.on ? <ScopePanel scope={scope} /> : isle.on ? <IslePanel isle={isle} /> : hide.on ? <HidePanel hide={hide} /> : sweets.on ? <SweetsPanel sweets={sweets} /> : castle.on ? <CastlePanel castle={castle} /> : stars.on ? <StarsPanel stars={stars} /> : tunes.on ? <TunesPanel tunes={tunes} /> : kites.on ? <KitesPanel kites={kites} /> : rolls.on ? <RollsPanel rolls={rolls} /> : latte.on ? <LattePanel latte={latte} /> : seasons.sky.watching ? <SkyPanel sky={seasons.sky} onStop={() => { sound.play({ kind: 'click' }); stopSky() }} /> : talking ? <div className="pointer-events-auto"><TalkBar talk={talk} onClose={stopTalk} focus={!casual} can={canDo()} onTouch={() => setCasual(false)} onDraft={(t) => { draftRef.current = t }} /></div> : (
          // することのボタンだけ。左は遊び（多いときは上へ折り返す）、右は「今日を記録」。
          // 話すのは LaRa を、おでかけは外の地面をタップ（ボタンは置かない。はじめの 1 回だけ LaRa が教える）
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 flex-wrap-reverse items-end gap-2">
              {/* 見えないけれど、キーボードと読み上げでは押せる（3D の絵の中は、指でしかさわれないので） */}
              <button type="button" aria-label="LaRa と話す" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => startTalk()}><IconChat size={20} /> 話す</button>
              {toOutside && <button type="button" aria-label="そと（お店の外へ）" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); sceneRef.current?.goOutside() }}><IconPalm size={20} /> そと</button>}
              {gacha.ready && <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startGacha() }}>{GACHA_NAME}</button>}
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startFarm() }}>{FARM_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startScope() }}>{SCOPE_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startIsle() }}>{ISLE_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startHide() }}>{HIDE_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startSweets() }}>{SWEETS_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startCastle() }}>{CASTLE_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startStars() }}>{STARS_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startTunes() }}>{TUNES_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startKites() }}>{KITES_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startRolls() }}>{ROLLS_NAME}</button>
              <button type="button" className={cx(AREA_BTN, 'key-only pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startLatte() }}>{LATTE_NAME}</button>
              {/* 桟橋で釣りをする（カメラが桟橋へ。LaRa は来られるときは見に来る） */}
              <button type="button" aria-label="つりをする" className={cx(AREA_BTN, 'pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); startFishing() }}><IconFish size={20} /> つり</button>
              {/* LaRa が外にいる間だけ: お店にもどる（玄関まで歩いて、ドアから入る。出かける途中なら引き返す）。お店をタップしても同じ。
                  浜辺や桟橋にいて、お店が画面に見えていないときのために置いておく */}
              {!toOutside && <button type="button" aria-label="お店にもどる" className={cx(AREA_BTN, 'pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); sceneRef.current?.goInside() }}><IconHome size={20} /> おみせ</button>}
              {/* 模様替え（お店の中のものを、ひとつでも持っているときだけ）: 置き場所のしるしが出て、置くものをえらべる */}
              {room.has && <button type="button" aria-label="模様替えをする" className={cx(AREA_BTN, 'pointer-events-auto', !toOutside && 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startRoomEdit() }}><IconSofa size={20} /> 模様替え</button>}
              {/* 原っぱに物を置く: LaRa が外にいる間、模様替えの代わりに出る（原っぱの立て札をタップしても同じ） */}
              <button type="button" aria-label="原っぱに物を置く" className={cx(AREA_BTN, 'pointer-events-auto', toOutside && 'key-only')} onClick={() => { sound.play({ kind: 'click' }); startYardEdit() }}><IconSprout size={20} /> 原っぱ</button>
              {/* 晴れた夜・花火の夜: 夜空を見る（カメラが桟橋のつけ根から空を見上げる。特別な夜は名前が変わる） */}
              <SkyButton sky={seasons.sky} className={cx(AREA_BTN, 'pointer-events-auto')} onStart={() => { sound.play({ kind: 'click' }); startSky() }} />
              {turnBack}
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2">
              {/* お客さんが会員証を見せたら、ここから 1 回で読める（LaRa Club の準備ができているときだけ。設定の中にもある） */}
              {clubConfigured && <button type="button" className={cx(AREA_BTN, 'pointer-events-auto')} onClick={() => { sound.play({ kind: 'click' }); nav(paths.settingsClub, { state: { from: 'home' } }) }}><IconCard size={20} /> 会員証を読む</button>}
              <button type="button" className="pointer-events-auto h-11 shrink-0 rounded-chip bg-green-600 px-4 text-[14px] font-bold text-white shadow-card" onClick={() => nav(paths.menuDay(today()))}>今日を記録</button>
            </div>
          </div>
        )}
      </div>}
      {/* 模様替えの間は、下のボタンの代わりに: 置き場所のボタン・かべ紙やゆかを替える・おわる */}
      {room.edit && (
        <RoomEditor room={room} owned={shells.book.owned} sceneRef={sceneRef}
          above={turnBack} />
      )}
      {yard.edit && <YardEditor yard={yard} owned={shells.book.owned} sceneRef={sceneRef} above={turnBack} />}
      <CatalogSheet shells={shells} room={room} yard={yard} open={catalogOpen} onClose={() => setCatalogOpen(false)} guest={false} onBought={onBought} onRoomEdit={() => { setCatalogOpen(false); startRoomEdit() }} onYardEdit={() => { setCatalogOpen(false); startYardEdit() }} />
    </div>
  )
}

export default ShopHome
