/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/react" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY: string
  /** お知らせ（プッシュ通知）の公開鍵。入っていないビルドでは、お知らせの設定を出さない */
  readonly VITE_VAPID_PUBLIC_KEY?: string
  /** 'club' のとき、お客さん用アプリ（LaRa Club）としてビルドする。無ければお店側 */
  readonly VITE_APP_ROLE?: string
  /** LINE ログインのチャネル ID（公開してよい値）。入っていないビルドでは、LaRa Club のログインと、お店側の「会員証を読む」を出さない */
  readonly VITE_LINE_CHANNEL_ID?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
