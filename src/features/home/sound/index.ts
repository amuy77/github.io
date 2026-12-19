import { getSettings, subscribeSettings } from '@/features/settings/useSettings'
import { sound } from './engine'

// 設定の「音」と音のエンジンをつなぐ（オフにしたら、その場で止まる）。最初のタップで音が出せるようになる
sound.setEnabled(getSettings().sound)
subscribeSettings(() => sound.setEnabled(getSettings().sound))
sound.bind()

export { sound }
export type { Ambience, SoundEvent, Surface } from './engine'
