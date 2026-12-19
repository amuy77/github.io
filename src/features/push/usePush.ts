import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { qk } from '@/lib/supabase/queryKeys'
import type { PushSubscriptionRow } from '@/lib/supabase/database.types'
import { disablePush, enablePush, pushConfigured, readPushDevice, sendTestPush, updatePushPrefs, type PushDevice } from './client'

/** この端末のお知らせの様子と、オン・オフ・設定の変更 */
export function usePush() {
  const qc = useQueryClient()
  const device = useQuery({ queryKey: qk.pushDevice, queryFn: readPushDevice, enabled: pushConfigured, staleTime: 60_000 })
  const set = (row: PushSubscriptionRow | null) => qc.setQueryData<PushDevice>(qk.pushDevice, (d) => ({ endpoint: row?.endpoint ?? null, noTable: d?.noTable ?? false, row }))
  const enable = useMutation({ mutationFn: enablePush, onSuccess: set })
  const disable = useMutation({ mutationFn: disablePush, onSuccess: () => set(null) })
  const prefs = useMutation({
    mutationFn: (patch: Parameters<typeof updatePushPrefs>[1]) => updatePushPrefs(device.data!.row!.id, patch),
    // 先に画面を変えて、だめだったら読み直す
    onMutate: (patch) => { qc.setQueryData<PushDevice>(qk.pushDevice, (d) => (d?.row ? { ...d, row: { ...d.row, ...patch } } : d)) },
    onSuccess: set,
    onError: () => void qc.invalidateQueries({ queryKey: qk.pushDevice }),
  })
  const test = useMutation({ mutationFn: () => sendTestPush(device.data!.endpoint!) })
  return { device, row: device.data?.row ?? null, on: !!device.data?.row, enable, disable, prefs, test }
}
