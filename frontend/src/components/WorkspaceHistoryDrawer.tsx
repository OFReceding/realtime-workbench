import { useCallback, useEffect, useState } from 'react'
import {
  Bot,
  CalendarClock,
  ChevronRight,
  History,
  Languages,
  Loader2,
  MessageSquareText,
  Plus,
  PlayCircle,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import {
  api,
  getErrorMessage,
  type WorkspaceHistoryDetail,
  type WorkspaceHistoryItem,
  type WorkspaceHistorySnapshot,
} from '@/lib/api'
import { useInterviewStore } from '@/stores/configStore'
import {
  beginNewWorkspaceConversation,
  prepareWorkspaceContinuation,
} from '@/lib/workspaceConversation'
import {
  resetWorkspaceOutputs,
  restoreWorkspaceSnapshot,
} from '@/lib/workspaceSnapshot'

const PROFILE_LABELS: Record<string, string> = {
  meeting: '会议助手',
  interview: '面试回答',
  exam: '题目解答',
  custom: '完全自定义',
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—'
  return new Date(seconds * 1000).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function baseTasks(snapshot: WorkspaceHistorySnapshot): Map<number, Record<string, unknown>> {
  const result = new Map<number, Record<string, unknown>>()
  for (const task of snapshot.tasks ?? []) {
    if (task.lane !== 'base' || typeof task.anchorIndex !== 'number') continue
    result.set(task.anchorIndex, task)
  }
  return result
}

function ResultBlock({
  label,
  text,
  tone = 'green',
}: {
  label: string
  text: string
  tone?: 'green' | 'amber' | 'blue'
}) {
  const labelTone = tone === 'amber'
    ? 'text-accent-amber'
    : tone === 'blue'
      ? 'text-accent-blue'
      : 'text-accent-green'
  return (
    <div className="rounded-xl border border-border-subtle/60 bg-bg-secondary/70 p-3">
      <div className={`mb-2 flex items-center gap-1.5 text-[11px] font-semibold ${labelTone}`}>
        <span>{label}</span>
      </div>
      <p className="whitespace-pre-wrap break-words text-sm leading-6 text-text-primary">
        {text || '（无内容）'}
      </p>
    </div>
  )
}

function HistoryDetailView({ detail }: { detail: WorkspaceHistoryDetail }) {
  const snapshot = detail.snapshot ?? {
    transcriptions: [],
    interviewerPartial: '',
    candidateTranscriptions: [],
    qaPairs: [],
    tasks: [],
    answerProfile: '',
    voiceEnabled: false,
    jobDescription: '',
    savedAt: 0,
  }
  const tasksByAnchor = baseTasks(snapshot)
  const rightTasks = (snapshot.tasks ?? []).filter((task) => task.lane !== 'base')
  const transcriptions = [...(snapshot.transcriptions ?? [])]
  if (snapshot.interviewerPartial?.trim() && !transcriptions.includes(snapshot.interviewerPartial)) {
    transcriptions.push(snapshot.interviewerPartial)
  }

  return (
    <div className="flex min-h-0 flex-1">
      <section className="flex min-w-0 flex-[1.08] flex-col border-r border-border-subtle/60">
        <div className="flex items-center gap-2 border-b border-border-subtle/50 px-4 py-3">
          <Languages className="h-4 w-4 text-accent-blue" />
          <h3 className="text-sm font-semibold text-text-primary">实时转写与常驻结果</h3>
          <span className="ml-auto text-xs text-text-muted">{transcriptions.length} 段</span>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {transcriptions.length === 0 ? (
            <p className="py-12 text-center text-sm text-text-muted">这次会话没有语音转写。</p>
          ) : transcriptions.map((text, index) => {
            const baseTask = tasksByAnchor.get(index)
            return (
              <div key={`${index}-${text.slice(0, 16)}`} className="space-y-2">
                <div className="rounded-xl border border-border-subtle/60 bg-bg-secondary/70 px-3.5 py-3 text-sm leading-6 text-text-primary">
                  <span className="mr-2 font-mono text-[10px] text-accent-blue">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {text}
                </div>
                {baseTask && (
                  <div className="ml-4">
                    <ResultBlock
                      label="常驻结果"
                      text={textValue(baseTask.output)}
                    />
                  </div>
                )}
              </div>
            )
          })}

          {(snapshot.candidateTranscriptions ?? []).length > 0 && (
            <details className="rounded-xl border border-border-subtle/60 bg-bg-tertiary/45 p-3">
              <summary className="cursor-pointer text-xs font-semibold text-text-secondary">
                本地麦克风转写 · {snapshot.candidateTranscriptions.length} 段
              </summary>
              <div className="mt-3 space-y-2">
                {snapshot.candidateTranscriptions.map((text, index) => (
                  <p key={`${index}-${text.slice(0, 12)}`} className="rounded-lg bg-bg-primary/50 px-3 py-2 text-sm leading-6 text-text-primary">
                    {text}
                  </p>
                ))}
              </div>
            </details>
          )}

          {snapshot.jobDescription?.trim() && (
            <details className="rounded-xl border border-border-subtle/60 bg-bg-tertiary/45 p-3">
              <summary className="cursor-pointer text-xs font-semibold text-text-secondary">本场提示资料</summary>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-text-primary">{snapshot.jobDescription}</p>
            </details>
          )}
        </div>
      </section>

      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-2 border-b border-border-subtle/50 px-4 py-3">
          <Sparkles className="h-4 w-4 text-accent-amber" />
          <h3 className="text-sm font-semibold text-text-primary">智能回答与任务结果</h3>
          <span className="ml-auto text-xs text-text-muted">
            {(snapshot.qaPairs ?? []).length + rightTasks.length} 条
          </span>
        </div>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {(snapshot.qaPairs ?? []).length === 0 && rightTasks.length === 0 ? (
            <p className="py-12 text-center text-sm text-text-muted">这次会话没有问答或自定义任务结果。</p>
          ) : (
            <>
              {(snapshot.qaPairs ?? []).map((qa, index) => {
                const question = textValue(qa.question)
                const answer = textValue(qa.answer)
                return (
                  <article key={`qa-${textValue(qa.id) || index}`} className="rounded-xl border border-accent-blue/25 bg-bg-secondary/75 p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-accent-blue">
                      <Bot className="h-3.5 w-3.5" />
                      智能回答
                    </div>
                    <p className="mb-3 border-l-2 border-accent-blue/35 pl-2.5 text-sm font-medium leading-6 text-text-primary">
                      {question || '（未记录问题）'}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm leading-6 text-text-primary">
                      {answer || '（未返回答案）'}
                    </p>
                  </article>
                )
              })}

              {rightTasks.map((task, index) => {
                const lane = textValue(task.lane)
                const label = lane === 'smart'
                  ? '问题回答'
                  : lane === 'manual'
                    ? '临时命令'
                    : '任务结果'
                return (
                  <article key={`task-${textValue(task.id) || index}`} className="rounded-xl border border-accent-amber/25 bg-bg-secondary/75 p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold text-accent-amber">
                      <MessageSquareText className="h-3.5 w-3.5" />
                      {label}
                    </div>
                    <p className="mb-3 border-l-2 border-accent-amber/35 pl-2.5 text-sm font-medium leading-6 text-text-primary">
                      {textValue(task.instruction) || '（未记录指令）'}
                    </p>
                    <p className="whitespace-pre-wrap break-words text-sm leading-6 text-text-primary">
                      {textValue(task.output) || textValue(task.error) || '（未返回结果）'}
                    </p>
                  </article>
                )
              })}
            </>
          )}
        </div>
      </section>
    </div>
  )
}

export default function WorkspaceHistoryDrawer() {
  const isRecording = useInterviewStore((s) => s.isRecording)
  const setToastMessage = useInterviewStore((s) => s.setToastMessage)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<WorkspaceHistoryItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<WorkspaceHistoryDetail | null>(null)
  const [loadingList, setLoadingList] = useState(false)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState('')

  const loadList = useCallback(async () => {
    setLoadingList(true)
    setError('')
    try {
      const response = await api.workspaceHistory(100)
      setItems(response.items ?? [])
      if (!selectedId && response.items?.[0]) setSelectedId(response.items[0].id)
    } catch (loadError) {
      setError(getErrorMessage(loadError, '读取对话历史失败'))
    } finally {
      setLoadingList(false)
    }
  }, [selectedId])

  useEffect(() => {
    if (!open) return
    void loadList()
  }, [open, loadList])

  useEffect(() => {
    if (!open || !selectedId) {
      setDetail(null)
      return
    }
    let active = true
    setLoadingDetail(true)
    setError('')
    api.workspaceHistoryDetail(selectedId)
      .then((response) => {
        if (active) setDetail(response)
      })
      .catch((loadError) => {
        if (active) setError(getErrorMessage(loadError, '读取对话详情失败'))
      })
      .finally(() => {
        if (active) setLoadingDetail(false)
      })
    return () => {
      active = false
    }
  }, [open, selectedId])

  const deleteItem = async (id: string) => {
    if (!window.confirm('删除这条对话记录？转写、问答和任务结果都会一并删除。')) return
    setDeletingId(id)
    setError('')
    try {
      await api.workspaceHistoryDelete(id)
      setItems((current) => current.filter((item) => item.id !== id))
      if (selectedId === id) {
        const next = items.find((item) => item.id !== id)?.id ?? null
        setSelectedId(next)
        setDetail(null)
      }
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, '删除对话记录失败'))
    } finally {
      setDeletingId(null)
    }
  }

  const continueConversation = () => {
    if (!detail || isRecording) return
    prepareWorkspaceContinuation(detail.id, detail.started_at)
    restoreWorkspaceSnapshot(detail.snapshot)
    setToastMessage('已载入这段对话，点击开始即可继承上下文继续')
    setOpen(false)
  }

  const startNewConversation = () => {
    if (isRecording) return
    beginNewWorkspaceConversation()
    resetWorkspaceOutputs()
    setToastMessage('已准备新对话，点击开始后创建新记录')
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-xl border border-accent-blue/30 bg-accent-blue/10 px-2.5 py-1.5 text-xs font-semibold text-accent-blue transition-colors hover:bg-accent-blue/20"
        title="查看、打开或删除已保存的实时对话"
        aria-label="打开对话历史"
      >
        <History className="h-4 w-4" />
        <span className="hidden lg:inline">对话历史</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="对话历史"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setOpen(false)
          }}
        >
          <div className="flex h-[min(90vh,900px)] w-[min(96vw,1400px)] min-h-0 flex-col overflow-hidden rounded-2xl border border-border-strong/70 bg-bg-primary shadow-2xl">
            <header className="flex items-center gap-3 border-b border-border-subtle/70 bg-bg-secondary px-4 py-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-accent-blue/35 bg-accent-blue/10">
                <History className="h-4 w-4 text-accent-blue" />
              </div>
              <div>
                <h2 className="text-base font-bold text-text-primary">对话历史</h2>
                <p className="text-[11px] text-text-secondary">转写、对照结果、智能回答和临时命令保存在本机</p>
              </div>
              <button
                type="button"
                onClick={startNewConversation}
                disabled={isRecording}
                className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-accent-green/40 bg-accent-green/10 px-3 text-xs font-semibold text-accent-green hover:bg-accent-green/20 disabled:opacity-45"
              >
                <Plus className="h-3.5 w-3.5" />
                新工作
              </button>
              <button
                type="button"
                onClick={() => void loadList()}
                disabled={loadingList}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border-subtle/70 bg-bg-tertiary px-3 text-xs font-medium text-text-primary hover:border-accent-blue/45 disabled:opacity-50"
              >
                {loadingList ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                刷新
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle/70 bg-bg-tertiary text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                aria-label="关闭对话历史"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {error && (
              <div className="border-b border-accent-red/30 bg-accent-red/10 px-4 py-2 text-xs font-medium text-accent-red">
                {error}
              </div>
            )}

            <div className="flex min-h-0 flex-1">
              <aside className="flex w-[300px] min-w-[240px] flex-col border-r border-border-subtle/70 bg-bg-secondary/75">
                <div className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  {items.length} 次会话
                </div>
                <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pb-3">
                  {!loadingList && items.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center px-5 text-center">
                      <CalendarClock className="mb-3 h-7 w-7 text-text-muted" />
                      <p className="text-sm font-medium text-text-primary">还没有保存的对话</p>
                      <p className="mt-1 text-xs leading-5 text-text-secondary">开始一次实时会话后，转写和回答会自动保存。</p>
                    </div>
                  ) : items.map((item) => {
                    const selected = item.id === selectedId
                    return (
                      <div key={item.id} className="group relative">
                        <button
                          type="button"
                          onClick={() => setSelectedId(item.id)}
                          className={`w-full rounded-xl border px-3 py-2.5 pr-10 text-left transition-colors ${
                            selected
                              ? 'border-accent-blue/55 bg-accent-blue/12'
                              : 'border-transparent hover:border-border-subtle/60 hover:bg-bg-tertiary/65'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className={`h-2 w-2 rounded-full ${selected ? 'bg-accent-blue' : 'bg-text-muted/50'}`} />
                            <span className="truncate text-sm font-semibold text-text-primary">{item.title}</span>
                            <ChevronRight className={`ml-auto h-3.5 w-3.5 flex-shrink-0 ${selected ? 'text-accent-blue' : 'text-text-muted'}`} />
                          </div>
                          <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-text-secondary">
                            {item.preview || '没有预览文本'}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2 text-[10px] text-text-muted">
                            <span>{formatTime(item.started_at)}</span>
                            <span>{PROFILE_LABELS[item.answer_profile] ?? '实时会话'}</span>
                            <span>{item.transcript_count} 段</span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteItem(item.id)}
                          disabled={deletingId === item.id}
                          className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-lg text-text-muted opacity-0 transition-opacity hover:bg-accent-red/15 hover:text-accent-red group-hover:opacity-100 focus:opacity-100"
                          aria-label={`删除对话 ${item.title}`}
                          title="删除这条记录"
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

              <main className="flex min-w-0 flex-1 flex-col">
                {loadingDetail ? (
                  <div className="flex flex-1 items-center justify-center gap-2 text-sm text-text-secondary">
                    <Loader2 className="h-4 w-4 animate-spin text-accent-blue" />
                    正在读取对话…
                  </div>
                ) : detail ? (
                  <>
                    <div className="border-b border-border-subtle/60 bg-bg-secondary/50 px-4 py-3">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-base font-bold text-text-primary">{detail.title}</h2>
                        <span className="rounded-full border border-accent-blue/30 bg-accent-blue/10 px-2 py-0.5 text-[10px] font-semibold text-accent-blue">
                          {PROFILE_LABELS[detail.answer_profile] ?? '实时会话'}
                        </span>
                        <button
                          type="button"
                          onClick={continueConversation}
                          disabled={isRecording}
                          title={isRecording ? '请先结束当前工作，再继续旧对话' : '载入这段对话，下一次开始会继承上下文'}
                          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent-blue/45 bg-accent-blue/12 px-3 text-xs font-semibold text-accent-blue hover:bg-accent-blue/20 disabled:opacity-45"
                        >
                          <PlayCircle className="h-3.5 w-3.5" />
                          继续这段对话
                        </button>
                      </div>
                      <p className="mt-1 text-xs text-text-secondary">
                        {formatTime(detail.started_at)} · {detail.transcript_count} 段转写 · {detail.qa_count} 条问答 · {detail.task_count} 条任务
                      </p>
                    </div>
                    <HistoryDetailView detail={detail} />
                  </>
                ) : (
                  <div className="flex flex-1 items-center justify-center text-sm text-text-muted">
                    从左侧选择一条对话查看。
                  </div>
                )}
              </main>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
