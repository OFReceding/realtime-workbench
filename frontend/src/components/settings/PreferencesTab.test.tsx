import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import PreferencesTab from './PreferencesTab'
import { updateConfigAndRefresh } from '@/lib/configSync'
import { useInterviewStore } from '@/stores/configStore'
import { useUiPrefsStore } from '@/stores/uiPrefsStore'

vi.mock('@/lib/configSync', () => ({
  updateConfigAndRefresh: vi.fn().mockResolvedValue({ ok: true }),
}))

describe('PreferencesTab', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(() => {
    localStorage.clear()
    vi.mocked(updateConfigAndRefresh).mockReset()
    vi.mocked(updateConfigAndRefresh).mockResolvedValue({ ok: true } as never)
    useInterviewStore.setState({
      config: {
        kb_enabled: true,
        kb_top_k: 4,
        kb_deadline_ms: 150,
        kb_asr_deadline_ms: 80,
      },
      platformInfo: null,
    } as never)
    useUiPrefsStore.setState({
      answerPanelLayout: 'cards',
      interviewOverlayEnabled: false,
      interviewOverlayOpacity: 0.88,
      interviewOverlayFontSize: 14,
      interviewOverlayFontColor: '#e6c88a',
      interviewOverlayShowBg: false,
    })
  })

  it('auto-saves knowledge retrieval limits', async () => {
    vi.useFakeTimers()
    render(<PreferencesTab variant="kb" />)

    fireEvent.change(screen.getByDisplayValue('4'), { target: { value: '6' } })
    fireEvent.click(screen.getByText('检索超时'))
    fireEvent.change(screen.getByDisplayValue('150'), { target: { value: '220' } })
    fireEvent.change(screen.getByDisplayValue('80'), { target: { value: '60' } })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600)
    })

    expect(updateConfigAndRefresh).toHaveBeenCalledWith({
      kb_top_k: 6,
      kb_deadline_ms: 220,
      kb_asr_deadline_ms: 60,
    })
    expect(updateConfigAndRefresh).toHaveBeenCalledTimes(1)
  })

  it('toggles the knowledge base and saves immediately', async () => {
    render(<PreferencesTab variant="kb" />)

    fireEvent.click(screen.getByRole('checkbox'))

    await waitFor(() => {
      expect(updateConfigAndRefresh).toHaveBeenCalledWith({ kb_enabled: false })
    })
  })

  it('provides all shared overlay controls from appearance settings', () => {
    render(<PreferencesTab variant="appearance" />)

    fireEvent.click(screen.getByRole('button', { name: /双栏实时悬浮窗/ }))
    expect(useUiPrefsStore.getState().interviewOverlayEnabled).toBe(true)
    expect(localStorage.getItem('ia_overlay_enabled')).toBe('1')

    fireEvent.click(screen.getByRole('button', { name: '柔和深色' }))
    expect(useUiPrefsStore.getState().interviewOverlayShowBg).toBe(true)

    fireEvent.change(screen.getByDisplayValue('88'), { target: { value: '72' } })
    expect(useUiPrefsStore.getState().interviewOverlayOpacity).toBe(0.72)
  })

  it('switches the answer display without backend writes', () => {
    render(<PreferencesTab variant="appearance" />)

    fireEvent.click(screen.getByRole('button', { name: /连续/ }))

    expect(useUiPrefsStore.getState().answerPanelLayout).toBe('stream')
    expect(updateConfigAndRefresh).not.toHaveBeenCalled()
  })

  it('does not expose legacy mode and exam switches', () => {
    render(<PreferencesTab variant="appearance" />)

    expect(screen.queryByText('题目解答模式')).not.toBeInTheDocument()
    expect(screen.queryByText('笔试深度思考')).not.toBeInTheDocument()
    expect(screen.queryByText('反截图检测说明')).not.toBeInTheDocument()
    expect(screen.queryByText('连接手机')).not.toBeInTheDocument()
  })
})
