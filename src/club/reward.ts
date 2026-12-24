import type { ClubRewardRow } from '@/lib/supabase/database.types'
import { CARD_SIZE } from './stamps'

/**
 * スタンプのごほうび: カード 1 枚（10 個）で 1 つ。お店で渡したら、お店の人が印をつける（表 club_rewards。お客さんは読むだけ）。
 * - 何を渡すかはまだ決まっていないので、画面では「ごほうび」とだけ言う。決まったら REWARD_WHAT に書くと、会員証とお店の画面の両方に出る
 * - 使わずにためておける。減らさない・急がせない（「早く使ってね」とは言わない）
 */
export const REWARD_WHAT: string | null = null

/** お店で受け取ったごほうび 1 つ（どのカードの分か・いつ） */
export type RewardGiven = Pick<ClubRewardRow, 'card_no' | 'created_at'>

/** まだ受け取っていないごほうびの数。データベースの club_reward_state と同じ数え方（渡すのは、古いカードから順に） */
export function rewardsWaiting(total: number, given: RewardGiven[]): number {
  return Math.max(0, Math.floor(total / CARD_SIZE) - given.reduce((max, r) => Math.max(max, r.card_no), 0))
}
