import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import InterviewOverlay from './InterviewOverlay'
import { useInterviewStore } from '@/stores/configStore'
import { useCustomAssistantStore } from '@/stores/customAssistantStore'
import { useUiPrefsStore } from '@/stores/uiPrefsStore'

const apiMock = vi.hoisted(() => ({
  getConfig: vi.fn(),
  getDevices: vi.fn(),
  sessionSnapshot: vi.fn(),
  runCustomTask: vi.fn(),
  ask: vi.fn(),
  askFromServerScreen: vi.fn(),
  captureServerScreen: vi.fn(),
  captureFullScreen: vi.fn(),
  start: vi.fn(),
  pause: vi.fn(),
  resume: vi.fn(),
  stop: vi.fn(),
  setAudioCapture: vi.fn(),
  clear: vi.fn(),
}))

vi.mock('@/hooks/useInterviewWS', () => ({
  useInterviewWS: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
  api: apiMock,
  getErrorMessage: (error: unknown, fallback: string) => (
    error instanceof Error ? error.message : fallback
  ),
}))

vi.mock('@/components/ScreenshotRegionPicker', () => ({
  default: ({ onSelect }: { onSelect: (image: string) => void }) => (
    <button type="button" onClick={() => onSelect('data:image/png;base64,CROPPED')}>
      选择测试区域
    </button>
  ),
}))

beforeEach(() => {
  localStorage.clear()
  apiMock.getConfig.mockReset()
  apiMock.getConfig.mockResolvedValue({
    written_exam_mode: false,
    assistant_mode: 'interview',
  })
  apiMock.getDevices.mockReset()
  apiMock.getDevices.mockResolvedValue({
    devices: [{
      id: 7,
      name: 'System audio',
      channels: 2,
      is_loopback: true,
      is_default_output: true,
      host_api: 'WASAPI',
    }],
    platform: null,
  })
  apiMock.sessionSnapshot.mockReset()
  apiMock.sessionSnapshot.mockImplementation(async () => ({
    ...useInterviewStore.getState(),
    is_recording: useInterviewStore.getState().isRecording,
    transcriptions: useInterviewStore.getState().transcriptions,
    candidate_transcriptions: useInterviewStore.getState().candidateTranscriptions,
    qa_pairs: useInterviewStore.getState().qaPairs,
    job_description: useInterviewStore.getState().jobDescription,
  }))
  apiMock.runCustomTask.mockReset()
  apiMock.runCustomTask.mockResolvedValue({ ok: true, job_id: 'job-1' })
  apiMock.ask.mockReset()
  apiMock.ask.mockResolvedValue({ ok: true })
  apiMock.askFromServerScreen.mockReset()
  apiMock.askFromServerScreen.mockResolvedValue({ ok: true })
  apiMock.captureServerScreen.mockReset()
  apiMock.captureServerScreen.mockResolvedValue({
    ok: true,
    image: 'data:image/png;base64,AAAA',
  })
  apiMock.captureFullScreen.mockReset()
  apiMock.captureFullScreen.mockResolvedValue({
    ok: true,
    image: 'data:image/png;base64,FULL',
  })
  apiMock.start.mockReset()
  apiMock.start.mockResolvedValue({ ok: true })
  apiMock.pause.mockReset()
  apiMock.pause.mockResolvedValue({ ok: true })
  apiMock.resume.mockReset()
  apiMock.resume.mockResolvedValue({ ok: true })
  apiMock.stop.mockReset()
  apiMock.stop.mockResolvedValue({ ok: true })
  apiMock.setAudioCapture.mockReset()
  apiMock.setAudioCapture.mockResolvedValue({
    ok: true,
    enabled: false,
    device_id: 7,
  })
  apiMock.clear.mockReset()
  apiMock.clear.mockResolvedValue({ ok: true })

  useInterviewStore.setState({
    config: { written_exam_mode: false, assistant_mode: 'interview' } as never,
    devices: [{
      id: 7,
      name: 'System audio',
      channels: 2,
      is_loopback: true,
      is_default_output: true,
      host_api: 'WASAPI',
    }],
    transcriptions: ['We need to reduce translation latency.'],
    interviewerPartial: 'The next release should stay stable',
    candidateTranscriptions: ['We can release the core flow first.'],
    qaPairs: [{
      id: 'qa-1',
      question: 'How should we reduce the remaining delivery risk?',
      answer: 'Release the stable core first and keep the remaining models behind a flag.',
      thinkContent: '',
      isThinking: false,
      timestamp: 1,
      status: 'done',
    }],
    streamingIds: [],
    isRecording: true,
  })
  useCustomAssistantStore.setState({
    tasks: [{
      id: 'base-1',
      instruction: '翻译成中文',
      lane: 'base',
      output: '我们需要降低翻译延迟。',
      think: '',
      status: 'done',
      contextPreview: 'We need to reduce translation latency.',
      anchorIndex: 0,
      sourceText: 'We need to reduce translation latency.',
      createdAt: 1,
    }],
    answerProfile: 'meeting',
    contextOptions: {
      resume: false,
      jobDescription: false,
      knowledgeBase: true,
      previousAnswers: false,
      candidateAnswers: true,
    },
    interviewPromptOverride: '',
    examPromptOverride: '',
    voiceEnabledByProfile: {
      interview: true,
      meeting: true,
      custom: true,
      exam: false,
    },
  })
  useUiPrefsStore.setState({
    interviewOverlayEnabled: true,
    interviewOverlayVisible: true,
    interviewOverlayOpacity: 0.88,
    interviewOverlayFontSize: 14,
    interviewOverlayFontColor: '#e6c88a',
    interviewOverlayShowBg: false,
  })

  ;(window as unknown as { electronAPI: unknown }).electronAPI = {
    setOverlayWorkspaceMode: vi.fn().mockResolvedValue({ ok: true, active: true }),
    syncOverlayWindow: vi.fn().mockResolvedValue({ ok: true, visible: true }),
    onOverlayState: vi.fn(() => () => {}),
  }
})

describe('InterviewOverlay', () => {
  it('uses the same two-column workspace in interview mode', async () => {
    render(<InterviewOverlay />)

    expect(screen.getByText('实时转写')).toBeInTheDocument()
    expect(screen.getByText('智能回答')).toBeInTheDocument()
    expect(screen.getByText('我们需要降低翻译延迟。')).toBeInTheDocument()
    expect(screen.getByText('How should we reduce the remaining delivery risk?')).toBeInTheDocument()
    expect(screen.getByText('We can release the core flow first.')).toBeInTheDocument()
    expect(document.querySelectorAll('.cfo-pane')).toHaveLength(2)
    expect(document.querySelector('.ov-shell--bg')).not.toBeInTheDocument()
    expect(document.querySelector('.cfo-shell--plain')).toBeInTheDocument()
    await waitFor(() => expect(apiMock.getConfig).toHaveBeenCalled())
  })

  it('keeps transcript and answer scrolling independent', () => {
    render(<InterviewOverlay />)
    const panes = Array.from(document.querySelectorAll<HTMLDivElement>('.cfo-pane-scroll'))
    expect(panes).toHaveLength(2)

    Object.defineProperty(panes[0], 'scrollHeight', { configurable: true, value: 1000 })
    Object.defineProperty(panes[0], 'clientHeight', { configurable: true, value: 300 })
    Object.defineProperty(panes[0], 'scrollTop', { configurable: true, value: 100, writable: true })
    fireEvent.scroll(panes[0])

    expect(screen.getByText('转写回到最新')).toBeInTheDocument()
    expect(screen.queryByText('回答回到最新')).not.toBeInTheDocument()
  })

  it('submits the bottom command as a manual task', async () => {
    render(<InterviewOverlay />)
    fireEvent.click(screen.getByRole('button', { name: '临时命令' }))
    fireEvent.change(screen.getByLabelText('统一提问输入'), {
      target: { value: '总结当前待办' },
    })
    const sendButton = screen.getByRole('button', { name: '发送统一提问' })
    await act(async () => {
      fireEvent.click(sendButton)
    })

    await waitFor(() => expect(apiMock.runCustomTask).toHaveBeenCalledWith(
      '总结当前待办',
      expect.stringContaining('We need to reduce translation latency.'),
      'manual',
      null,
      'chat',
      'auto',
      null,
      '总结当前待办',
      'custom',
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
  })

  it('separates written-exam intake from the pure temporary command', async () => {
    useInterviewStore.setState({
      config: { written_exam_mode: true, assistant_mode: 'interview' } as never,
    })
    useCustomAssistantStore.setState({
      answerProfile: 'exam',
      contextOptions: {
        resume: false,
        jobDescription: false,
        knowledgeBase: true,
        previousAnswers: false,
        candidateAnswers: false,
      },
      examPromptOverride: '',
    })
    render(<InterviewOverlay />)

    fireEvent.click(screen.getByRole('button', { name: /截图/ }))
    await waitFor(() => expect(apiMock.captureFullScreen).toHaveBeenCalledTimes(1))
    fireEvent.click(await screen.findByRole('button', { name: '选择测试区域' }))
    fireEvent.click(screen.getByRole('button', { name: '发送统一提问' }))
    await waitFor(() => expect(apiMock.runCustomTask).toHaveBeenNthCalledWith(
      1,
      '请按笔试答题规则回答当前截图中的题目',
      expect.any(String),
      'manual',
      null,
      'chat',
      'auto',
      null,
      '',
      'exam',
      expect.objectContaining({
        knowledgeBase: true,
        candidateAnswers: false,
      }),
      ['data:image/png;base64,CROPPED'],
      '',
    ))

    fireEvent.change(screen.getByLabelText('统一提问输入'), {
      target: { value: '请直接给出这道选择题的答案' },
    })
    fireEvent.click(screen.getByRole('button', { name: '发送统一提问' }))
    await waitFor(() => expect(apiMock.runCustomTask).toHaveBeenNthCalledWith(
      2,
      '请直接给出这道选择题的答案',
      expect.any(String),
      'manual',
      null,
      'chat',
      'auto',
      null,
      '请直接给出这道选择题的答案',
      'exam',
      expect.objectContaining({
        knowledgeBase: true,
        candidateAnswers: false,
      }),
      undefined,
      '',
    ))

    fireEvent.click(screen.getByRole('button', { name: '临时命令' }))
    fireEvent.change(screen.getByLabelText('统一提问输入'), {
      target: { value: '用一句话总结这场会议' },
    })
    fireEvent.click(screen.getByRole('button', { name: '发送统一提问' }))
    await waitFor(() => expect(apiMock.runCustomTask).toHaveBeenNthCalledWith(
      3,
      '用一句话总结这场会议',
      expect.any(String),
      'manual',
      null,
      'chat',
      'auto',
      null,
      '用一句话总结这场会议',
      'custom',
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
  })

  it('supports screenshot questions in every non-exam answer strategy', async () => {
    useCustomAssistantStore.setState({
      answerProfile: 'meeting',
      contextOptions: {
        resume: false,
        jobDescription: false,
        knowledgeBase: true,
        previousAnswers: false,
        candidateAnswers: true,
      },
    })
    render(<InterviewOverlay />)

    fireEvent.change(screen.getByLabelText('统一提问输入'), {
      target: { value: '解释截图里的报错，并给出下一步' },
    })
    fireEvent.click(screen.getByRole('button', { name: /截图/ }))
    await waitFor(() => expect(apiMock.captureFullScreen).toHaveBeenCalledTimes(1))
    fireEvent.click(await screen.findByRole('button', { name: '选择测试区域' }))
    fireEvent.click(screen.getByRole('button', { name: '发送统一提问' }))

    await waitFor(() => expect(apiMock.runCustomTask).toHaveBeenCalledWith(
      '解释截图里的报错，并给出下一步',
      expect.any(String),
      'manual',
      null,
      'chat',
      'auto',
      null,
      '解释截图里的报错，并给出下一步',
      'meeting',
      expect.objectContaining({
        knowledgeBase: true,
        candidateAnswers: true,
      }),
      ['data:image/png;base64,CROPPED'],
      '',
    ))
  })

  it('can start the realtime session while the main window is hidden', async () => {
    useInterviewStore.setState({
      isRecording: false,
      devices: [{
        id: 7,
        name: 'System audio',
        is_loopback: true,
        is_default_output: true,
      }] as never,
      config: {
        written_exam_mode: false,
        candidate_asr_enabled: false,
      } as never,
    })
    render(<InterviewOverlay />)

    fireEvent.click(screen.getByRole('button', { name: /开始/ }))
    await waitFor(() => expect(apiMock.start).toHaveBeenCalledWith(
      7,
      null,
      true,
      null,
    ))
  })

  it('enables voice after a no-audio overlay start with the resolved meeting device', async () => {
    useInterviewStore.setState({
      isRecording: false,
      devices: [],
      config: {
        ...(useInterviewStore.getState().config as object),
        written_exam_mode: false,
        candidate_asr_enabled: false,
      },
    } as any)
    useCustomAssistantStore.setState({
      answerProfile: 'meeting',
      voiceEnabledByProfile: {
        interview: false,
        meeting: false,
        custom: false,
        exam: false,
      },
    })
    render(<InterviewOverlay />)
    fireEvent.click(screen.getByRole('button', { name: /开始/ }))
    await waitFor(() => expect(apiMock.start).toHaveBeenCalledWith(
      7,
      null,
      false,
      null,
    ))

    useInterviewStore.setState({ isRecording: true })
    fireEvent.click(screen.getByRole('button', { name: /语音关/ }))
    await waitFor(() => expect(apiMock.setAudioCapture).toHaveBeenCalledWith(
      true,
      7,
      null,
    ))
  })

  it('starts a question-solving session without audio by default', async () => {
    useInterviewStore.setState({
      isRecording: false,
      devices: [],
      config: {
        written_exam_mode: true,
        candidate_asr_enabled: false,
      } as never,
    })
    useCustomAssistantStore.setState({
      answerProfile: 'exam',
      voiceEnabledByProfile: {
        interview: true,
        meeting: true,
        custom: true,
        exam: false,
      },
    })
    render(<InterviewOverlay />)

    fireEvent.click(screen.getByRole('button', { name: /开始/ }))
    await waitFor(() => expect(apiMock.start).toHaveBeenCalledWith(
      7,
      null,
      false,
      null,
    ))
  })

  it('toggles voice capture while the session continues', async () => {
    useInterviewStore.setState({
      isRecording: true,
      config: {
        written_exam_mode: false,
        candidate_asr_enabled: false,
      } as never,
      devices: [{
        id: 7,
        name: 'System audio',
        is_loopback: true,
        is_default_output: true,
      }] as never,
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
    render(<InterviewOverlay />)

    fireEvent.click(screen.getByRole('button', { name: '语音开' }))
    await waitFor(() => expect(apiMock.setAudioCapture).toHaveBeenCalledWith(false, null, null))
    expect(useCustomAssistantStore.getState().voiceEnabledByProfile.meeting).toBe(false)
  })
})
