import { useEffect, useRef } from 'react'
import { useUiPrefsStore } from '@/stores/uiPrefsStore'

export function useOverlayWindowSync(isRecording: boolean, _appMode: string) {
  void _appMode
  const interviewOverlayEnabled = useUiPrefsStore((s) => s.interviewOverlayEnabled)
  const interviewOverlayOpacity = useUiPrefsStore((s) => s.interviewOverlayOpacity)
  const interviewOverlayFontSize = useUiPrefsStore((s) => s.interviewOverlayFontSize)
  const interviewOverlayFontColor = useUiPrefsStore((s) => s.interviewOverlayFontColor)
  const interviewOverlayShowBg = useUiPrefsStore((s) => s.interviewOverlayShowBg)
  const applyInterviewOverlayState = useUiPrefsStore((s) => s.applyInterviewOverlayState)

  const overlaySyncUntilRef = useRef(0)
  const prevEnabledRef = useRef(interviewOverlayEnabled)

  useEffect(() => {
    if (!window.electronAPI?.syncOverlayWindow) return
    overlaySyncUntilRef.current = Date.now() + 500

    const payload: Record<string, unknown> = {
      enabled: interviewOverlayEnabled,
      recording: isRecording,
      opacity: interviewOverlayOpacity,
      fontSize: interviewOverlayFontSize,
      fontColor: interviewOverlayFontColor,
      showBg: interviewOverlayShowBg,
    }

    // enabled OFF → force hide overlay + show main window
    if (prevEnabledRef.current && !interviewOverlayEnabled) {
      payload.visible = false
    }
    prevEnabledRef.current = interviewOverlayEnabled

    window.electronAPI.syncOverlayWindow(payload).catch(() => {})
  }, [
    interviewOverlayEnabled,
    isRecording,
    interviewOverlayOpacity,
    interviewOverlayFontSize,
    interviewOverlayFontColor,
    interviewOverlayShowBg,
  ])

  useEffect(() => {
    return () => {
      const destroyOverlay = window.electronAPI?.destroyOverlay
      if (destroyOverlay) {
        destroyOverlay().catch(() => {})
      }
    }
  }, [])

  useEffect(() => {
    if (!window.electronAPI?.onOverlayState) return
    const removeOverlayListener = window.electronAPI.onOverlayState((payload) => {
      if (Date.now() < overlaySyncUntilRef.current) return
      applyInterviewOverlayState(payload, { persistStyle: true })
    })
    return () => removeOverlayListener?.()
  }, [applyInterviewOverlayState])
}
