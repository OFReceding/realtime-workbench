import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import WorkspaceHistoryDrawer from './WorkspaceHistoryDrawer'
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

describe('WorkspaceHistoryDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('confirm', vi.fn(() => true))
    useInterviewStore.setState({
      isRecording: false,
      transcriptions: [],
      candidateTranscriptions: [],
      qaPairs: [],
      jobDescription: '',
    })
    apiMock.workspaceHistory.mockResolvedValue({
      items: [{
        id: 'session-1',
        title: 'Weekly sync',
        answer_profile: 'meeting',
        started_at: 1710000000,
        ended_at: 1710000060,
        transcript_count: 1,
        candidate_count: 1,
        qa_count: 1,
        task_count: 2,
        preview: 'We need to ship Friday.',
        updated_at: 1710000060,
      }],
    })
    apiMock.workspaceHistoryDetail.mockResolvedValue({
      id: 'session-1',
      title: 'Weekly sync',
      answer_profile: 'meeting',
      started_at: 1710000000,
      ended_at: 1710000060,
      transcript_count: 1,
      candidate_count: 1,
      qa_count: 1,
      task_count: 2,
      preview: 'We need to ship Friday.',
      updated_at: 1710000060,
      snapshot: {
        transcriptions: ['We need to ship Friday.'],
        interviewerPartial: '',
        candidateTranscriptions: ['I will prepare the release.'],
        qaPairs: [{
          id: 'qa-1',
          question: 'When is the release?',
          answer: 'Friday.',
        }],
        tasks: [
          { id: 'base-1', lane: 'base', anchorIndex: 0, output: '我们周五发布。' },
          { id: 'manual-1', lane: 'manual', instruction: '总结行动项', output: '准备发布。' },
        ],
        answerProfile: 'meeting',
        voiceEnabled: true,
        jobDescription: '',
        savedAt: 1710000060,
      },
    })
    apiMock.workspaceHistoryDelete.mockResolvedValue({ ok: true })
  })

  it('opens, renders, and deletes a complete conversation snapshot', async () => {
    render(<WorkspaceHistoryDrawer />)

    fireEvent.click(screen.getByRole('button', { name: '打开对话历史' }))

    await waitFor(() => expect(screen.getAllByText('We need to ship Friday.').length).toBeGreaterThan(0))
    await waitFor(() => expect(screen.getByText('我们周五发布。')).toBeInTheDocument())
    expect(screen.getByText('When is the release?')).toBeInTheDocument()
    expect(screen.getByText('Friday.')).toBeInTheDocument()
    expect(screen.getByText('准备发布。')).toBeInTheDocument()
    expect(screen.getByText('I will prepare the release.')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '删除对话 Weekly sync' }))
    await waitFor(() => expect(apiMock.workspaceHistoryDelete).toHaveBeenCalledWith('session-1'))
  })

  it('prepares the selected conversation for context-preserving continuation', async () => {
    render(<WorkspaceHistoryDrawer />)
    fireEvent.click(screen.getByRole('button', { name: '打开对话历史' }))

    await waitFor(() => expect(screen.getByRole('button', { name: '继续这段对话' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: '继续这段对话' }))

    expect(localStorage.getItem('ia_workspace_active_conversation_id')).toBe('session-1')
    expect(localStorage.getItem('ia_workspace_continuation_pending')).toBe('1')
    expect(useInterviewStore.getState().transcriptions).toEqual(['We need to ship Friday.'])
    expect(useInterviewStore.getState().qaPairs[0]?.question).toBe('When is the release?')
  })
})
