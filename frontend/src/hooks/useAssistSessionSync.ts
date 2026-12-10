import { useEffect } from 'react'
import { api } from '@/lib/api'
import { useInterviewStore } from '@/stores/configStore'

export async function refreshAssistSessionSnapshot() {
  const snapshot = await api.sessionSnapshot()
  useInterviewStore.getState().setInitData(snapshot)
  return snapshot
}

/** Hidden windows throttle timers. Re-sync when a window becomes visible or focused. */
export function useAssistSessionSync(active = true) {
  useEffect(() => {
    if (!active) return
    let disposed = false
    const sync = () => {
      if (disposed || document.visibilityState === 'hidden') return
      void refreshAssistSessionSnapshot().catch(() => undefined)
    }
    window.addEventListener('focus', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      disposed = true
      window.removeEventListener('focus', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [active])
}
