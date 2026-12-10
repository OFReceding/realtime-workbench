import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ControlBar from './ControlBar'
import { useInterviewStore } from '@/stores/configStore'
import { useCustomAssistantStore } from '@/stores/customAssistantStore'
import { useUiPrefsStore } from '@/stores/uiPrefsStore'


const apiMock = vi.hoisted(() => ({
  ask: vi.fn(),
  runCustomTask: vi.fn(),
  getDevices: vi.fn(),
  start: vi.fn(),
  sessionSnapshot: vi.fn(),
  clearSessionTranscriptions: vi.fn(),
  workspaceHistoryClearTranscriptions: vi.fn(),
  stop: vi.fn(),
  setAudioCapture: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  clear: vi.fn(),
  cancelAsk: vi.fn(),
  audioOutputTest: vi.fn(),
  audioInputTest: vi.fn(),
  audioInputMonitorStart: vi.fn(),
  audioInputMonitorStatus: vi.fn(),
  audioInputMonitorStop: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
  api: {
    ...apiMock,
  },
  getErrorMessage: (error: unknown, fallback = '操作失败') =>
    error instanceof Error ? error.message : fallback,
}))

vi.mock('@/components/ResumeHistory', () => ({
  ResumeHistoryPopover: () => <div>resume-history</div>,
}))

class MockFileReader {
  result: string | null = 'data:image/png;base64,xxx'
  onload: ((event: { target: { result: string } }) => void) | null = null

  readAsDataURL() {
    this.onload?.({ target: { result: this.result! } })
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

describe('ControlBar', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
    vi.stubGlobal('FileReader', MockFileReader as any)
    ;(window as any).electronAPI = {
      syncOverlayWindow: vi.fn().mockResolvedValue(undefined),
    }
    apiMock.ask.mockResolvedValue({ ok: true })
    apiMock.runCustomTask.mockResolvedValue({ ok: true, job_id: 'job-1' })
    apiMock.getDevices.mockResolvedValue({ devices: [], platform: null })
    apiMock.start.mockResolvedValue({ ok: true })
    apiMock.sessionSnapshot.mockImplementation(async () => ({
      ...useInterviewStore.getState(),
      is_recording: useInterviewStore.getState().isRecording,
      stt_loaded: useInterviewStore.getState().sttLoaded,
    }))
    apiMock.clearSessionTranscriptions.mockResolvedValue({ ok: true })
    apiMock.workspaceHistoryClearTranscriptions.mockResolvedValue({ ok: true })
    apiMock.stop.mockResolvedValue({ ok: true })
    apiMock.setAudioCapture.mockReset()
    apiMock.setAudioCapture.mockResolvedValue({
      ok: true,
      enabled: false,
      device_id: 1,
    })
    apiMock.pause.mockResolvedValue({ ok: true })
    apiMock.resume.mockResolvedValue({ ok: true })
    apiMock.clear.mockResolvedValue({ ok: true })
    apiMock.cancelAsk.mockResolvedValue({ ok: true })
    apiMock.audioOutputTest.mockResolvedValue({ ok: true, elapsed_sec: 1.0 })
    apiMock.audioInputTest.mockResolvedValue({
      ok: true,
      device_id: 11,
      elapsed_sec: 1.2,
      rms: 0.02,
      peak: 0.1,
      has_signal: true,
      detail: '已捕获输入信号',
    })
    apiMock.audioInputMonitorStart.mockResolvedValue({
      running: true,
      device_id: 11,
      rms: 0.02,
      peak: 0.1,
      level_pct: 50,
      has_signal: true,
      error: null,
    })
    apiMock.audioInputMonitorStatus.mockResolvedValue({
      running: true,
      device_id: 11,
      rms: 0.02,
      peak: 0.1,
      level_pct: 50,
      has_signal: true,
      error: null,
    })
    apiMock.audioInputMonitorStop.mockResolvedValue({ running: false })
    useInterviewStore.setState({
      config: {
        models: [{ name: 'TextOnly', supports_think: false, supports_vision: false, enabled: true }],
        active_model: 0,
        model_name: 'TextOnly',
        temperature: 0.5,
        max_tokens: 4096,
        think_mode: false,
        think_effort: 'off',
        stt_provider: 'whisper',
        whisper_model: 'base',
        whisper_language: 'auto',
        doubao_stt_app_id: '',
        doubao_stt_access_token: '',
        doubao_stt_api_key: '',
        doubao_stt_resource_id: '',
        doubao_stt_boosting_table_id: '',
        generic_stt_api_base_url: '',
        generic_stt_api_key: '',
        generic_stt_model: '',
        position: '后端开发',
        language: 'Python',
        auto_detect: true,
        silence_threshold: 0.01,
        silence_duration: 1.2,
        api_key_set: true,
        has_resume: false,
      },
      devices: [{ id: 1, name: 'loopback', channels: 2, is_loopback: true, host_api: 'Core Audio' }],
      platformInfo: null,
      streamingIds: [],
      qaPairs: [],
      transcriptions: [],
      wsConnected: true,
      modelHealth: { 0: 'ok' },
      modelHealthDetail: {},
      modelHealthLatency: {},
      sttLoaded: true,
      sttLoading: false,
      sttActiveProvider: '',
      sttFallbackLoaded: false,
      isRecording: false,
      isPaused: false,
      lastWSError: null,
      toastMessage: null,
    } as any)
    useUiPrefsStore.setState({
      interviewOverlayEnabled: false,
      interviewOverlayMode: 'glass',
      interviewOverlayShowBg: true,
      interviewOverlayOpacity: 0.88,
      interviewOverlayFontSize: 14,
      interviewOverlayFontColor: '#e2e8f0',
      interviewOverlayFocusWidthPct: 96,
      interviewOverlayFocusHeightPct: 90,
      interviewOverlayMaxLines: 0,
    })
    useCustomAssistantStore.setState({
      answerProfile: 'meeting',
      voiceEnabledByProfile: {
        interview: true,
        meeting: true,
        custom: true,
        exam: false,
      },
    })
  })

  it('blocks pasted screenshots when no enabled model supports vision', async () => {
    render(<ControlBar />)

    const input = screen.getByPlaceholderText('输入问题，Enter 发送…')
    const file = new File(['fake'], 'shot.png', { type: 'image/png' })
    fireEvent.paste(input, {
      clipboardData: {
        items: [
          {
            type: 'image/png',
            getAsFile: () => file,
          },
        ],
      },
    })

    fireEvent.click(screen.getByRole('button', { name: '发送问题' }))

    expect(apiMock.ask).not.toHaveBeenCalled()
    expect(screen.getByText('请先在设置中启用至少一个带 👁 的识图模型，再粘贴截图')).toBeInTheDocument()
  })

  it('submits a one-off custom task from the bottom input', async () => {
    const state = useInterviewStore.getState()
    useInterviewStore.setState({
      config: { ...state.config!, assistant_mode: 'custom' },
      transcriptions: ['The release is scheduled for Friday.'],
      interviewerPartial: '',
      candidateTranscriptions: [],
    })
    render(<ControlBar />)

    const input = screen.getByPlaceholderText('输入题干或指令，可附带截图，Enter 按当前策略回答…')
    fireEvent.change(input, { target: { value: '翻译并总结行动项' } })
    fireEvent.click(screen.getByRole('button', { name: '发送问题' }))

    await waitFor(() => expect(apiMock.runCustomTask).toHaveBeenCalledWith(
      '翻译并总结行动项',
      expect.stringContaining('The release is scheduled for Friday.'),
      'manual',
      null,
      'chat',
      'auto',
      null,
      '翻译并总结行动项',
      'meeting',
      {
        resume: false,
        jobDescription: false,
        knowledgeBase: true,
        previousAnswers: false,
        candidateAnswers: true,
      },
      undefined,
      '',
    ))
    expect(apiMock.ask).not.toHaveBeenCalled()
  })

  it('allows pasted screenshots to fall back to an enabled vision model', async () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        models: [
          { name: 'TextOnly', supports_think: false, supports_vision: false, enabled: true },
          { name: 'VisionBackup', supports_think: false, supports_vision: true, enabled: true },
        ],
      },
      modelHealth: { 0: 'ok', 1: 'ok' },
    } as any)

    render(<ControlBar />)

    const input = screen.getByPlaceholderText('输入问题，Enter 发送…')
    const file = new File(['fake'], 'shot.png', { type: 'image/png' })
    fireEvent.paste(input, {
      clipboardData: {
        items: [
          {
            type: 'image/png',
            getAsFile: () => file,
          },
        ],
      },
    })

    expect(screen.getByText(/自动使用「VisionBackup」/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '发送问题' }))

    await waitFor(() => {
      expect(apiMock.ask).toHaveBeenCalledWith('', 'data:image/png;base64,xxx')
    })
  })

  it('opens the unified workspace when starting written exam mode', async () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        written_exam_mode: true,
      },
    } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '开始任务' }))

    await waitFor(() => expect(apiMock.start).toHaveBeenCalledWith(1, null, false, null))
    expect(window.electronAPI?.syncOverlayWindow).toHaveBeenCalledWith(expect.objectContaining({
      enabled: true,
      visible: true,
    }))
    expect(useUiPrefsStore.getState().interviewOverlayEnabled).toBe(true)
  })

  it('resumes written exam mode without passing selected audio devices', async () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        written_exam_mode: true,
      },
      isRecording: true,
      isPaused: true,
    } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '继续' }))

    await waitFor(() => expect(apiMock.resume).toHaveBeenCalledWith())
  })

  it('blocks interview resume when no audio device is selected', async () => {
    useInterviewStore.setState({
      devices: [],
      isRecording: true,
      isPaused: true,
    } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '继续' }))

    expect(apiMock.resume).not.toHaveBeenCalled()
    expect(screen.getByText('请先选择音频设备')).toBeInTheDocument()
  })

  it('hides the resume mount in written exam mode', () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        written_exam_mode: true,
      },
    } as any)

    render(<ControlBar />)

    expect(screen.queryByTestId('resume-mount-inline')).not.toBeInTheDocument()
  })

  it('keeps the resume mount available in interview mode', () => {
    render(<ControlBar />)

    expect(screen.getByTestId('resume-mount-inline')).toBeInTheDocument()
  })

  it('hides noisy software audio devices by default with a show all escape hatch', () => {
    useInterviewStore.setState({
      devices: [
        { id: 1, name: 'BlackHole 2ch', channels: 2, is_loopback: true, host_api: 'Core Audio' },
        { id: 2, name: 'ZoomAudioDevice', channels: 2, is_loopback: false, host_api: 'Core Audio' },
        { id: 3, name: 'Microsoft Teams Audio', channels: 2, is_loopback: false, host_api: 'Core Audio' },
        { id: 4, name: 'MacBook Pro Microphone', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '选择会议音频设备' }))

    expect(screen.getAllByText(/BlackHole 2ch/).length).toBeGreaterThan(0)
    expect(screen.getByText('MacBook Pro Microphone')).toBeInTheDocument()
    expect(screen.queryByText('ZoomAudioDevice')).not.toBeInTheDocument()
    expect(screen.queryByText('Microsoft Teams Audio')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /显示全部设备/ }))

    expect(screen.getByText('ZoomAudioDevice')).toBeInTheDocument()
    expect(screen.getByText('Microsoft Teams Audio')).toBeInTheDocument()
  })

  it('allows selecting a hidden audio device after showing all devices', () => {
    useInterviewStore.setState({
      devices: [
        { id: 1, name: 'MacBook Pro Microphone', channels: 1, is_loopback: false, host_api: 'Core Audio' },
        { id: 2, name: 'ZoomAudioDevice', channels: 2, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '选择会议音频设备' }))
    fireEvent.click(screen.getByRole('button', { name: /显示全部设备/ }))
    fireEvent.click(screen.getByText('ZoomAudioDevice'))

    expect(screen.getByRole('button', { name: '选择会议音频设备' })).toHaveTextContent('当前：ZoomAudioDevice')
  })

  it('refreshes audio devices from the picker', async () => {
    apiMock.getDevices.mockResolvedValue({
      devices: [
        { id: 9, name: 'USB Headset Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
      platform: { platform: 'Darwin', needs_virtual_device: false, instructions: '' },
    })

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '选择会议音频设备' }))
    fireEvent.click(screen.getByRole('button', { name: '刷新设备列表' }))

    expect(apiMock.getDevices).toHaveBeenCalledTimes(1)
    expect(await screen.findByText('USB Headset Mic')).toBeInTheDocument()
  })

  it('uses fresh interview copy when refreshing devices after mode changes', async () => {
    apiMock.getDevices.mockResolvedValue({
      devices: [
        { id: 9, name: 'USB Headset Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
      platform: { platform: 'Darwin', needs_virtual_device: false, instructions: '' },
    })
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        written_exam_mode: true,
      },
    } as any)

    render(<ControlBar />)

    act(() => {
      useInterviewStore.setState({
        config: {
          ...(useInterviewStore.getState().config as object),
          written_exam_mode: false,
        },
      } as any)
    })

    fireEvent.click(screen.getByRole('button', { name: '选择会议音频设备' }))
    fireEvent.click(screen.getByRole('button', { name: '刷新设备列表' }))

    await waitFor(() => {
      expect(useInterviewStore.getState().toastMessage).toBe('音频设备已刷新')
    })
  })

  it('ignores rapid duplicate audio device refreshes while refresh is pending', async () => {
    const refresh = deferred<{ devices: any[]; platform: null }>()
    apiMock.getDevices.mockReturnValueOnce(refresh.promise)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '选择会议音频设备' }))
    const refreshButton = screen.getByRole('button', { name: '刷新设备列表' })
    act(() => {
      refreshButton.click()
      refreshButton.click()
    })

    expect(apiMock.getDevices).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: '刷新设备列表' })).toBeDisabled()

    await act(async () => {
      refresh.resolve({
        devices: [{ id: 9, name: 'USB Headset Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' }],
        platform: null,
      })
      await refresh.promise
    })

    expect(await screen.findByText('USB Headset Mic')).toBeInTheDocument()
  })

  it('warns when no model is enabled', () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        models: [
          { name: 'Disabled A', supports_think: false, supports_vision: false, enabled: false },
          { name: 'Disabled B', supports_think: false, supports_vision: false, enabled: false },
        ],
      },
      modelHealth: { 0: 'error', 1: 'error' },
    } as any)

    render(<ControlBar />)

    expect(screen.getByText('未启用任何模型，请在设置中开启至少一个模型。')).toBeInTheDocument()
  })

  it('blocks manual questions when no answer model is enabled', () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        models: [
          { name: 'Disabled A', supports_think: false, supports_vision: false, enabled: false },
        ],
      },
      modelHealth: { 0: 'error' },
    } as any)

    render(<ControlBar />)

    fireEvent.change(screen.getByPlaceholderText('输入问题，Enter 发送…'), {
      target: { value: '解释一下 B 树和 B+ 树' },
    })

    const send = screen.getByRole('button', { name: '发送问题' })
    expect(send).toBeDisabled()
    expect(send).toHaveAttribute('title', '请先在设置中启用至少一个模型')
    fireEvent.click(send)
    expect(apiMock.ask).not.toHaveBeenCalled()
  })

  it('prevents duplicate manual submissions while a question is in flight', async () => {
    let resolveAsk: ((value: unknown) => void) | null = null
    const pendingAsk = new Promise((resolve) => {
      resolveAsk = resolve
    })
    apiMock.ask.mockReturnValueOnce(pendingAsk)

    render(<ControlBar />)

    const input = screen.getByPlaceholderText('输入问题，Enter 发送…')
    fireEvent.change(input, {
      target: { value: '解释一下 Redis 持久化' },
    })

    const send = screen.getByRole('button', { name: '发送问题' })
    fireEvent.click(send)

    await waitFor(() => {
      expect(apiMock.ask).toHaveBeenCalledWith('解释一下 Redis 持久化', undefined)
    })
    await waitFor(() => {
      expect(send).toBeDisabled()
    })
    expect(send).toHaveAttribute('title', '正在提交问题')

    fireEvent.click(send)
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })

    expect(apiMock.ask).toHaveBeenCalledTimes(1)

    await act(async () => {
      if (!resolveAsk) throw new Error('ask resolver was not captured')
      resolveAsk({ ok: true })
      await pendingAsk
    })

    await waitFor(() => {
      expect(input).toHaveValue('')
    })
  })

  it('surfaces stop failures instead of swallowing them', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    apiMock.stop.mockRejectedValue(new Error('stop down'))
    useInterviewStore.setState({ isRecording: true, isPaused: false } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: /结束会话/ }))

    expect(await screen.findByText('结束会话失败：stop down')).toBeInTheDocument()
  })

  it('clears speech for the active task while preserving answers and task results', async () => {
    vi.stubGlobal('confirm', vi.fn(() => true))
    localStorage.setItem('ia_workspace_active_conversation_id', 'history-clear')
    const existingQa = [{
      id: 'qa-1',
      question: 'Q',
      answer: 'A',
      thinkContent: '',
      isThinking: false,
      timestamp: 1,
      status: 'done' as const,
    }]
    useInterviewStore.setState({
      transcriptions: ['spoken'],
      interviewerPartial: 'partial',
      candidateTranscriptions: ['my voice'],
      qaPairs: existingQa,
    })
    useCustomAssistantStore.setState({
      tasks: [{
        id: 'base-old',
        instruction: '翻译',
        lane: 'base',
        output: '旧译文',
        think: '',
        status: 'done',
        contextPreview: 'spoken',
        anchorIndex: 0,
        sourceText: 'spoken',
        createdAt: 1,
      }],
    })
    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '清空当前任务语音转写' }))

    await waitFor(() => expect(apiMock.clearSessionTranscriptions).toHaveBeenCalledTimes(1))
    expect(apiMock.workspaceHistoryClearTranscriptions).toHaveBeenCalledWith('history-clear')
    expect(useInterviewStore.getState().transcriptions).toEqual([])
    expect(useInterviewStore.getState().candidateTranscriptions).toEqual([])
    expect(useInterviewStore.getState().qaPairs).toEqual(existingQa)
    expect(useCustomAssistantStore.getState().tasks[0].output).toBe('旧译文')
    expect(useCustomAssistantStore.getState().tasks[0].anchorIndex).toBeNull()
  })

  it('uses fresh written-exam stop copy after mode changes while recording', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    apiMock.stop.mockRejectedValue(new Error('stop down'))
    useInterviewStore.setState({ isRecording: true, isPaused: false } as any)

    render(<ControlBar />)

    act(() => {
      useInterviewStore.setState({
        config: {
          ...(useInterviewStore.getState().config as object),
          written_exam_mode: true,
        },
      } as any)
    })
    fireEvent.click(screen.getByRole('button', { name: /^结束答题$/ }))

    expect(confirmSpy).toHaveBeenCalledWith('结束本次笔试？当前答案会保留在页面上。')
    expect(await screen.findByText('结束答题失败：stop down')).toBeInTheDocument()
  })

  it('surfaces cancel-generation failures instead of swallowing them', async () => {
    apiMock.cancelAsk.mockRejectedValue(new Error('cancel down'))
    useInterviewStore.setState({ streamingIds: ['qa-1'] } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '取消正在生成的回答' }))

    expect(await screen.findByText('取消生成失败：cancel down')).toBeInTheDocument()
  })

  it('cleans up the cancel-generation reset timer on unmount', async () => {
    vi.useFakeTimers()
    const clearTimeoutSpy = vi.spyOn(window, 'clearTimeout')
    try {
      useInterviewStore.setState({ streamingIds: ['qa-1'] } as any)
      const { unmount } = render(<ControlBar />)

      fireEvent.click(screen.getByRole('button', { name: '取消正在生成的回答' }))
      await act(async () => {})

      unmount()

      expect(clearTimeoutSpy).toHaveBeenCalled()
    } finally {
      clearTimeoutSpy.mockRestore()
      vi.useRealTimers()
    }
  })

  it('starts assist mode with meeting audio and candidate microphone devices', async () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: true,
      },
      devices: [
        { id: 10, name: 'System Loopback', channels: 2, is_loopback: true, host_api: 'Core Audio' },
        { id: 11, name: 'USB Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '开始任务' }))

    await waitFor(() => {
      expect(apiMock.start).toHaveBeenCalledWith(10, 11, true, null)
    })
  })

  it('starts a no-audio session when voice capture is disabled for the current strategy', async () => {
    useCustomAssistantStore.setState({
      answerProfile: 'meeting',
      voiceEnabledByProfile: {
        interview: true,
        meeting: false,
        custom: true,
        exam: false,
      },
    })
    useInterviewStore.setState({
      devices: [],
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: false,
      },
    } as any)

    render(<ControlBar />)
    fireEvent.click(screen.getByRole('button', { name: '开始任务' }))

    await waitFor(() => expect(apiMock.start).toHaveBeenCalledWith(null, null, false, null))
  })

  it('passes an existing history id only when continuing that exact task', async () => {
    localStorage.setItem('ia_workspace_active_conversation_id', 'history-42')
    localStorage.setItem('ia_workspace_active_conversation_started_at', '100')
    localStorage.setItem('ia_workspace_continuation_pending', '1')
    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '开始任务' }))

    await waitFor(() => {
      expect(apiMock.start).toHaveBeenCalledWith(1, null, true, 'history-42')
    })
  })

  it('toggles voice capture during an active session without restarting it', async () => {
    useInterviewStore.setState({ isRecording: true, isPaused: false })
    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '语音开' }))
    await waitFor(() => expect(apiMock.setAudioCapture).toHaveBeenCalledWith(
      false,
      null,
      null,
    ))
    expect(useCustomAssistantStore.getState().voiceEnabledByProfile.meeting).toBe(false)
  })

  it('updates the saved voice choice without calling audio capture after another window ended the session', async () => {
    useInterviewStore.setState({ isRecording: true, isPaused: false })
    apiMock.sessionSnapshot.mockResolvedValueOnce({
      ...useInterviewStore.getState(),
      is_recording: false,
    })
    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '语音开' }))

    await waitFor(() => {
      expect(useCustomAssistantStore.getState().voiceEnabledByProfile.meeting).toBe(false)
    })
    expect(apiMock.setAudioCapture).not.toHaveBeenCalled()
  })

  it('uses the selected meeting device when enabling voice in a session that started without it', async () => {
    useInterviewStore.setState({
      isRecording: true,
      isPaused: false,
      devices: [{ id: 20001, name: 'System audio', channels: 2, is_loopback: true, host_api: 'WASAPI' }],
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: false,
      },
    } as any)
    useCustomAssistantStore.setState({
      answerProfile: 'meeting',
      voiceEnabledByProfile: {
        interview: true,
        meeting: false,
        custom: true,
        exam: false,
      },
    })

    render(<ControlBar />)
    fireEvent.click(screen.getByRole('button', { name: '语音关' }))

    await waitFor(() => expect(apiMock.setAudioCapture).toHaveBeenCalledWith(
      true,
      20001,
      null,
    ))
    expect(useCustomAssistantStore.getState().voiceEnabledByProfile.meeting).toBe(true)
  })

  it('prevents duplicate start requests while the interview is starting', async () => {
    let resolveStart: ((value: unknown) => void) | null = null
    const pendingStart = new Promise((resolve) => {
      resolveStart = resolve
    })
    apiMock.start.mockReturnValueOnce(pendingStart)

    render(<ControlBar />)

    const start = screen.getByRole('button', { name: '开始任务' })
    fireEvent.click(start)
    fireEvent.click(start)

    await waitFor(() => {
      expect(apiMock.start).toHaveBeenCalledWith(1, null, true, null)
    })
    expect(apiMock.start).toHaveBeenCalledTimes(1)
    expect(start).toBeDisabled()

    await act(async () => {
      if (!resolveStart) throw new Error('start resolver was not captured')
      resolveStart({ ok: true })
      await pendingStart
    })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '开始任务' })).not.toBeDisabled()
    })
  })

  it('prefers a candidate microphone different from the meeting audio device', async () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: true,
      },
      devices: [
        { id: 11, name: 'Built-in Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
        { id: 12, name: 'USB Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '选择我的麦克风' })).toHaveTextContent('当前：USB Mic')
    })

    fireEvent.click(screen.getByRole('button', { name: '开始任务' }))

    await waitFor(() => {
      expect(apiMock.start).toHaveBeenCalledWith(11, 12, true, null)
    })
  })

  it('warns and skips candidate ASR when candidate microphone matches meeting audio', async () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: true,
      },
      devices: [
        { id: 11, name: 'USB Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    expect(await screen.findByText(/本次不会单独记录你的回答/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '开始任务' }))

    await waitFor(() => {
      expect(apiMock.start).toHaveBeenCalledWith(11, null, true, null)
    })
  })

  it('does not pass candidate microphone when candidate ASR is disabled', async () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: false,
      },
      devices: [
        { id: 10, name: 'System Loopback', channels: 2, is_loopback: true, host_api: 'Core Audio' },
        { id: 11, name: 'USB Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    expect(screen.getByRole('status', { name: '我的回答记录状态' })).toHaveTextContent('我的回答记录已关闭')
    fireEvent.click(screen.getByRole('button', { name: '开始任务' }))

    await waitFor(() => {
      expect(apiMock.start).toHaveBeenCalledWith(10, null, true, null)
    })
  })

  it('labels the candidate microphone as answer recording when candidate ASR is enabled', () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: true,
      },
      devices: [
        { id: 10, name: 'System Loopback', channels: 2, is_loopback: true, host_api: 'Core Audio' },
        { id: 11, name: 'USB Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    expect(screen.getByText('我的麦克风 · 记录本人发言')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '选择我的麦克风' })).toBeInTheDocument()
  })

  it('plays a speaker test sound from the meeting audio picker', async () => {
    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '测试音频输出' }))

    await waitFor(() => {
      expect(apiMock.audioOutputTest).toHaveBeenCalledTimes(1)
    })
  })

  it('ignores rapid duplicate speaker tests while playback test is pending', async () => {
    const output = deferred<{ ok: boolean; elapsed_sec: number }>()
    apiMock.audioOutputTest.mockReturnValueOnce(output.promise)

    render(<ControlBar />)

    const outputButton = screen.getByRole('button', { name: '测试音频输出' })
    act(() => {
      outputButton.click()
      outputButton.click()
    })

    expect(apiMock.audioOutputTest).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: '测试音频输出' })).toBeDisabled()

    await act(async () => {
      output.resolve({ ok: true, elapsed_sec: 1 })
      await output.promise
    })
  })

  it('opens a live candidate microphone meter and renders the input level', async () => {
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: true,
      },
      devices: [
        { id: 10, name: 'System Loopback', channels: 2, is_loopback: true, host_api: 'Core Audio' },
        { id: 11, name: 'USB Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    fireEvent.click(screen.getByRole('button', { name: '测试麦克风输入' }))

    await waitFor(() => {
      expect(apiMock.audioInputMonitorStart).toHaveBeenCalledWith(11)
    })
    expect(await screen.findByText('50%')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: '麦克风输入测试' })).toBeInTheDocument()
  })

  it('ignores rapid duplicate microphone meter starts while input test is pending', async () => {
    const input = deferred<{
      running: boolean
      device_id: number
      rms: number
      peak: number
      level_pct: number
      has_signal: boolean
      error: null
    }>()
    apiMock.audioInputMonitorStart.mockReturnValueOnce(input.promise)
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: true,
      },
      devices: [
        { id: 10, name: 'System Loopback', channels: 2, is_loopback: true, host_api: 'Core Audio' },
        { id: 11, name: 'USB Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    const inputButton = screen.getByRole('button', { name: '测试麦克风输入' })
    act(() => {
      inputButton.click()
      inputButton.click()
    })

    expect(apiMock.audioInputMonitorStart).toHaveBeenCalledTimes(1)
    expect(apiMock.audioInputMonitorStart).toHaveBeenCalledWith(11)
    expect(screen.getByRole('button', { name: '测试麦克风输入' })).toBeDisabled()

    await act(async () => {
      input.resolve({
        running: true,
        device_id: 11,
        rms: 0.02,
        peak: 0.1,
        level_pct: 50,
        has_signal: true,
        error: null,
      })
      await input.promise
    })

    expect(await screen.findByText('50%')).toBeInTheDocument()
  })

  it('ignores stale microphone meter starts after switching candidate microphones', async () => {
    const input = deferred<{
      running: boolean
      device_id: number
      rms: number
      peak: number
      level_pct: number
      has_signal: boolean
      error: null
    }>()
    apiMock.audioInputMonitorStart.mockReturnValueOnce(input.promise)
    useInterviewStore.setState({
      config: {
        ...(useInterviewStore.getState().config as object),
        candidate_asr_enabled: true,
      },
      devices: [
        { id: 10, name: 'System Loopback', channels: 2, is_loopback: true, host_api: 'Core Audio' },
        { id: 11, name: 'USB Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
        { id: 12, name: 'Desk Mic', channels: 1, is_loopback: false, host_api: 'Core Audio' },
      ],
    } as any)

    render(<ControlBar />)

    await waitFor(() => {
      expect(screen.getByRole('button', { name: '选择我的麦克风' })).toHaveTextContent('当前：USB Mic')
    })
    fireEvent.click(screen.getByRole('button', { name: '测试麦克风输入' }))
    expect(apiMock.audioInputMonitorStart).toHaveBeenCalledWith(11)

    fireEvent.click(screen.getByRole('button', { name: '选择我的麦克风' }))
    fireEvent.click(screen.getByText('Desk Mic'))
    expect(screen.getByRole('button', { name: '选择我的麦克风' })).toHaveTextContent('当前：Desk Mic')

    await act(async () => {
      input.resolve({
        running: true,
        device_id: 11,
        rms: 0.04,
        peak: 0.2,
        level_pct: 80,
        has_signal: true,
        error: null,
      })
      await input.promise
    })

    expect(apiMock.audioInputMonitorStop).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: '麦克风输入测试' })).not.toBeInTheDocument()
    expect(screen.queryByText('80%')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '测试麦克风输入' })).not.toBeDisabled()
  })
})
