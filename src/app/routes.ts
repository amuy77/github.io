export const paths = {
  home: '/',
  login: '/login',
  clips: '/clips',
  clip: (id: string) => `/clips/${id}`,
  add: '/add',
  recipes: '/recipes',
  recipeNew: '/recipes/new',
  recipe: (id: string) => `/recipes/${id}`,
  recipeEdit: (id: string) => `/recipes/${id}/edit`,
  recipeCompare: (id: string) => `/recipes/${id}/compare`,
  /** ノートの「メニュー」: お店のメニュー（確定して出しているレシピ）。下のタブの /menu（日々の記録）とは別 */
  shopMenu: '/shop-menu',
  /** お店のメニュー › お客さんのメニュー（LaRa Club に出している品） */
  publicMenu: '/shop-menu/public',
  /** お客さんのメニュー › お店に置くカード（QR） */
  publicMenuCard: '/shop-menu/public/card',
  /** ノートの「お店」: 行って気に入ったお店（Google マップのリンクで溜める） */
  places: '/places',
  place: (id: string) => `/places/${id}`,
  ask: '/ask',
  menu: '/menu',
  menuDay: (date: string) => `/menu/${date}`,
  menuStats: '/menu/stats',
  inbox: '/inbox',
  settings: '/settings',
  settingsProfile: '/settings/profile',
  settingsOutfit: '/settings/outfit',
  settingsFriends: '/settings/friends',
  settingsRules: '/settings/rules',
  settingsGenres: '/settings/genres',
  settingsPrices: '/settings/prices',
  settingsInstall: '/settings/install',
  settingsNotify: '/settings/notify',
  /** 設定 › 会員証を読む（LaRa Club のお客さんにスタンプを押す） */
  settingsClub: '/settings/club',
  settingsClubStats: '/settings/club/stats',
  /** 設定 › お店のカレンダー（いつもの時間・お休み・イベント。LaRa Club に出る） */
  shopCalendar: '/settings/calendar',
  devUi: '/dev/ui',
} as const
