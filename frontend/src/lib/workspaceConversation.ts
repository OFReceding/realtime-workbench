const ACTIVE_ID_KEY = 'ia_workspace_active_conversation_id'
const ACTIVE_STARTED_KEY = 'ia_workspace_active_conversation_started_at'
const CONTINUATION_PENDING_KEY = 'ia_workspace_continuation_pending'
export const WORKSPACE_CONVERSATION_CHANGED_EVENT = 'workspace-conversation-changed'

export interface WorkspaceConversationRef {
  id: string
  startedAt: number
  continuation: boolean
}

function createId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `conversation-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  }
}

function readStartedAt(): number {
  try {
    const value = Number(localStorage.getItem(ACTIVE_STARTED_KEY))
    return Number.isFinite(value) && value > 0 ? value : Date.now() / 1000
  } catch {
    return Date.now() / 1000
  }
}

function notifyConversationChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(WORKSPACE_CONVERSATION_CHANGED_EVENT))
  }
}

export function getActiveWorkspaceConversation(): WorkspaceConversationRef | null {
  try {
    const id = localStorage.getItem(ACTIVE_ID_KEY)
    if (!id) return null
    return {
      id,
      startedAt: readStartedAt(),
      continuation: localStorage.getItem(CONTINUATION_PENDING_KEY) === '1',
    }
  } catch {
    return null
  }
}

export function beginNewWorkspaceConversation(): WorkspaceConversationRef {
  const conversation = {
    id: createId(),
    startedAt: Date.now() / 1000,
    continuation: false,
  }
  try {
    localStorage.setItem(ACTIVE_ID_KEY, conversation.id)
    localStorage.setItem(ACTIVE_STARTED_KEY, String(conversation.startedAt))
    localStorage.removeItem(CONTINUATION_PENDING_KEY)
  } catch {
    /* ignore */
  }
  notifyConversationChanged()
  return conversation
}

export function prepareWorkspaceContinuation(
  id: string,
  startedAt: number,
): WorkspaceConversationRef {
  const conversation = {
    id,
    startedAt: Number.isFinite(startedAt) && startedAt > 0
      ? startedAt
      : Date.now() / 1000,
    continuation: true,
  }
  try {
    localStorage.setItem(ACTIVE_ID_KEY, conversation.id)
    localStorage.setItem(ACTIVE_STARTED_KEY, String(conversation.startedAt))
    localStorage.setItem(CONTINUATION_PENDING_KEY, '1')
  } catch {
    /* ignore */
  }
  notifyConversationChanged()
  return conversation
}

export function getPendingWorkspaceContinuation(): WorkspaceConversationRef | null {
  const active = getActiveWorkspaceConversation()
  return active?.continuation ? active : null
}

export function markContinuationStarted(): void {
  try {
    localStorage.removeItem(CONTINUATION_PENDING_KEY)
  } catch {
    /* ignore */
  }
  notifyConversationChanged()
}

