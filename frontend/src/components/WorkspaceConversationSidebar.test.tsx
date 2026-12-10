import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WorkspaceConversationSidebar from './WorkspaceConversationSidebar'
import { useInterviewStore } from '@/stores/configStore'

const apiMock = vi.hoisted(() => ({
  workspaceHistory: vi.fn(),
  workspaceHistoryDetail: vi.fn(),
  workspaceHistoryDelete: vi.fn(),
}))

vi.mock('@/lib/api', () => ({
  api: apiMock,
  getErrorMessage: (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
}))

describe('WorkspaceConversationSidebar', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.clearAllMocks()
    useInterviewStore.setState({
      isRecording: false,
      transcriptions: ['new task starts clean'],
      interviewerPartial: '',
      candidateTranscriptions: [],
      qaPairs: [],
      toastMessage: null,
      toasts: [],
    })
    apiMock.workspaceHistory.mockResolvedValue({
      items: [{
        id: 'session-1',
        title: 'Weekly sync',
        answer_profile: 'meeting',
        started_at: 1700000000,
        ended_at: 1700000060,
        transcript_count: 1,
        candidate_count: 0,
        qa_count: 1,
        task_count: 2,
        preview: 'We need to ship Friday.',
        updated_at: 1700000060,
      }],
    })
    apiMock.workspaceHistoryDetail.mockResolvedValue({
      id: 'session-1',
      title: 'Weekly sync',
      answer_profile: 'meeting',
      started_at: 1700000000,
      ended_at: 1700000060,
      transcript_count: 1,
      candidate_count: 0,
      qa_count: 1,
      task_count: 2,
      preview: 'We need to ship Friday.',
      updated_at: 1700000060,
      snapshot: {
        transcriptions: ['We need to ship Friday.'],
        interviewerPartial: '',
        candidateTranscriptions: [],
        qaPairs: [{ id: 'qa-1', question: 'When?', answer: 'Friday.' }],
        tasks: [],
        answerProfile: 'meeting',
        voiceEnabled: true,
        jobDescription: '',
        savedAt: 1700000060,
      },
    })
  })

  it('loads an old task as a continuation and restores its content', async () => {
    render(<WorkspaceConversationSidebar />)

    const item = await screen.findByRole('button', { name: /^Weekly sync/ })
    fireEvent.click(item)

    await waitFor(() => {
      expect(localStorage.getItem('ia_workspace_continuation_pending')).toBe('1')
    })
    expect(localStorage.getItem('ia_workspace_active_conversation_id')).toBe('session-1')
    expect(useInterviewStore.getState().transcriptions).toEqual(['We need to ship Friday.'])
    expect(useInterviewStore.getState().qaPairs[0]?.answer).toBe('Friday.')
    expect(useInterviewStore.getState().toastMessage).toBeNull()
  })

  it('creates a fresh task without leaving a continuation id', async () => {
    localStorage.setItem('ia_workspace_active_conversation_id', 'old')
    localStorage.setItem('ia_workspace_continuation_pending', '1')
    render(<WorkspaceConversationSidebar />)

    fireEvent.click(screen.getByRole('button', { name: '新任务' }))

    expect(localStorage.getItem('ia_workspace_continuation_pending')).toBeNull()
    expect(localStorage.getItem('ia_workspace_active_conversation_id')).not.toBe('old')
    expect(useInterviewStore.getState().transcriptions).toEqual([])
  })
})
