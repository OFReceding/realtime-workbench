import { beforeEach, describe, expect, it } from 'vitest'
import {
  beginNewWorkspaceConversation,
  getActiveWorkspaceConversation,
  getPendingWorkspaceContinuation,
  markContinuationStarted,
  prepareWorkspaceContinuation,
} from './workspaceConversation'

describe('workspace conversation identity', () => {
  beforeEach(() => localStorage.clear())

  it('keeps a selected old conversation id for the next continued run', () => {
    prepareWorkspaceContinuation('history-1', 1234)

    expect(getPendingWorkspaceContinuation()).toEqual({
      id: 'history-1',
      startedAt: 1234,
      continuation: true,
    })

    markContinuationStarted()

    expect(getActiveWorkspaceConversation()).toEqual({
      id: 'history-1',
      startedAt: 1234,
      continuation: false,
    })
  })

  it('creates a new id instead of overwriting a prior conversation', () => {
    prepareWorkspaceContinuation('history-1', 1234)
    const fresh = beginNewWorkspaceConversation()

    expect(fresh.id).not.toBe('history-1')
    expect(getPendingWorkspaceContinuation()).toBeNull()
    expect(getActiveWorkspaceConversation()?.id).toBe(fresh.id)
  })
})
