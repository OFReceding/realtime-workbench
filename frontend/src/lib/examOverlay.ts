import { useUiPrefsStore } from '@/stores/uiPrefsStore'

export function prepareExamOverlayPrompt() {
  const prefs = useUiPrefsStore.getState()
  prefs.setInterviewOverlayEnabled(true)
}

export function showExamOverlayPrompt() {
  prepareExamOverlayPrompt()
  const next = useUiPrefsStore.getState()
  window.electronAPI?.syncOverlayWindow?.({
    enabled: true,
    visible: true,
    opacity: next.interviewOverlayOpacity,
    fontSize: next.interviewOverlayFontSize,
    fontColor: next.interviewOverlayFontColor,
    showBg: next.interviewOverlayShowBg,
  }).catch(() => {})
}
