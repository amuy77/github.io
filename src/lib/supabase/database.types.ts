// supabase/migrations/20260927000000_init.sql に対応する型。
// プロジェクト作成後は MCP の generate_typescript_types で置き換えてよい（構造は同じ）。

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type ClipType = 'photo' | 'link' | 'note' | 'idea'
/** idea = 自分のアイデア、reference = 参考、unsorted = まだ仕分けていない */
export type ClipPurpose = 'idea' | 'reference' | 'unsorted'
/** ネタ帳のカテゴリの key（既定の 'sandwich' 'drink' 'wine' 'beer' 'coffee' 'shop' 'other' か、追加した 'c_xxxx'） */
export type ClipCategory = string
export type RecipeStatus = 'draft' | 'published'
/** menu = お店で出す確定メニュー、reference = 参考にしたいレシピ、unsorted = まだ仕分けていない */
export type RecipePurpose = 'menu' | 'idea' | 'reference' | 'unsorted'
export type RecipeSourceKind = 'manual' | 'ai_image' | 'ai_text' | 'text_paste'
export type AiJobKind = 'recipe_from_image' | 'recipe_from_text' | 'clip_from_image' | 'auto_from_image' | 'redo' | 'consult' | 'weekly_insights'
export type AiJobStatus = 'pending' | 'processing' | 'done' | 'failed' | 'cancelled'
export type { GenreColor } from '@/lib/genreColors'
import type { GenreColor } from '@/lib/genreColors'

export interface ImageRef { path: string; thumb_path: string; w: number; h: number; bytes: number }
export interface Ingredient { name: string; amount: string }
export interface LinkPreview { title?: string; description?: string; image?: string; site_name?: string; final_url?: string; instagram_blocked?: boolean; fetched_at?: string }
export interface Insight { kind: 'praise' | 'bias' | 'popular' | 'suggestion' | 'reminder'; emoji: string; title: string; body: string }

type Timestamps = { created_at: string; updated_at: string }

export type GenreRow = Timestamps & { id: string; user_id: string; name: string; color: GenreColor; sort_order: number
  /** アイコンの絵文字。空なら名前から自動 */
  emoji: string }
/** ネタ帳のカテゴリ（店主が追加・編集できる） */
export type ClipCategoryRow = Timestamps & { id: string; user_id: string; key: string; name: string; emoji: string; sort_order: number }
export type ClipRow = Timestamps & {
  id: string; user_id: string; type: ClipType; title: string; note: string; url: string | null
  images: ImageRef[]; preview: LinkPreview | null; category: ClipCategory; tags: string[]; shop_name: string | null; favorite: boolean
  /** 1〜5。null は保留（未評価） */
  rating: number | null
  /** AI が作って、まだ確認していない */
  needs_review: boolean
  /** アイデアか参考か */
  purpose: ClipPurpose
  /** ジャンル（図鑑と共通）。null はジャンルなし */
  genre_id: string | null
}
export type RecipeRow = Timestamps & {
  id: string; user_id: string; title: string; genre_id: string | null; hero_image: ImageRef | null
  ingredients: Ingredient[]; steps: string[]; notes: string; source_clip_id: string | null; source_kind: RecipeSourceKind
  source_job_id: string | null; status: RecipeStatus; favorite: boolean
  /** 1〜3。null は保留（未評価） */
  rating: number | null
  /** 同じ料理のグループ。グループ最初のレシピの id（最初のレシピ自身は null） */
  family_id: string | null
  /** 「試作2」「A案」など */
  variant_label: string
  /** グループ内の本命（採用中） */
  is_main: boolean
  /** 確定メニューか参考レシピか */
  purpose: RecipePurpose
  /** 価格（税込・円）。null は未設定。SQL を流す前の DB では返ってこない（undefined） */
  price?: number | null
}
export type MenuLogRow = Timestamps & { id: string; user_id: string; log_date: string; note: string }
export type MenuLogItemRow = { id: string; user_id: string; menu_log_id: string; recipe_id: string; sold_count: number | null; created_at: string }
export type AiJobRow = {
  id: string; user_id: string; kind: AiJobKind; status: AiJobStatus; payload: Json; result: Json | null; error: string | null
  attempts: number; started_at: string | null; finished_at: string | null; created_at: string
}
/** 裏方（first = 一次、deep = 精読）を最後に起こしたときの様子。ok なら、送ったらすぐ読みに行ける */
export type AiWorkerWakeRow = { worker: 'first' | 'deep'; woke_at: string | null; tries: number; ok: boolean; status: string }
export type AiPreferenceRow = Timestamps & { id: string; user_id: string; rule: string; example: string; source_job_id: string | null; active: boolean }
/** LaRa が会話でおぼえたこと。同じお店の人は全部見える（LaRa は 1 匹の家族） */
export type LaraMemoryRow = Timestamps & { id: string; shop_id: string; user_id: string; kind: 'shop' | 'plan' | 'person' | 'moment'; text: string }
/** LaRa の新しいことば（お店でつぶやくひとりごと）。say は吹き出しの並び */
export type LaraLineRow = { id: string; shop_id: string; say: string[]; scene: 'any' | 'morning' | 'day' | 'evening' | 'late' | 'tap' | 'sleep'; source: 'talk' | 'daily'; until_date: string | null; created_at: string }
/** ためておいた返事（よくある話しかけに使う）。heard_at は最後に使った時刻（まだなら null） */
export type LaraReplyRow = { id: string; shop_id: string; topic: string; say: string; part: 'any' | 'morning' | 'day' | 'evening' | 'night'; season: 'any' | 'spring' | 'summer' | 'autumn' | 'winter'; act: string | null; source: 'seed' | 'daily'; heard_at: string | null; created_at: string }
/** LaRa と話すのに使った分（数だけ）。cost_usd は PostgREST の設定しだいで文字列で来ることがある */
export type LaraChatUsageRow = { id: string; shop_id: string; user_id: string; model: string; rounds: number; input_tokens: number; cache_write_tokens: number; cache_read_tokens: number; output_tokens: number; cost_usd: number | string; created_at: string }
export type AiInsightRow = { id: string; user_id: string; week_start: string; insights: Insight[]; model: string; created_at: string }

/** お店（段階 1）。データは人ごとのまま、同じお店の人を表すだけ */
/** 材料の仕入れ値（原価の計算用）。例: ベーコン 1 kg 1800 円 */
export type IngredientPriceRow = Timestamps & { id: string; user_id: string; name: string; buy_amount: number; buy_unit: string; buy_price: number }
export type ShopRow = { id: string; name: string; created_at: string }
export type ShopMemberRow = { shop_id: string; user_id: string; role: 'owner' | 'staff'; display_name: string; created_at: string }
/** お気に入りのお店（行って気に入ったお店。Google マップのリンクから） */
export type PlaceRow = Timestamps & {
  id: string; user_id: string; name: string
  /** 貼ったリンク / たどった先の Google マップの URL */
  url: string | null; maps_url: string | null
  lat: number | null; lng: number | null
  address: string
  /** 「渋谷区」「鎌倉市」など */
  area: string
  /** お店のジャンル（カフェ・ラーメンなど。ネタ帳・レシピのジャンルとは別） */
  cuisine: string
  /** 1 人あたり。1: 〜¥1,000 … 5: ¥5,000〜 */
  price_band: number | null
  /** 1〜5 */
  rating: number | null
  /** また行きたい */
  revisit: boolean
  note: string
  images: ImageRef[]
  visited_on: string | null
}

/** 日ごとの天気（記録に付ける。気象庁の観測から。sky は昼間の主な空） */
export type DayWeatherRow = Timestamps & {
  user_id: string
  /** YYYY-MM-DD（日本時間） */
  day: string
  place: string
  sky: 'clear' | 'cloudy' | 'rain' | 'snow'
  /** 予報のことば（例: くもり 夜 雨）。その日のうちに見たときだけ */
  summary: string
  tmax: number | null; tmin: number | null
  /** その日に降った雨（mm） */
  rain_mm: number | null
  /** 昼間の日照（時間） */
  sun_hours: number | null
  /** その日の終わりまでの観測で決めた値か */
  final: boolean
}

/** お知らせ（プッシュ通知）を受け取る端末と、その端末の設定 */
export type PushSubscriptionRow = Timestamps & {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  device: string
  morning: boolean
  /** 朝のお知らせの時刻（日本時間 HH:MM） */
  morning_time: string
  weekly: boolean
  fail_count: number
  last_ok_at: string | null
}

type GeneratedKeys = 'id' | 'user_id' | 'created_at' | 'updated_at'
/** LaRa Club の会員（お客さん 1 人 1 行）。本人は自分と家族の行、スタッフは自分のお店の会員が読める。family_id: 同じカードを使う家族（20261231000000 を当てたあと） */
export type ClubMemberRow = Timestamps & { user_id: string; shop_id: string; member_no: number; display_name: string; family_id?: string | null }
/** 会員のひみつ（本人だけが読める）。qr_secret から、会員証の 30 秒ごとに変わる 6 けたを作る */
export type ClubMemberSecretRow = { user_id: string; line_sub: string; qr_secret: string }
/** 来店（スタンプ 1 個 = 1 行。1 人 1 日 1 個まで） */
export type ClubVisitRow = { id: string; user_id: string; shop_id: string; day: string; staff_id: string | null; created_at: string }
/** お店側の LaRa の島の記録（お店で 1 行。20270115000000 を当てたあと）。中身の形は features/play/playBook.ts */
/** あける時間・しめる時間（'10:00' の形） */
export type OpenHours = { o: string; c: string }
/** いつもの営業時間（お店 1 つに 1 行。20270116000000 を当てたあと）。week は日曜から土曜まで 7 つ。null は定休日。since はオープンの日（null は、まだ決まっていない） */
export type ShopHoursRow = { shop_id: string; week: (OpenHours | null)[]; since: string | null; note: string; created_at: string; updated_at: string }
/** その日だけのこと。closed: お休み / hours: 時間がちがう日 / event: イベント・お知らせ。last_day は、その日もふくむ */
export type ShopDayKind = 'closed' | 'hours' | 'event'
export type ShopDayRow = { id: string; shop_id: string; kind: ShopDayKind; day: string; last_day: string; opens: string | null; closes: string | null; title: string; note: string; created_at: string; updated_at: string }
export type ShopPlayRow = { shop_id: string; data: object; rev: number; updated_at: string }
/** 遊んだ記録（1 人 1 行。本人だけ）。中身の形は features/play/playBook.ts。rev は書くたびに 1 ふえる */
export type ClubPlayRow = { user_id: string; data: object; rev: number; updated_at: string }
/** 家族でいっしょの「LaRa のお店」の記録（家族で 1 行。20261231010000 を当てたあと）。「食べたよ」は入らない */
export type ClubFamilyPlayRow = { family_id: string; data: object; rev: number; updated_at: string }
/** スマホのない子（20270101000000 を当てたあと）。user_id: 入れた会員。name: 呼び名だけ。data: その子の「食べたよ」（menu）だけ */
/** 「お店の人に教えてもいいよ」の印。kid_id が null なら、えらんだ本人の分 */
export type ClubTasteShareRow = { id: string; user_id: string; kid_id: string | null; created_at: string }
export type ClubKidRow = { id: string; user_id: string; name: string; data: object; rev: number; created_at: string; updated_at: string }
/** LaRa の木（お店ごとに 1 行）。visits: 今までのスタンプの合計（お店の人だけ）/ grown: きざみで切り捨てた数（お客さんは、この列だけ） */
export type ClubTreeRow = { shop_id: string; visits: number; grown: number; updated_at: string }
/** スタンプのごほうびを渡した印（カード 1 枚 = 1 行）。お客さんが読めるのは、自分の分の card_no と created_at だけ */
export type ClubRewardRow = { id: string; user_id: string; shop_id: string; card_no: number; staff_id: string | null; created_at: string }
/** まだ渡していないごほうび: いくつ / つぎに渡すカードの番号（20261230000000 から）。family: 家族で 1 枚のカードか（20261231000000 から）。どちらも、データベースの更新の前は付いてこない */
type RewardState = { rewards?: number; reward_card?: number | null; family?: boolean }
/** スタンプを取り消した結果（club_checkin_undo）。removed: 今日の分があって、消した */
export type ClubUndoResult = ({ ok: true; removed: boolean; member_no: number; name: string | null; stamps: number } & RewardState) | { ok: false; reason: string }
/** スタンプを押した結果（club_checkin） */
export type ClubCheckinResult = ({ ok: true; already: boolean; member_no: number; name: string; stamps: number } & RewardState) | { ok: false; reason: 'bad_code' | 'no_member' | 'expired' }
/** ごほうびを渡した印をつけた・取り消した結果（club_reward_give / club_reward_undo）。changed: いま、つけた（消した） */
export type ClubRewardResult = ({ ok: true; changed: boolean; member_no: number; name: string | null; stamps: number } & RewardState) | { ok: false; reason: 'no_member' | 'not_yet' }

/** 公開メニューの分け方 */
export type MenuSection = 'sandwich' | 'drink' | 'sweets' | 'other'
/** 特定原材料 9 品目（食品表示で必ず書くもの。2026-04-01 にカシューナッツが加わった） */
export type Allergen = 'shrimp' | 'cashew' | 'crab' | 'walnut' | 'wheat' | 'buckwheat' | 'egg' | 'milk' | 'peanut'
/**
 * 公開メニューの 1 品（お店が選んで、お客さんに見せる）。もとのレシピ 1 つから 1 品。
 * allergens: null は「まだ確かめていない」、空は「どれも使っていない」。visible: false は「いまは出さない」
 */
export type MenuItemRow = Timestamps & {
  id: string; shop_id: string; recipe_id: string; name: string; blurb: string; price: number | null; section: MenuSection
  allergens: Allergen[] | null; photo: ImageRef | null; visible: boolean; sort: number; created_by: string | null
  /** 材料が増えて「確かめた」がはずれる前の印（20261227010000）。データベースの更新の前は列が無い。お客さんには読めない */
  allergens_before?: Allergen[] | null
}
/** お客さん（ログインしていない人も）が読める列だけ */
export type PublicMenuItem = Pick<MenuItemRow, 'id' | 'shop_id' | 'name' | 'blurb' | 'price' | 'section' | 'allergens' | 'photo' | 'sort' | 'updated_at'>

type Table<Row extends object, Required extends keyof Row> = {
  Row: Row
  Insert: Partial<Omit<Row, Extract<GeneratedKeys, keyof Row>>> & Pick<Row, Required> & Partial<Pick<Row, Extract<GeneratedKeys, keyof Row>>>
  Update: Partial<Row>
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      genres: Table<GenreRow, 'name'>
      clips: Table<ClipRow, 'type'>
      clip_categories: Table<ClipCategoryRow, 'key' | 'name'>
      recipes: Table<RecipeRow, 'title'>
      menu_logs: Table<MenuLogRow, 'log_date'>
      menu_log_items: Table<MenuLogItemRow, 'menu_log_id' | 'recipe_id'>
      ai_jobs: Table<AiJobRow, 'kind'>
      ai_insights: Table<AiInsightRow, 'week_start' | 'insights' | 'model'>
      ai_preferences: Table<AiPreferenceRow, 'rule'>
      ai_worker_wakes: Table<AiWorkerWakeRow, 'worker'>
      lara_memories: Table<LaraMemoryRow, 'shop_id' | 'kind' | 'text'>
      lara_lines: Table<LaraLineRow, 'shop_id' | 'say'>
      lara_replies: Table<LaraReplyRow, 'shop_id' | 'topic' | 'say'>
      lara_chat_usage: Table<LaraChatUsageRow, 'shop_id' | 'model'>
      shops: Table<ShopRow, 'name'>
      ingredient_prices: Table<IngredientPriceRow, 'name' | 'buy_amount' | 'buy_unit' | 'buy_price'>
      shop_members: Table<ShopMemberRow, 'shop_id'>
      shop_play: Table<ShopPlayRow, 'shop_id' | 'data'>
      places: Table<PlaceRow, 'name'>
      day_weather: Table<DayWeatherRow, 'day' | 'sky'>
      push_subscriptions: Table<PushSubscriptionRow, 'endpoint' | 'p256dh' | 'auth'>
      club_members: Table<ClubMemberRow, 'user_id' | 'shop_id'>
      club_member_secrets: Table<ClubMemberSecretRow, 'user_id' | 'line_sub' | 'qr_secret'>
      club_visits: Table<ClubVisitRow, 'user_id' | 'shop_id' | 'day'>
      club_play: Table<ClubPlayRow, 'user_id' | 'data'>
      club_family_play: Table<ClubFamilyPlayRow, 'family_id' | 'data'>
      club_kids: Table<ClubKidRow, 'user_id' | 'name'>
      club_taste_share: Table<ClubTasteShareRow, 'user_id'>
      club_trees: Table<ClubTreeRow, never>
      club_rewards: Table<ClubRewardRow, never>
      menu_items: Table<MenuItemRow, 'shop_id' | 'recipe_id' | 'name'>
      shop_hours: Table<ShopHoursRow, 'shop_id' | 'week'>
      shop_days: Table<ShopDayRow, 'shop_id' | 'kind' | 'day' | 'last_day'>
    }
    Views: { [_ in never]: never }
    Functions: {
      activity_days: { Args: { since: string }; Returns: string[] }
      shop_activity_days: { Args: { since: string }; Returns: string[] }
      club_checkin: { Args: { p_member_no: number; p_code: string }; Returns: ClubCheckinResult }
      club_checkin_undo: { Args: { p_member_no: number }; Returns: ClubUndoResult }
      club_reward_give: { Args: { p_member_no: number; p_card_no: number }; Returns: ClubRewardResult }
      club_reward_undo: { Args: { p_member_no: number; p_card_no: number }; Returns: ClubRewardResult }
      club_friends: { Args: Record<string, never>; Returns: { ok: true; friends: { id: string; mine: string | null; name: string; sent?: { w: string[]; m?: boolean }; got?: { w: string[]; m?: boolean }; show?: true; here?: true; coming?: string }[]; signs?: { mine: string | null; here?: string; coming?: string }[] } }
      club_stats: { Args: Record<string, never>; Returns: { min: number; days: { recent: number; week: number; again: number; ate: number }; families: number; joined: number; recent: { visits: number; families: number }; before: { visits: number; families: number }; weekday: number[]; hours: number[]; again: { families: number; twice: number }; ate_families: number; sections: { section: string; families: number }[] } }
      club_menu_popular: { Args: Record<string, never>; Returns: { families: number; min: number; days: number; items: { id: string; name: string; section: string; families: number }[]; pairs: { a: string; b: string; families: number }[] } }
      club_taste: { Args: { p_member_no: number }; Returns: { ok: true; me: string[] | null; kids: { name: string; top: string[] }[] } | { ok: false; reason: 'no_member' | 'not_today' } }
      club_talk_month: { Args: Record<string, never>; Returns: { usd: number | string; replies: number; people: number } }
      save_menu_log: { Args: { p_date: string; p_note: string; p_items: { recipe_id: string; sold_count: number | null }[] }; Returns: string }
      set_main_recipe: { Args: { p_ids: string[]; p_main: string | null }; Returns: null }
      delete_recipe: { Args: { p_id: string }; Returns: null }
      delete_clip_category: { Args: { p_id: string }; Returns: null }
      reorder_genres: { Args: { p_ids: string[] }; Returns: null }
      reorder_clip_categories: { Args: { p_ids: string[] }; Returns: null }
      shop_recipes: { Args: Record<string, never>; Returns: RecipeRow[] }
      shop_clips: { Args: Record<string, never>; Returns: ClipRow[] }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
