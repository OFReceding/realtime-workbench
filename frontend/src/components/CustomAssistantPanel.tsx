import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  Bot,
  ChevronRight,
  Download,
  Languages,
  Loader2,
  Play,
  Settings2,
  Sparkles,
} from 'lucide-react'
import { api, getErrorMessage } from '@/lib/api'
import { useInterviewStore } from '@/stores/configStore'
import {
  DEFAULT_CUSTOM_TASK_PROMPT,
  DEFAULT_MEETING_TASK_PROMPT,
  type AnswerContextOptions,
  type AnswerProfile,
  type CustomContextMode,
  type CustomTaskLane,
  useCustomAssistantStore,
} from '@/stores/customAssistantStore'
import { useUiPrefsStore } from '@/stores/uiPrefsStore'
import { BASE_PROMPT_PRESETS, SMART_PROMPT_PRESETS } from '@/lib/assistantPrompts'

const AnswerMarkdownContent = lazy(() => import('./AnswerMarkdownContent'))

const BASE_DEFAULT_PROMPT =
  '把最新一段内容翻译成中文。只输出译文，保留人名、产品名和技术术语。'
const SMART_DEFAULT_PROMPT =
  '根据当前问题、整场讨论和对方意图，给出 3 条自然、简洁、可直接说出口的回复建议。'
type TaskSettingsTab = 'strategy' | 'resident' | 'smart'

function compactQuestion(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  return normalized.length > 74 ? `${normalized.slice(0, 74)}…` : normalized
}

function commonPrefix(left: string, right: string): string {
  const limit = Math.min(left.length, right.length)
  let index = 0
  while (index < limit && left.charCodeAt(index) === right.charCodeAt(index)) {
    index += 1
  }
  return left.slice(0, index)
}

export default function CustomAssistantPanel() {
  const transcriptions = useInterviewStore((s) => s.transcriptions)
  const historyRestoreVersion = useInterviewStore((s) => s.historyRestoreVersion)
  const interviewerPartial = useInterviewStore((s) => s.interviewerPartial)
  const candidateTranscriptions = useInterviewStore((s) => s.candidateTranscriptions)
  const interviewQaPairs = useInterviewStore((s) => s.qaPairs)
  const interviewStreamingIds = useInterviewStore((s) => s.streamingIds)
  const isRecording = useInterviewStore((s) => s.isRecording)
  const wsIsLeader = useInterviewStore((s) => s.wsIsLeader)
  const colorScheme = useUiPrefsStore((s) => s.colorScheme)

  const basePrompt = useCustomAssistantStore((s) => s.basePrompt)
  const smartPrompt = useCustomAssistantStore((s) => s.smartPrompt)
  const smartTaskPrompt = useCustomAssistantStore((s) => s.smartTaskPrompt)
  const smartPromptMode = useCustomAssistantStore((s) => s.smartPromptMode)
  const meetingPrompt = useCustomAssistantStore((s) => s.meetingPrompt)
  const interviewPromptOverride = useCustomAssistantStore((s) => s.interviewPromptOverride)
  const examPromptOverride = useCustomAssistantStore((s) => s.examPromptOverride)
  const baseAutoRun = useCustomAssistantStore((s) => s.baseAutoRun)
  const smartExecutionMode = useCustomAssistantStore((s) => s.smartExecutionMode)
  const pendingSmartTriggers = useCustomAssistantStore((s) => s.pendingSmartTriggers)
  const smartContextMode = useCustomAssistantStore((s) => s.smartContextMode)
  const baseModelIndex = useCustomAssistantStore((s) => s.baseModelIndex)
  const assistantModelIndex = useCustomAssistantStore((s) => s.assistantModelIndex)
  const previewEnabled = useCustomAssistantStore((s) => s.previewEnabled)
  const previewIntervalSec = useCustomAssistantStore((s) => s.previewIntervalSec)
  const previewMinChars = useCustomAssistantStore((s) => s.previewMinChars)
  const translationProvider = useCustomAssistantStore((s) => s.translationProvider)
  const translationTarget = useCustomAssistantStore((s) => s.translationTarget)
  const answerProfile = useCustomAssistantStore((s) => s.answerProfile)
  const contextOptions = useCustomAssistantStore((s) => s.contextOptions)
  const autoTrigger = useCustomAssistantStore((s) => s.autoTrigger)
  const tasks = useCustomAssistantStore((s) => s.tasks)
  const setBasePrompt = useCustomAssistantStore((s) => s.setBasePrompt)
  const setSmartPrompt = useCustomAssistantStore((s) => s.setSmartPrompt)
  const setSmartTaskPrompt = useCustomAssistantStore((s) => s.setSmartTaskPrompt)
  const setSmartPromptMode = useCustomAssistantStore((s) => s.setSmartPromptMode)
  const setMeetingPrompt = useCustomAssistantStore((s) => s.setMeetingPrompt)
  const setInterviewPromptOverride = useCustomAssistantStore((s) => s.setInterviewPromptOverride)
  const setExamPromptOverride = useCustomAssistantStore((s) => s.setExamPromptOverride)
  const setBaseAutoRun = useCustomAssistantStore((s) => s.setBaseAutoRun)
  const setSmartExecutionMode = useCustomAssistantStore((s) => s.setSmartExecutionMode)
  const setSmartContextMode = useCustomAssistantStore((s) => s.setSmartContextMode)
  const setBaseModelIndex = useCustomAssistantStore((s) => s.setBaseModelIndex)
  const setAssistantModelIndex = useCustomAssistantStore((s) => s.setAssistantModelIndex)
  const setPreviewEnabled = useCustomAssistantStore((s) => s.setPreviewEnabled)
  const setPreviewIntervalSec = useCustomAssistantStore((s) => s.setPreviewIntervalSec)
  const setPreviewMinChars = useCustomAssistantStore((s) => s.setPreviewMinChars)
  const setTranslationProvider = useCustomAssistantStore((s) => s.setTranslationProvider)
  const setTranslationTarget = useCustomAssistantStore((s) => s.setTranslationTarget)
  const setAnswerProfile = useCustomAssistantStore((s) => s.setAnswerProfile)
  const setContextOption = useCustomAssistantStore((s) => s.setContextOption)
  const removePendingSmartTrigger = useCustomAssistantStore((s) => s.removePendingSmartTrigger)
  const config = useInterviewStore((s) => s.config)

  const [submittingLane, setSubmittingLane] = useState<CustomTaskLane | null>(null)
  const [submitError, setSubmitError] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<TaskSettingsTab>('strategy')
  const rootRef = useRef<HTMLDivElement>(null)
  const previousRightTaskCountRef = useRef(
    tasks.filter((task) => task.lane !== 'base').length,
  )
  const [localTranslation, setLocalTranslation] = useState<{
    installed: boolean
    downloading: boolean
    loading: boolean
    error: string
  } | null>(null)
  const [promptDefaults, setPromptDefaults] = useState<Record<string, string> | null>(null)
  const lastTranscriptCountRef = useRef<number | null>(null)
  const lastSmartTriggerRef = useRef(0)
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastPreviewAtRef = useRef(0)
  const previousPartialRef = useRef('')
  const lastPreviewPrefixRef = useRef('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const outputScrollRef = useRef<HTMLDivElement>(null)
  const outputAutoFollowRef = useRef(true)
  const outputProgrammaticScrollRef = useRef(false)
  const [showOutputJump, setShowOutputJump] = useState(false)

  useEffect(() => {
    if (!settingsOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSettingsOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [settingsOpen])

  const buildContext = useCallback((mode: CustomContextMode) => {
    if (mode === 'latest') {
      return interviewerPartial.trim() || transcriptions[transcriptions.length - 1] || ''
    }
    const meeting = transcriptions.map((text, index) => `[会议 ${index + 1}] ${text}`)
    const participant = answerProfile === 'interview' || answerProfile === 'exam'
      ? []
      : candidateTranscriptions.map(
          (text, index) => `[我方/参与者 ${index + 1}] ${text}`,
        )
    const currentPartial = interviewerPartial.trim()
      ? [`[会议 当前未定稿] ${interviewerPartial.trim()}`]
      : []
    return [...meeting, ...currentPartial, ...participant].join('\n')
  }, [answerProfile, candidateTranscriptions, interviewerPartial, transcriptions])
  const effectiveAssistantModel = assistantModelIndex ?? baseModelIndex
  const profileStrategyPrompt = answerProfile === 'meeting'
    ? meetingPrompt
    : answerProfile === 'custom'
      ? smartPrompt
      : '回答当前问题'
  const effectiveSmartTaskPrompt = smartPromptMode === 'custom'
    ? smartTaskPrompt
    : profileStrategyPrompt

  const runTask = useCallback(async (
    instruction: string,
    lane: CustomTaskLane,
    contextMode: CustomContextMode,
    modelIndex?: number | null,
    engine: 'chat' | 'local_translation' = 'chat',
    target: 'auto' | 'zh' | 'en' = 'auto',
    anchorIndex?: number | null,
    directContext?: string | null,
    sourceText = '',
    profileOverride?: AnswerProfile,
  ) => {
    const cleanInstruction = instruction.trim()
    const context = (directContext ?? buildContext(contextMode)).trim()
    if (!cleanInstruction || !context) return false
    setSubmittingLane(lane)
    setSubmitError('')
    const profile = profileOverride ?? (lane === 'base' ? 'custom' : answerProfile)
    const systemPromptOverride = profile === 'interview'
      ? interviewPromptOverride
      : profile === 'exam'
        ? examPromptOverride
        : ''
    const optionsForTask: AnswerContextOptions = lane === 'base'
      ? {
          resume: false,
          jobDescription: false,
          knowledgeBase: contextOptions.knowledgeBase,
          previousAnswers: false,
          candidateAnswers: false,
        }
      : contextOptions
    try {
      await api.runCustomTask(
        cleanInstruction,
        context,
        lane,
        modelIndex,
        engine,
        target,
        anchorIndex,
        sourceText,
        profile,
        optionsForTask,
        undefined,
        systemPromptOverride,
      )
      return true
    } catch (error) {
      setSubmitError(getErrorMessage(error))
      return false
    } finally {
      setSubmittingLane(null)
    }
  }, [
    answerProfile,
    buildContext,
    contextOptions,
    examPromptOverride,
    interviewPromptOverride,
  ])

  const executePendingSmartTrigger = useCallback(async (trigger: { id: number; text: string }) => {
    const success = await runTask(
      effectiveSmartTaskPrompt,
      'smart',
      smartContextMode,
      effectiveAssistantModel,
      'chat',
      'auto',
      null,
      undefined,
      trigger.text,
    )
    if (success) removePendingSmartTrigger(trigger.id)
  }, [
    effectiveAssistantModel,
    effectiveSmartTaskPrompt,
    removePendingSmartTrigger,
    runTask,
    smartContextMode,
  ])

  useEffect(() => {
    lastTranscriptCountRef.current = transcriptions.length
    previousPartialRef.current = ''
    lastPreviewPrefixRef.current = ''
  }, [historyRestoreVersion])

  useEffect(() => {
    const count = transcriptions.length
    if (lastTranscriptCountRef.current === null) {
      lastTranscriptCountRef.current = count
      return
    }
    const previous = lastTranscriptCountRef.current
    lastTranscriptCountRef.current = count
    if (count <= previous || !baseAutoRun || !wsIsLeader || !basePrompt.trim()) {
      return
    }
    const currentSegment = transcriptions[count - 1] || ''
    if (!currentSegment.trim()) return
    if (tasks.some(
      (task) => task.lane === 'base'
        && task.anchorIndex === count - 1
        && task.status !== 'error'
        && task.status !== 'cancelled',
    )) {
      return
    }
    void runTask(
      basePrompt,
      'base',
      'latest',
      baseModelIndex,
      translationProvider,
      translationTarget,
      count - 1,
      currentSegment,
      currentSegment,
    )
  }, [
    baseAutoRun,
    baseModelIndex,
    basePrompt,
    runTask,
    tasks,
    transcriptions.length,
    translationProvider,
    translationTarget,
    wsIsLeader,
  ])

  useEffect(() => {
    if (!autoTrigger || autoTrigger.id === lastSmartTriggerRef.current) return
    lastSmartTriggerRef.current = autoTrigger.id
    if (smartExecutionMode !== 'auto' || !wsIsLeader || !effectiveSmartTaskPrompt.trim()) return
    void runTask(
      effectiveSmartTaskPrompt,
      'smart',
      smartContextMode,
      effectiveAssistantModel,
      'chat',
      'auto',
      null,
      undefined,
      autoTrigger.text,
    ).then((success) => {
      if (success) removePendingSmartTrigger(autoTrigger.id)
    })
  }, [
    autoTrigger,
    effectiveAssistantModel,
    runTask,
    smartExecutionMode,
    smartContextMode,
    effectiveSmartTaskPrompt,
    removePendingSmartTrigger,
    wsIsLeader,
  ])

  useEffect(() => {
    if (transcriptions.length === 0) {
      previousPartialRef.current = ''
      lastPreviewPrefixRef.current = ''
    }
  }, [transcriptions.length])

  useEffect(() => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current)
      previewTimerRef.current = null
    }
    const current = interviewerPartial.trim()
    if (!current) {
      previousPartialRef.current = ''
      lastPreviewPrefixRef.current = ''
      return
    }
    const previous = previousPartialRef.current
    previousPartialRef.current = current
    const stablePrefix = previous ? commonPrefix(previous, current) : ''
    if (
      !baseAutoRun
      || !previewEnabled
      || !wsIsLeader
      || !basePrompt.trim()
      || stablePrefix.length < previewMinChars
      || stablePrefix === lastPreviewPrefixRef.current
    ) {
      return
    }
    const addedChars = stablePrefix.startsWith(lastPreviewPrefixRef.current)
      ? stablePrefix.length - lastPreviewPrefixRef.current.length
      : stablePrefix.length
    if (addedChars < previewMinChars) return
    const elapsed = Date.now() - lastPreviewAtRef.current
    const delay = Math.max(0, previewIntervalSec * 1000 - elapsed)
    previewTimerRef.current = setTimeout(() => {
      previewTimerRef.current = null
      if (!interviewerPartial.trim().startsWith(stablePrefix)) return
      lastPreviewAtRef.current = Date.now()
      lastPreviewPrefixRef.current = stablePrefix
      void runTask(
        basePrompt,
        'base',
        'latest',
        baseModelIndex,
        translationProvider,
        translationTarget,
        transcriptions.length,
        stablePrefix,
        stablePrefix,
      )
    }, delay)
    return () => {
      if (previewTimerRef.current) {
        clearTimeout(previewTimerRef.current)
        previewTimerRef.current = null
      }
    }
  }, [
    baseAutoRun,
    baseModelIndex,
    basePrompt,
    interviewerPartial,
    previewEnabled,
    previewIntervalSec,
    previewMinChars,
    runTask,
    transcriptions.length,
    translationProvider,
    translationTarget,
    wsIsLeader,
  ])

  const rightTasks = useMemo(() => {
    const customTasks = tasks
      .filter((task) => task.lane !== 'base')
      .map((task) => ({
        id: task.id,
        lane: task.lane,
        instruction: task.instruction,
        contextPreview: task.contextPreview,
        output: task.output,
        think: task.think,
        status: task.status,
        error: task.error,
        createdAt: task.createdAt,
      }))
    const answerTasks = interviewQaPairs.map((qa) => ({
      id: `answer-${qa.id}`,
      lane: 'interview' as const,
      instruction: qa.question,
      contextPreview: '',
      output: qa.answer,
      think: qa.thinkContent,
      status: qa.status ?? (
        interviewStreamingIds.includes(qa.id) ? 'streaming' as const : 'done' as const
      ),
      error: qa.errorMessage,
      createdAt: qa.timestamp * 1000,
    }))
    return [...customTasks, ...answerTasks].sort((left, right) => left.createdAt - right.createdAt)
  }, [interviewQaPairs, interviewStreamingIds, tasks])
  const rightTaskSignature = rightTasks
    .map((task) => `${task.id}:${task.status}:${task.output.length}`)
    .join('|')

  const scrollOutputToLatest = useCallback((behavior: ScrollBehavior = 'auto') => {
    const el = outputScrollRef.current
    if (!el) return
    outputProgrammaticScrollRef.current = true
    el.scrollTo({ top: el.scrollHeight, behavior })
    outputAutoFollowRef.current = true
    setShowOutputJump(false)
    requestAnimationFrame(() => {
      outputProgrammaticScrollRef.current = false
    })
  }, [])

  const handleOutputScroll = useCallback(() => {
    const el = outputScrollRef.current
    if (!el || outputProgrammaticScrollRef.current) return
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 32
    outputAutoFollowRef.current = nearBottom
    setShowOutputJump(!nearBottom && rightTasks.length > 0)
  }, [rightTasks.length])

  useEffect(() => {
    if (!outputAutoFollowRef.current) return
    requestAnimationFrame(() => scrollOutputToLatest())
  }, [rightTaskSignature, scrollOutputToLatest])

  useEffect(() => {
    const el = outputScrollRef.current
    if (!el) return
    el.addEventListener('scroll', handleOutputScroll, { passive: true })
    return () => el.removeEventListener('scroll', handleOutputScroll)
  }, [handleOutputScroll])

  useEffect(() => {
    const previous = previousRightTaskCountRef.current
    previousRightTaskCountRef.current = rightTasks.length
    if (previous === 0 && rightTasks.length > 0) {
      setSettingsOpen(false)
      outputAutoFollowRef.current = true
    }
  }, [rightTasks.length])

  useEffect(() => {
    if (translationProvider !== 'local_translation') return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | null = null
    const refresh = async () => {
      try {
        const status = await api.localTranslationStatus()
        if (cancelled) return
        setLocalTranslation(status)
        if (status.downloading || status.loading) {
          timer = setTimeout(refresh, 1500)
        }
      } catch (error) {
        if (!cancelled) {
          setLocalTranslation({
            installed: false,
            downloading: false,
            loading: false,
            error: getErrorMessage(error),
          })
        }
      }
    }
    void refresh()
    return () => {
      cancelled = true
      if (timer) clearTimeout(timer)
    }
  }, [translationProvider])

  useEffect(() => {
    if (!settingsOpen || promptDefaults) return
    void api.promptDefaults()
      .then((defaults) => setPromptDefaults(defaults))
      .catch(() => {})
  }, [promptDefaults, settingsOpen])

  const downloadLocalModels = async () => {
    try {
      await api.downloadLocalTranslation()
      const status = await api.localTranslationStatus()
      setLocalTranslation(status)
    } catch (error) {
      setSubmitError(getErrorMessage(error))
    }
  }

  const baseContext = transcriptions[transcriptions.length - 1] || ''
  const smartContext = buildContext(smartContextMode).trim()
  const activePromptValue = answerProfile === 'interview'
    ? interviewPromptOverride || promptDefaults?.interview || ''
    : answerProfile === 'exam'
      ? examPromptOverride || promptDefaults?.exam || ''
      : answerProfile === 'meeting'
        ? meetingPrompt
        : smartPrompt
  const activePromptDefault = promptDefaults?.[answerProfile] ?? ''
  const updateActivePrompt = (value: string) => {
    if (answerProfile === 'interview') setInterviewPromptOverride(value)
    else if (answerProfile === 'exam') setExamPromptOverride(value)
    else if (answerProfile === 'meeting') setMeetingPrompt(value)
    else setSmartPrompt(value)
  }
  const restoreActivePrompt = () => {
    if (answerProfile === 'interview') setInterviewPromptOverride('')
    else if (answerProfile === 'exam') setExamPromptOverride('')
    else if (answerProfile === 'meeting') setMeetingPrompt(promptDefaults?.meeting || DEFAULT_MEETING_TASK_PROMPT)
    else setSmartPrompt(DEFAULT_CUSTOM_TASK_PROMPT)
  }
  const customizeCurrentStrategy = () => {
    setSmartPrompt(activePromptValue || DEFAULT_CUSTOM_TASK_PROMPT)
    setAnswerProfile('custom')
  }

  return (
    <div ref={rootRef} className="relative flex h-full min-h-0 min-w-0 flex-col [overflow-wrap:anywhere]">
      <div className="ia-console-topbar flex items-center gap-2.5 px-3.5 py-3">
        <Sparkles className="h-4 w-4 text-accent-blue" />
        <div className="min-w-[170px] flex-1">
          <p className="whitespace-nowrap text-sm font-semibold text-text-primary">统一实时工作台</p>
        </div>
        <select
          value={smartExecutionMode}
          onChange={(event) => setSmartExecutionMode(event.target.value as 'auto' | 'confirm' | 'off')}
          aria-label="智能回答模式"
          title="任务进行中也可以随时切换"
          className="ia-field ia-smart-mode-select h-9 flex-shrink-0 px-2.5 text-xs font-medium"
        >
          <option value="auto">智能自动</option>
          <option value="confirm">先询问</option>
          <option value="off">智能关闭</option>
        </select>
        <button
          type="button"
          onClick={() => setSettingsOpen((open) => !open)}
          className="inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border-subtle/80 bg-bg-secondary px-2.5 py-2 text-xs text-text-secondary hover:border-accent-blue/40 hover:text-accent-blue"
          aria-expanded={settingsOpen}
        >
          <Settings2 className="h-3.5 w-3.5" />
          任务设置
        </button>
      </div>

      {settingsOpen && <section
        aria-label="任务设置"
        className="ia-task-settings-scroll flex min-h-0 flex-1 flex-col overflow-hidden border-t border-border-subtle/70 bg-bg-primary"
      >
        <div className="grid grid-cols-3 gap-2 border-b border-border-subtle/60 bg-bg-secondary/45 p-3">
          {([
            ['strategy', '回答策略'],
            ['resident', '常驻任务'],
            ['smart', '智能回答'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSettingsTab(key)}
              className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                settingsTab === key
                  ? 'bg-accent-blue text-white shadow-sm'
                  : 'text-text-secondary hover:bg-bg-tertiary hover:text-text-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        {settingsTab === 'strategy' && <details className="rounded-xl border border-border-subtle/60 bg-bg-secondary/40 px-3 py-2">
        <summary className="cursor-pointer text-xs font-medium text-text-secondary">常用组合</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setBasePrompt(BASE_DEFAULT_PROMPT)
              setSmartPrompt(SMART_DEFAULT_PROMPT)
              setMeetingPrompt(DEFAULT_MEETING_TASK_PROMPT)
              setBaseAutoRun(true)
              setSmartExecutionMode('auto')
            }}
            className="prompt-pill rounded-full px-3 py-1.5 text-xs font-medium"
          >
            <Languages className="mr-1 inline h-3 w-3" />
            翻译 + 问题回答
          </button>
          <button
            type="button"
            onClick={() => {
              setBasePrompt(BASE_DEFAULT_PROMPT)
              setBaseAutoRun(true)
              setSmartExecutionMode('off')
            }}
            className="prompt-pill rounded-full px-3 py-1.5 text-xs"
          >
            只自动翻译
          </button>
          <button
            type="button"
            onClick={() => {
              setMeetingPrompt(DEFAULT_MEETING_TASK_PROMPT)
              setSmartPrompt(SMART_DEFAULT_PROMPT)
              setSmartExecutionMode('auto')
              setBaseAutoRun(false)
            }}
            className="prompt-pill rounded-full px-3 py-1.5 text-xs"
          >
            只回答问题
          </button>
        </div></details>}

        {settingsTab === 'strategy' && <section className="ia-task-section space-y-3 p-3.5">
          <div>
            <p className="text-xs font-semibold text-text-primary">回答策略</p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([
              { key: 'interview' as const, label: '面试回答' },
              { key: 'meeting' as const, label: '会议助手' },
              { key: 'exam' as const, label: '题目解答' },
              { key: 'custom' as const, label: '完全自定义' },
            ]).map((profile) => (
              <button
                key={profile.key}
                type="button"
                onClick={() => setAnswerProfile(profile.key)}
                className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  answerProfile === profile.key
                    ? 'border-accent-blue bg-accent-blue/10 text-accent-blue'
                    : 'border-border-subtle bg-bg-secondary/55 text-text-secondary hover:border-accent-blue/35'
                }`}
              >
                <span className="block text-xs font-semibold">{profile.label}</span>
              </button>
            ))}
          </div>
          {answerProfile === 'custom' ? <div>
            <p className="mb-1.5 text-xs font-semibold text-text-secondary">回答上下文</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {([
                ['resume', '当前简历'],
                ['jobDescription', '岗位 JD'],
                ['knowledgeBase', '本地知识库'],
                ['previousAnswers', '上一轮问答'],
                ['candidateAnswers', '本人发言'],
              ] as const).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 rounded-lg border border-border-subtle/60 bg-bg-secondary/45 px-2.5 py-2 text-xs text-text-secondary"
                >
                  <input
                    type="checkbox"
                    checked={contextOptions[key]}
                    disabled={false}
                    onChange={(event) => {
                      setContextOption(key, event.target.checked)
                    }}
                    className="h-3.5 w-3.5 rounded border-border-strong bg-bg-primary text-accent-blue"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div> : <div className="rounded-xl border border-accent-blue/25 bg-accent-blue/8 p-3">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-accent-blue/15 px-2 py-0.5 text-[10px] font-semibold text-accent-blue">
                固定预设
              </span>
              <p className="text-xs font-semibold text-text-primary">
                {answerProfile === 'interview' ? '面试回答' : answerProfile === 'meeting' ? '会议助手' : '题目解答'}
              </p>
            </div>
          </div>}
          <div className="space-y-2.5 border-t border-border-subtle/60 pt-3">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-text-secondary">回答策略提示词</p>
              </div>
              {answerProfile === 'custom' ? (
                <button
                  type="button"
                  onClick={restoreActivePrompt}
                  className="text-[10px] text-accent-blue hover:underline"
                >
                  恢复默认
                </button>
              ) : (
                <button
                  type="button"
                  onClick={customizeCurrentStrategy}
                  className="text-[10px] text-accent-blue hover:underline"
                >
                  复制并转为自定义
                </button>
              )}
            </div>
            <textarea
              value={activePromptValue}
              onChange={(event) => updateActivePrompt(event.target.value)}
              readOnly={answerProfile !== 'custom'}
              rows={answerProfile === 'custom' ? 4 : 2}
              style={{ minHeight: answerProfile === 'custom' ? 150 : 110 }}
              aria-label="回答策略提示词"
              className="ia-field w-full resize-y px-3 py-2.5 text-sm leading-relaxed read-only:cursor-default read-only:opacity-80"
            />
            {answerProfile === 'custom' && (
              <div className="flex flex-wrap gap-1.5">
                {SMART_PROMPT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => updateActivePrompt(preset.prompt)}
                    title={preset.prompt}
                    className="prompt-pill rounded-full px-2.5 py-1 text-[10px] font-medium"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
            {activePromptDefault && (
              <details className="rounded-lg border border-border-subtle/60 bg-bg-secondary/45 px-2.5 py-2 text-[10px] text-text-secondary">
                <summary className="cursor-pointer font-semibold">查看系统内置默认提示词</summary>
                <pre className="mt-2 max-h-48 overflow-y-auto whitespace-pre-wrap font-sans leading-relaxed">
                  {activePromptDefault}
                </pre>
              </details>
            )}
          </div>
        </section>}

        {settingsTab === 'resident' && <section className="ia-task-section space-y-2.5 p-3.5">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-accent-green/35 bg-accent-green/15 px-2.5 py-1 text-[10px] font-semibold text-accent-green">常驻</span>
            <p className="min-w-0 flex-1 text-xs font-semibold text-text-primary">每段最终转写都执行</p>
            <label className="flex items-center gap-1.5 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={baseAutoRun}
                onChange={(event) => setBaseAutoRun(event.target.checked)}
                className="h-4 w-4 rounded border-border-strong bg-bg-primary text-accent-blue"
              />
              自动
            </label>
          </div>
          <textarea
            value={basePrompt}
            onChange={(event) => setBasePrompt(event.target.value)}
            rows={3}
            disabled={translationProvider === 'local_translation'}
            style={{ minHeight: 120 }}
            aria-label="常驻任务提示词"
            className="ia-field min-h-[120px] w-full resize-y px-3 py-2.5 text-sm leading-relaxed disabled:cursor-not-allowed disabled:opacity-65"
          />
          {translationProvider === 'chat' && (
            <div className="flex flex-wrap gap-1.5">
              {BASE_PROMPT_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setBasePrompt(preset.prompt)}
                  title={preset.prompt}
                  className="prompt-pill rounded-full px-2.5 py-1 text-[10px] font-medium"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}
          {translationProvider === 'local_translation' && (
            <p className="text-[11px] leading-relaxed text-text-secondary">
              本地免费翻译使用内置中英双向翻译模型，不使用上方提示词和云端 Token。
            </p>
          )}
          <div className="mt-2 grid grid-cols-2 items-center gap-2">
            <select
              value={translationProvider}
              onChange={(event) => setTranslationProvider(
                event.target.value as 'chat' | 'local_translation',
              )}
              className="ia-field h-8 px-2.5 text-xs"
              aria-label="常驻翻译引擎"
            >
              <option value="chat">云端/兼容模型翻译</option>
              <option value="local_translation">本地免费翻译</option>
            </select>
            <div
              className="ia-field flex h-8 items-center px-2.5 text-xs text-text-secondary"
              title="常驻任务始终只处理与结果关联的当前转写段"
            >
              当前转写段
            </div>
            {translationProvider === 'chat' ? (
              <select
                value={baseModelIndex ?? -1}
                onChange={(event) => {
                  const value = Number(event.target.value)
                  setBaseModelIndex(value >= 0 ? value : null)
                }}
                className="ia-field h-8 px-2.5 text-xs"
                aria-label="翻译模型"
                title="常驻翻译单独使用的模型"
              >
                <option value={-1}>当前答题模型</option>
                {(config?.models ?? []).map((model, index) => (
                  <option key={`${model.name}-${index}`} value={index}>
                    {model.name}{model.enabled === false ? '（停用）' : ''}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={translationTarget}
                onChange={(event) => setTranslationTarget(
                  event.target.value as 'auto' | 'zh' | 'en',
                )}
                className="ia-field h-8 px-2.5 text-xs"
                aria-label="本地翻译目标语言"
              >
                <option value="auto">自动判断方向</option>
                <option value="zh">翻译成中文</option>
                <option value="en">翻译成英文</option>
              </select>
            )}
            <button
              type="button"
              disabled={submittingLane !== null || !basePrompt.trim() || !baseContext}
              onClick={() => void runTask(
                basePrompt,
                'base',
                'latest',
                baseModelIndex,
                translationProvider,
                translationTarget,
                transcriptions.length > 0 ? transcriptions.length - 1 : null,
                baseContext,
                baseContext,
              )}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent-green/45 bg-accent-green/10 px-3 text-xs font-medium text-accent-green disabled:opacity-45"
            >
              {submittingLane === 'base' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
              执行
            </button>
          </div>
          <label className="flex items-center gap-2 rounded-lg border border-border-subtle/60 bg-bg-secondary/50 px-2.5 py-2 text-xs text-text-secondary">
            <input
              type="checkbox"
              checked={previewEnabled}
              onChange={(event) => setPreviewEnabled(event.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded border-border-strong bg-bg-primary text-accent-blue"
            />
            <span>稳定前缀实时预览</span>
          </label>
          {previewEnabled && (
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-text-secondary">
                最小间隔
                <select
                  value={previewIntervalSec}
                  onChange={(event) => setPreviewIntervalSec(Number(event.target.value) as 2 | 3)}
                  className="ia-field mt-1 h-8 px-2.5 text-xs"
                >
                  <option value={2}>2 秒</option>
                  <option value={3}>3 秒</option>
                </select>
              </label>
              <label className="text-xs text-text-secondary">
                最少新增
                <select
                  value={previewMinChars}
                  onChange={(event) => setPreviewMinChars(Number(event.target.value) as 8 | 12 | 20)}
                  className="ia-field mt-1 h-8 px-2.5 text-xs"
                >
                  <option value={8}>8 字符</option>
                  <option value={12}>12 字符</option>
                  <option value={20}>20 字符</option>
                </select>
              </label>
            </div>
          )}
          {translationProvider === 'local_translation' && (
            <div className="flex items-center gap-2 rounded-lg border border-border-subtle/65 bg-bg-secondary/55 px-2.5 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium text-text-primary">
                  {localTranslation?.installed
                    ? '本地翻译模型已下载'
                    : localTranslation?.downloading
                      ? '正在下载本地翻译模型…'
                      : localTranslation?.loading
                        ? '正在加载本地翻译模型…'
                        : '尚未下载本地翻译模型'}
                </p>
                {localTranslation?.error && (
                  <p className="mt-0.5 truncate text-xs text-accent-red">{localTranslation.error}</p>
                )}
              </div>
              {!localTranslation?.installed && (
                <button
                  type="button"
                  disabled={Boolean(localTranslation?.downloading)}
                  onClick={() => void downloadLocalModels()}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent-green/45 bg-accent-green/10 px-2.5 text-[11px] text-accent-green disabled:opacity-45"
                >
                  {localTranslation?.downloading
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <Download className="h-3.5 w-3.5" />}
                  下载模型
                </button>
              )}
            </div>
          )}
        </section>}

        {settingsTab === 'smart' && <section className="ia-task-section space-y-2.5 p-3.5">
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-accent-amber/40 bg-accent-amber/15 px-2.5 py-1 text-[10px] font-semibold text-accent-amber">智能</span>
            <p className="min-w-0 flex-1 whitespace-nowrap text-xs font-semibold text-text-primary">检测到问题或请求时执行</p>
            <div className="flex-1" />
            <select
              value={smartExecutionMode}
              onChange={(event) => setSmartExecutionMode(event.target.value as 'auto' | 'confirm' | 'off')}
              aria-label="智能回答执行模式"
              className="ia-field ia-smart-mode-select h-8 flex-shrink-0 px-2 text-xs"
            >
              <option value="auto">自动执行</option>
              <option value="confirm">先询问</option>
              <option value="off">关闭</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setSmartPromptMode('profile')}
              className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                smartPromptMode === 'profile'
                  ? 'border-accent-blue bg-accent-blue/10 text-accent-blue'
                  : 'border-border-subtle bg-bg-secondary/55 text-text-secondary'
              }`}
            >
              跟随回答策略
            </button>
            <button
              type="button"
              onClick={() => setSmartPromptMode('custom')}
              className={`rounded-lg border px-2.5 py-2 text-xs font-medium ${
                smartPromptMode === 'custom'
                  ? 'border-accent-amber bg-accent-amber/10 text-accent-amber'
                  : 'border-border-subtle bg-bg-secondary/55 text-text-secondary'
              }`}
            >
              智能回答专用
            </button>
          </div>
          <textarea
            value={smartPromptMode === 'custom' ? smartTaskPrompt : profileStrategyPrompt}
            onChange={(event) => setSmartTaskPrompt(event.target.value)}
            readOnly={smartPromptMode !== 'custom'}
            rows={5}
            style={{ minHeight: 130 }}
            aria-label="智能回答提示词"
            className="ia-field min-h-[130px] w-full resize-y px-3 py-2.5 text-sm leading-relaxed read-only:opacity-75"
          />
          <div className="mt-2 grid grid-cols-[minmax(110px,1fr)_minmax(120px,1.2fr)_auto] items-center gap-2">
            <select
              value={smartContextMode}
              onChange={(event) => setSmartContextMode(event.target.value as CustomContextMode)}
              className="ia-field h-8 flex-1 px-2.5 text-xs"
              aria-label="问题时任务上下文"
            >
              <option value="latest">当前问题</option>
              <option value="session">整场上下文</option>
            </select>
            <select
              value={effectiveAssistantModel ?? -1}
              onChange={(event) => {
                const value = Number(event.target.value)
                setAssistantModelIndex(value >= 0 ? value : null)
              }}
              className="ia-field h-8 px-2.5 text-xs"
              aria-label="智能回答模型"
              title="智能回答和底部临时任务使用的模型"
            >
              <option value={-1}>跟随常驻模型</option>
              {(config?.models ?? []).map((model, index) => (
                <option key={`${model.name}-${index}`} value={index}>
                  {model.name}{model.enabled === false ? '（停用）' : ''}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={submittingLane !== null || !effectiveSmartTaskPrompt.trim() || !smartContext}
              onClick={() => void runTask(effectiveSmartTaskPrompt, 'smart', smartContextMode)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-accent-amber/45 bg-accent-amber/10 px-3 text-xs font-medium text-accent-amber disabled:opacity-45"
            >
              {submittingLane === 'smart' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
              执行
            </button>
          </div>
        </section>}

        {submitError && <p className="text-[11px] text-accent-red">{submitError}</p>}
        </div>
      </section>}

      {!settingsOpen && <>
      <div
        ref={outputScrollRef}
        onScroll={handleOutputScroll}
        className="min-h-0 flex-1 overflow-y-auto bg-bg-primary/25 p-3.5 space-y-3"
      >
        {pendingSmartTriggers.length > 0 && (
          <section className="space-y-2 rounded-xl border border-accent-amber/35 bg-accent-amber/8 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-accent-amber">
              <Sparkles className="h-3.5 w-3.5" />
              待确认的智能任务 · {pendingSmartTriggers.length}
            </div>
            {pendingSmartTriggers.map((trigger) => (
              <article key={trigger.id} className="rounded-lg border border-border-subtle/60 bg-bg-secondary/75 p-2.5">
                <p className="text-sm leading-6 text-text-primary">{trigger.text}</p>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void executePendingSmartTrigger(trigger)}
                    disabled={submittingLane !== null}
                    className="rounded-lg border border-accent-amber/45 bg-accent-amber/10 px-2.5 py-1.5 text-[11px] font-semibold text-accent-amber disabled:opacity-45"
                  >
                    执行
                  </button>
                  <button
                    type="button"
                    onClick={() => removePendingSmartTrigger(trigger.id)}
                    className="rounded-lg px-2.5 py-1.5 text-[11px] text-text-muted hover:bg-bg-tertiary hover:text-text-primary"
                  >
                    忽略
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}
        {rightTasks.length > 0 && (
          <div className="sticky top-0 z-10 flex items-center gap-2 rounded-lg border border-border-subtle/65 bg-bg-secondary/95 px-3 py-2 text-xs font-semibold text-text-primary backdrop-blur">
            <Sparkles className="h-3.5 w-3.5 text-accent-amber" />
            智能回答
          </div>
        )}
        {rightTasks.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border-subtle/70 bg-bg-secondary">
              <Bot className="h-6 w-6 text-text-secondary" />
            </div>
            <div>
              <p className="text-sm font-semibold text-text-primary">日常翻译与问题回答互不干扰</p>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-text-secondary">
                左侧持续转写时，常驻任务按段执行；智能检测到问题时，再并行生成回复建议。
              </p>
            </div>
          </div>
        ) : (
          rightTasks.map((task) => (
            <article key={task.id} className="ia-task-result space-y-3 p-3.5">
              <div className="flex items-center gap-2.5">
                <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-xl border ${
                  task.lane === 'interview'
                    ? 'border-accent-blue/35 bg-accent-blue/10 text-accent-blue'
                    : task.lane === 'smart'
                    ? 'border-accent-amber/35 bg-accent-amber/10 text-accent-amber'
                    : 'border-accent-green/35 bg-accent-green/10 text-accent-green'
                }`}>
                  {task.lane === 'interview'
                    ? <Bot className="h-4 w-4" />
                    : task.lane === 'smart' ? <Sparkles className="h-4 w-4" /> : <Languages className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-semibold ${
                  task.lane === 'interview'
                    ? 'border border-accent-blue/35 bg-accent-blue/10 text-accent-blue'
                    : task.lane === 'smart'
                    ? 'border border-accent-amber/35 bg-accent-amber/10 text-accent-amber'
                    : 'border border-accent-green/35 bg-accent-green/10 text-accent-green'
                }`}>
                  {task.lane === 'interview'
                    ? '面试回答'
                    : task.lane === 'smart' ? '问题回答' : '临时任务'}
                </span>
                {task.status === 'streaming' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-accent-green">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    执行中
                  </span>
                )}
              </div>
                  <p className="text-sm font-medium leading-relaxed text-text-primary">
                    {compactQuestion(task.instruction)}
                  </p>
                </div>
              </div>
              {task.contextPreview && (
                <p className="line-clamp-2 rounded-lg border border-border-subtle/60 bg-bg-secondary/60 px-2.5 py-2 text-xs leading-relaxed text-text-secondary">
                  {task.contextPreview}
                </p>
              )}
              {task.think && (
                <details className="text-xs text-text-secondary">
                  <summary className="cursor-pointer">推理过程</summary>
                  <div className="mt-1.5 whitespace-pre-wrap rounded-lg border border-border-subtle/60 bg-bg-primary/60 p-2.5">{task.think}</div>
                </details>
              )}
              {task.error ? (
                <p className="rounded-lg border border-accent-red/35 bg-accent-red/10 px-2.5 py-2 text-xs text-accent-red">{task.error}</p>
              ) : task.output ? (
                <div className="border-l-2 border-accent-green/35 pl-3 text-sm leading-relaxed text-text-primary">
                  <Suspense fallback={<span className="text-xs text-text-muted">渲染中…</span>}>
                    <AnswerMarkdownContent answer={task.output} colorScheme={colorScheme} stream />
                  </Suspense>
                </div>
              ) : task.status === 'streaming' ? (
                <p className="text-xs text-text-secondary">正在等待模型输出…</p>
              ) : null}
            </article>
          ))
        )}
        <div ref={bottomRef} />
      </div>
      {showOutputJump && (
        <button
          type="button"
          onClick={() => scrollOutputToLatest('smooth')}
          className="absolute bottom-3 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-accent-blue/35 bg-bg-secondary/95 px-3 py-1.5 text-[11px] font-medium text-accent-blue shadow-lg backdrop-blur"
        >
          <ArrowDown className="h-3.5 w-3.5" />
          回到最新回答
        </button>
      )}
      </>}
    </div>
  )
}
