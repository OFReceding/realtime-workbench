import { render, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CustomAssistantPanel from './CustomAssistantPanel'
import { useInterviewStore } from '@/stores/configStore'
import { useCustomAssistantStore } from '@/stores/customAssistantStore'

const apiMock = vi.hoisted(() => ({
  runCustomTask: vi.fn(),
  localTranslationStatus: vi.fn(),
  promptDefaults: vi.fn(),
  downloadLocalTranslation: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
  api: apiMock,
  getErrorMessage: (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
}))

describe('CustomAssistantPanel restored task suppression', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMock.runCustomTask.mockResolvedValue({ ok: true, job_id: 'job-1' })
    apiMock.promptDefaults.mockResolvedValue({})
    useInterviewStore.setState({
      transcriptions: ['历史转写'],
      interviewerPartial: '',
      candidateTranscriptions: [],
      qaPairs: [],
      interviewStreamingIds: [],
      streamingIds: [],
      isRecording: true,
      wsIsLeader: true,
      historyRestoreVersion: 7,
      config: {
        models: [],
        stt_provider: 'doubao',
      } as never,
    } as never)
    useCustomAssistantStore.setState({
      baseAutoRun: true,
      basePrompt: '翻译成中文',
      translationProvider: 'chat',
      translationTarget: 'zh',
      answerProfile: 'meeting',
      tasks: [{
        id: 'base-old',
        instruction: '翻译成中文',
        lane: 'base',
        output: '历史译文',
        think: '',
        status: 'done',
        contextPreview: '历史转写',
        anchorIndex: 0,
        sourceText: '历史转写',
        createdAt: 1,
      }],
    })
  })

  it('does not regenerate a restored base result when old history is loaded', async () => {
    render(<CustomAssistantPanel />)

    await waitFor(() => {
      expect(apiMock.runCustomTask).not.toHaveBeenCalled()
    })
  })
})
