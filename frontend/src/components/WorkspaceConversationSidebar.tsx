import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Loader2,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react'
import {
  api,
  getErrorMessage,
  type WorkspaceHistoryItem,
} from '@/lib/api'
import { useInterviewStore } from '@/stores/configStore'
import {
  beginNewWorkspaceConversation,
  getActiveWorkspaceConversation,
  prepareWorkspaceContinuation,
  WORKSPACE_CONVERSATION_CHANGED_EVENT,
} from '@/lib/workspaceConversation'
import {
  resetWorkspaceOutputs,
  restoreWorkspaceSnapshot,
} from '@/lib/workspaceSnapshot'

const COLLAPSED_KEY = 'ia_workspace_history_sidebar_collapsed'

function loadCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return ''
  return new Date(seconds * 1000).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export default function WorkspaceConversationSidebar() {
  const isRecording = useInterviewStore((s) => s.isRecording)
  const setToastMessage = useInterviewStore((s) => s.setToastMessage)
  const [collapsed, setCollapsed] = useState(loadCollapsed)
  const [items, setItems] = useState<WorkspaceHistoryItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const previousRecordingRef = useRef(isRecording)

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.workspaceHistory(100)
      const nextItems = response.items ?? []
      setItems(nextItems)
      const active = getActiveWorkspaceConversation()
      setSelectedId(
        active && nextItems.some((item) => item.id === active.id)
          ? active.id
          : null,
      )
    } catch (loadError) {
      setError(getErrorMessage(loadError, '读取对话历史失败'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadHistory()
  }, [loadHistory])

  useEffect(() => {
    const onChanged = () => {
      const active = getActiveWorkspaceConversation()
      setSelectedId(active?.id ?? null)
    }
    window.addEventListener(WORKSPACE_CONVERSATION_CHANGED_EVENT, onChanged)
    window.addEventListener('storage', onChanged)
    return () => {
      window.removeEventListener(WORKSPACE_CONVERSATION_CHANGED_EVENT, onChanged)
      window.removeEventListener('storage', onChanged)
    }
  }, [])

  useEffect(() => {
    const wasRecording = previousRecordingRef.current
    previousRecordingRef.current = isRecording
    if (!wasRecording || isRecording) return
    const timer = window.setTimeout(() => void loadHistory(), 1200)
    return () => window.clearTimeout(timer)
  }, [isRecording, loadHistory])

  const toggleCollapsed = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0')
    } catch {
      /* ignore */
    }
  }

  const newTask = () => {
    if (isRecording) return
    beginNewWorkspaceConversation()
    resetWorkspaceOutputs()
    setSelectedId(null)
    setToastMessage('已创建新任务，点击开始后写入新的对话记录')
  }

  const openConversation = async (id: string) => {
    if (isRecording || openingId) return
    setOpeningId(id)
    setError('')
    try {
      const detail = await api.workspaceHistoryDetail(id)
      prepareWorkspaceContinuation(detail.id, detail.started_at)
      restoreWorkspaceSnapshot(detail.snapshot)
      setSelectedId(id)
    } catch (openError) {
      setError(getErrorMessage(openError, '打开对话失败'))
    } finally {
      setOpeningId(null)
    }
  }

  const deleteConversation = async (item: WorkspaceHistoryItem) => {
    if (isRecording) return
    if (!window.confirm(`删除任务“${item.title}”？转写和回答都会一并删除。`)) return
    setDeletingId(item.id)
    setError('')
    try {
      await api.workspaceHistoryDelete(item.id)
      setItems((current) => current.filter((entry) => entry.id !== item.id))
      if (selectedId === item.id) {
        beginNewWorkspaceConversation()
        resetWorkspaceOutputs()
        setSelectedId(null)
      }
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, '删除对话失败'))
    } finally {
      setDeletingId(null)
    }
  }

  if (collapsed) {
    return (
      <aside className="hidden w-12 flex-shrink-0 flex-col items-center gap-2 border-r border-border-subtle/60 bg-bg-secondary/75 py-3 md:flex">
        <button
          type="button"
          onClick={toggleCollapsed}
          title="展开对话历史"
          aria-label="展开对话历史"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-text-secondary hover:bg-bg-tertiary hover:text-text-primary"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={newTask}
          disabled={isRecording}
          title="新任务"
          aria-label="新任务"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-accent-blue/35 bg-accent-blue/10 text-accent-blue hover:bg-accent-blue/20 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </aside>
    )
  }

  return (
    <aside className="hidden w-[272px] min-w-[238px] flex-shrink-0 flex-col border-r border-border-subtle/65 bg-bg-secondary/75 md:flex">
      <div className="flex items-center gap-2 border-b border-border-subtle/55 px-3 py-3">
        <button
          type="button"
          onClick={newTask}
          disabled={isRecording}
          className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-accent-blue/45 bg-accent-blue/12 px-3 text-sm font-semibold text-accent-blue hover:bg-accent-blue/20 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
          新任务
        </button>
        <button
          type="button"
          onClick={toggleCollapsed}
          title="收起对话历史"
          aria-label="收起对话历史"
          className="inline-flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-text-secondary hover:bg-bg-tertiary hover:text-text-primary"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-2 px-3 pb-2 pt-3">
        <span className="text-xs font-semibold tracking-wide text-text-muted">
          历史任务
        </span>
        <button
          type="button"
          onClick={() => void loadHistory()}
          disabled={loading}
          title="刷新历史"
          aria-label="刷新对话历史"
          className="ml-auto inline-flex h-7 w-7 items-center justify-center rounded-lg text-text-muted hover:bg-bg-tertiary hover:text-text-primary disabled:opacity-40"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
        </button>
      </div>

      {error && (
        <p className="mx-3 mb-2 rounded-lg border border-accent-red/30 bg-accent-red/10 px-2.5 py-2 text-[11px] leading-4 text-accent-red">
          {error}
        </p>
      )}

      <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3">
        {!loading && items.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 text-center">
            <MessageSquareText className="mb-3 h-7 w-7 text-text-muted" />
            <p className="text-sm font-medium text-text-primary">还没有历史任务</p>
          </div>
        ) : items.map((item) => {
          const selected = item.id === selectedId
          return (
            <div key={item.id} className="group relative">
              <button
                type="button"
                disabled={isRecording || openingId !== null}
                onClick={() => void openConversation(item.id)}
                title={isRecording ? '请先结束当前工作' : '打开并准备继续此任务'}
                className={`w-full rounded-xl border px-3 py-2.5 pr-9 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                  selected
                    ? 'border-accent-blue/55 bg-accent-blue/12'
                    : 'border-transparent hover:border-border-subtle/60 hover:bg-bg-tertiary/65'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 flex-shrink-0 rounded-full ${selected ? 'bg-accent-blue' : 'bg-text-muted/50'}`} />
                  <span className="truncate text-sm font-semibold text-text-primary">{item.title}</span>
                  {openingId === item.id && <Loader2 className="ml-auto h-3.5 w-3.5 animate-spin text-accent-blue" />}
                </div>
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-text-secondary">
                  {item.preview || '暂无预览'}
                </p>
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-text-muted">
                  <span>{formatTime(item.started_at)}</span>
                  <span>{item.transcript_count} 段</span>
                  <span>{item.qa_count} 问答</span>
                </div>
              </button>
              <button
                type="button"
                disabled={isRecording || deletingId !== null}
                onClick={() => void deleteConversation(item)}
                aria-label={`删除任务 ${item.title}`}
                title="删除这条任务记录"
                className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg text-text-muted opacity-0 hover:bg-accent-red/15 hover:text-accent-red focus:opacity-100 group-hover:opacity-100 disabled:opacity-30"
              >
                {deletingId === item.id
                  ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  : <Trash2 className="h-3.5 w-3.5" />}
              </button>
            </div>
          )
        })}
      </div>

    </aside>
  )
}
