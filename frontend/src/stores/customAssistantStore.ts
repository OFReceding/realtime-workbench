import { create } from 'zustand'

const BASE_PROMPT_KEY = 'ia_custom_assistant_base_prompt'
const SMART_PROMPT_KEY = 'ia_custom_assistant_smart_prompt'
const SMART_TASK_PROMPT_KEY = 'ia_custom_assistant_smart_task_prompt'
const SMART_PROMPT_MODE_KEY = 'ia_custom_assistant_smart_prompt_mode'
const MEETING_PROMPT_KEY = 'ia_custom_assistant_meeting_prompt'
const INTERVIEW_PROMPT_OVERRIDE_KEY = 'ia_custom_assistant_interview_prompt_override'
const EXAM_PROMPT_OVERRIDE_KEY = 'ia_custom_assistant_exam_prompt_override'
const BASE_AUTO_RUN_KEY = 'ia_custom_assistant_base_auto_run'
const SMART_AUTO_RUN_KEY = 'ia_custom_assistant_smart_auto_run'
const SMART_EXECUTION_MODE_KEY = 'ia_custom_assistant_smart_execution_mode'
const SMART_PENDING_REMOVED_KEY = 'ia_custom_assistant_smart_pending_removed'
const BASE_CONTEXT_MODE_KEY = 'ia_custom_assistant_base_context_mode'
const SMART_CONTEXT_MODE_KEY = 'ia_custom_assistant_smart_context_mode'
const BASE_MODEL_INDEX_KEY = 'ia_custom_assistant_base_model_index'
const BASE_TRANSLATION_PROVIDER_KEY = 'ia_custom_assistant_translation_provider'
const BASE_TRANSLATION_TARGET_KEY = 'ia_custom_assistant_translation_target'
const ASSISTANT_MODEL_INDEX_KEY = 'ia_custom_assistant_task_model_index'
const PREVIEW_ENABLED_KEY = 'ia_custom_assistant_preview_enabled'
const PREVIEW_INTERVAL_KEY = 'ia_custom_assistant_preview_interval_sec'
const PREVIEW_MIN_CHARS_KEY = 'ia_custom_assistant_preview_min_chars'
const ANSWER_PROFILE_KEY = 'ia_unified_answer_profile'
const CONTEXT_RESUME_KEY = 'ia_unified_context_resume'
const CONTEXT_JD_KEY = 'ia_unified_context_job_description'
const CONTEXT_KB_KEY = 'ia_unified_context_knowledge_base'
const CONTEXT_PREVIOUS_KEY = 'ia_unified_context_previous_answers'
const CONTEXT_CANDIDATE_KEY = 'ia_unified_context_candidate_answers'
const VOICE_INTERVIEW_KEY = 'ia_unified_voice_interview'
const VOICE_MEETING_KEY = 'ia_unified_voice_meeting'
const VOICE_CUSTOM_KEY = 'ia_unified_voice_custom'
const VOICE_EXAM_KEY = 'ia_unified_voice_exam'
const MAX_BASE_TASKS = 200
const MAX_RIGHT_TASKS = 100
let _triggerSeq = 0

export type CustomContextMode = 'latest' | 'session'
export type CustomTaskLane = 'base' | 'smart' | 'manual'
export type CustomTaskStatus = 'streaming' | 'done' | 'error' | 'cancelled'
export type BaseTranslationProvider = 'chat' | 'local_translation'
export type TranslationTarget = 'auto' | 'zh' | 'en'
export type AnswerProfile = 'meeting' | 'interview' | 'custom' | 'exam'
export type SmartExecutionMode = 'auto' | 'confirm' | 'off'

export const DEFAULT_MEETING_TASK_PROMPT =
  '你是会议或答辩现场的口头回应助手。先判断对方是在确认、质疑、征求意见、追问细节，还是在推进结论。'
  + '直接接住对方上一句话，先给一句明确判断或回应，再用一到两句补充关键依据、影响、风险或下一步。'
  + '对方询问看法时，要有自己的立场和具体见解，可以提出一个关键问题或可执行建议。'
  + '默认只输出一种最适合现在说出口的回应，控制在 80 到 160 字。'
  + '只有用户明确要求多个选项时，才给多条。不要复述问题，不写客套开场，不编造事实，也不要把不确定的信息说成结论。'
export const DEFAULT_CUSTOM_TASK_PROMPT =
  '严格按用户要求处理当前问题和实时转写上下文。只输出需要的结果。'
export const DEFAULT_SMART_TASK_PROMPT = DEFAULT_MEETING_TASK_PROMPT

export interface AnswerContextOptions {
  resume: boolean
  jobDescription: boolean
  knowledgeBase: boolean
  previousAnswers: boolean
  candidateAnswers: boolean
}

export type VoiceEnabledByProfile = Record<AnswerProfile, boolean>

export interface CustomTaskItem {
  id: string
  instruction: string
  lane: CustomTaskLane
  output: string
  think: string
  status: CustomTaskStatus
  error?: string
  contextPreview: string
  anchorIndex: number | null
  sourceText: string
  createdAt: number
}

export interface SmartTrigger {
  id: number
  text: string
  kind: string
  at: number
}

interface CustomAssistantState {
  basePrompt: string
  smartPrompt: string
  smartTaskPrompt: string
  smartPromptMode: 'profile' | 'custom'
  meetingPrompt: string
  interviewPromptOverride: string
  examPromptOverride: string
  baseAutoRun: boolean
  smartAutoRun: boolean
  smartExecutionMode: SmartExecutionMode
  baseContextMode: CustomContextMode
  smartContextMode: CustomContextMode
  baseModelIndex: number | null
  assistantModelIndex: number | null
  previewEnabled: boolean
  previewIntervalSec: 2 | 3
  previewMinChars: 8 | 12 | 20
  translationProvider: BaseTranslationProvider
  translationTarget: TranslationTarget
  answerProfile: AnswerProfile
  contextOptions: AnswerContextOptions
  voiceEnabledByProfile: VoiceEnabledByProfile
  autoTrigger: SmartTrigger | null
  pendingSmartTriggers: SmartTrigger[]
  tasks: CustomTaskItem[]
  setBasePrompt: (prompt: string) => void
  setSmartPrompt: (prompt: string) => void
  setSmartTaskPrompt: (prompt: string) => void
  setSmartPromptMode: (mode: 'profile' | 'custom') => void
  setMeetingPrompt: (prompt: string) => void
  setInterviewPromptOverride: (prompt: string) => void
  setExamPromptOverride: (prompt: string) => void
  setBaseAutoRun: (autoRun: boolean) => void
  setSmartAutoRun: (autoRun: boolean) => void
  setSmartExecutionMode: (mode: SmartExecutionMode) => void
  setBaseContextMode: (mode: CustomContextMode) => void
  setSmartContextMode: (mode: CustomContextMode) => void
  setBaseModelIndex: (index: number | null) => void
  setAssistantModelIndex: (index: number | null) => void
  setPreviewEnabled: (enabled: boolean) => void
  setPreviewIntervalSec: (seconds: 2 | 3) => void
  setPreviewMinChars: (chars: 8 | 12 | 20) => void
  setTranslationProvider: (provider: BaseTranslationProvider) => void
  setTranslationTarget: (target: TranslationTarget) => void
  setAnswerProfile: (profile: AnswerProfile) => void
  setContextOption: (key: keyof AnswerContextOptions, enabled: boolean) => void
  setVoiceEnabled: (profile: AnswerProfile, enabled: boolean) => void
  receiveTrigger: (text: string, kind: string) => void
  clearAutoTrigger: () => void
  removePendingSmartTrigger: (id: number) => void
  clearPendingSmartTriggers: () => void
  beginTask: (
    id: string,
    instruction: string,
    lane: CustomTaskLane,
    contextPreview: string,
    anchorIndex?: number | null,
    sourceText?: string,
  ) => void
  appendChunk: (id: string, chunk: string) => void
  appendThink: (id: string, chunk: string) => void
  finishTask: (id: string, text: string, think: string) => void
  failTask: (id: string, message: string) => void
  cancelTask: (id: string) => void
  clearTasks: () => void
}

function readString(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

function readBoolean(key: string, fallback: boolean): boolean {
  try {
    const value = localStorage.getItem(key)
    if (value === '1') return true
    if (value === '0') return false
  } catch {
    /* ignore */
  }
  return fallback
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* ignore */
  }
}

function readContextMode(key: string, fallback: CustomContextMode): CustomContextMode {
  return readString(key, fallback) === 'session' ? 'session' : 'latest'
}

function readSmartExecutionMode(): SmartExecutionMode {
  const saved = readString(SMART_EXECUTION_MODE_KEY, '')
  if (saved === 'confirm' || saved === 'off' || saved === 'auto') return saved
  return readBoolean(SMART_AUTO_RUN_KEY, true) ? 'auto' : 'off'
}

function readModelIndex(key: string): number | null {
  const raw = readString(key, '')
  if (!raw) return null
  const parsed = Number(raw)
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null
}

function readTranslationProvider(): BaseTranslationProvider {
  return readString(BASE_TRANSLATION_PROVIDER_KEY, 'chat') === 'local_translation'
    ? 'local_translation'
    : 'chat'
}

function readTranslationTarget(): TranslationTarget {
  const value = readString(BASE_TRANSLATION_TARGET_KEY, 'auto')
  return value === 'zh' || value === 'en' ? value : 'auto'
}

function readPreviewInterval(): 2 | 3 {
  return readString(PREVIEW_INTERVAL_KEY, '2') === '3' ? 3 : 2
}

function readPreviewMinChars(): 8 | 12 | 20 {
  const value = Number(readString(PREVIEW_MIN_CHARS_KEY, '12'))
  return value === 8 || value === 20 ? value : 12
}

function readAnswerProfile(): AnswerProfile {
  const value = readString(ANSWER_PROFILE_KEY, 'meeting')
  return value === 'interview' || value === 'custom' || value === 'exam' ? value : 'meeting'
}

function readMeetingPrompt(): string {
  return DEFAULT_MEETING_TASK_PROMPT
}

function defaultContextForProfile(profile: AnswerProfile): AnswerContextOptions {
  if (profile === 'interview') {
    return {
      resume: true,
      jobDescription: true,
      knowledgeBase: true,
      previousAnswers: true,
      candidateAnswers: true,
    }
  }
  if (profile === 'exam') {
    return {
      resume: false,
      jobDescription: false,
      knowledgeBase: true,
      previousAnswers: false,
      candidateAnswers: false,
    }
  }
  if (profile === 'meeting') {
    return {
      resume: false,
      jobDescription: false,
      knowledgeBase: true,
      previousAnswers: false,
      candidateAnswers: true,
    }
  }
  return readSavedContextOptions()
}

function readSavedContextOptions(): AnswerContextOptions {
  return {
    resume: readBoolean(CONTEXT_RESUME_KEY, false),
    jobDescription: readBoolean(CONTEXT_JD_KEY, false),
    knowledgeBase: readBoolean(CONTEXT_KB_KEY, true),
    previousAnswers: readBoolean(CONTEXT_PREVIOUS_KEY, false),
    candidateAnswers: readBoolean(CONTEXT_CANDIDATE_KEY, true),
  }
}

function readContextOptions(profile: AnswerProfile): AnswerContextOptions {
  return defaultContextForProfile(profile)
}

function readVoiceEnabledByProfile(): VoiceEnabledByProfile {
  return {
    interview: true,
    meeting: true,
    custom: readBoolean(VOICE_CUSTOM_KEY, true),
    exam: false,
  }
}

function takeTasks(tasks: CustomTaskItem[]) {
  const baseTasks = tasks.filter((task) => task.lane === 'base').slice(-MAX_BASE_TASKS)
  const rightTasks = tasks.filter((task) => task.lane !== 'base').slice(-MAX_RIGHT_TASKS)
  const retained = new Set([...baseTasks, ...rightTasks])
  return tasks.filter((task) => retained.has(task))
}

const initialAnswerProfile = readAnswerProfile()

export const useCustomAssistantStore = create<CustomAssistantState>((set) => ({
  basePrompt: readString(
    BASE_PROMPT_KEY,
    '把最新一段内容翻译成中文。只输出译文，保留人名、产品名和技术术语。',
  ),
  smartPrompt: readString(
    SMART_PROMPT_KEY,
    DEFAULT_CUSTOM_TASK_PROMPT,
  ),
  smartTaskPrompt: readString(SMART_TASK_PROMPT_KEY, DEFAULT_SMART_TASK_PROMPT),
  smartPromptMode: readString(SMART_PROMPT_MODE_KEY, 'profile') === 'custom' ? 'custom' : 'profile',
  meetingPrompt: readMeetingPrompt(),
  interviewPromptOverride: readString(INTERVIEW_PROMPT_OVERRIDE_KEY, ''),
  examPromptOverride: readString(EXAM_PROMPT_OVERRIDE_KEY, ''),
  baseAutoRun: readBoolean(BASE_AUTO_RUN_KEY, true),
  smartAutoRun: readBoolean(SMART_AUTO_RUN_KEY, true),
  smartExecutionMode: readSmartExecutionMode(),
  baseContextMode: readContextMode(BASE_CONTEXT_MODE_KEY, 'latest'),
  smartContextMode: readContextMode(SMART_CONTEXT_MODE_KEY, 'session'),
  baseModelIndex: readModelIndex(BASE_MODEL_INDEX_KEY),
  assistantModelIndex: readModelIndex(ASSISTANT_MODEL_INDEX_KEY),
  previewEnabled: readBoolean(PREVIEW_ENABLED_KEY, false),
  previewIntervalSec: readPreviewInterval(),
  previewMinChars: readPreviewMinChars(),
  translationProvider: readTranslationProvider(),
  translationTarget: readTranslationTarget(),
  answerProfile: initialAnswerProfile,
  contextOptions: readContextOptions(initialAnswerProfile),
  voiceEnabledByProfile: readVoiceEnabledByProfile(),
  autoTrigger: null,
  pendingSmartTriggers: [],
  tasks: [],

  setBasePrompt: (basePrompt) => {
    writeStorage(BASE_PROMPT_KEY, basePrompt)
    set({ basePrompt })
  },
  setSmartPrompt: (smartPrompt) => {
    writeStorage(SMART_PROMPT_KEY, smartPrompt)
    set({ smartPrompt })
  },
  setSmartTaskPrompt: (smartTaskPrompt) => {
    writeStorage(SMART_TASK_PROMPT_KEY, smartTaskPrompt)
    set({ smartTaskPrompt })
  },
  setSmartPromptMode: (smartPromptMode) => {
    writeStorage(SMART_PROMPT_MODE_KEY, smartPromptMode)
    set({ smartPromptMode })
  },
  setMeetingPrompt: (meetingPrompt) => {
    writeStorage(MEETING_PROMPT_KEY, meetingPrompt)
    set({ meetingPrompt })
  },
  setInterviewPromptOverride: (interviewPromptOverride) => {
    writeStorage(INTERVIEW_PROMPT_OVERRIDE_KEY, interviewPromptOverride)
    set({ interviewPromptOverride })
  },
  setExamPromptOverride: (examPromptOverride) => {
    writeStorage(EXAM_PROMPT_OVERRIDE_KEY, examPromptOverride)
    set({ examPromptOverride })
  },
  setBaseAutoRun: (baseAutoRun) => {
    writeStorage(BASE_AUTO_RUN_KEY, baseAutoRun ? '1' : '0')
    set({ baseAutoRun })
  },
  setSmartAutoRun: (smartAutoRun) => {
    writeStorage(SMART_AUTO_RUN_KEY, smartAutoRun ? '1' : '0')
    const smartExecutionMode: SmartExecutionMode = smartAutoRun ? 'auto' : 'off'
    writeStorage(SMART_EXECUTION_MODE_KEY, smartExecutionMode)
    set({ smartAutoRun, smartExecutionMode })
  },
  setSmartExecutionMode: (smartExecutionMode) => {
    writeStorage(SMART_EXECUTION_MODE_KEY, smartExecutionMode)
    writeStorage(SMART_AUTO_RUN_KEY, smartExecutionMode === 'auto' ? '1' : '0')
    set({ smartExecutionMode, smartAutoRun: smartExecutionMode === 'auto' })
  },
  setBaseContextMode: (baseContextMode) => {
    writeStorage(BASE_CONTEXT_MODE_KEY, baseContextMode)
    set({ baseContextMode })
  },
  setSmartContextMode: (smartContextMode) => {
    writeStorage(SMART_CONTEXT_MODE_KEY, smartContextMode)
    set({ smartContextMode })
  },
  setBaseModelIndex: (baseModelIndex) => {
    writeStorage(BASE_MODEL_INDEX_KEY, baseModelIndex == null ? '' : String(baseModelIndex))
    set({ baseModelIndex })
  },
  setAssistantModelIndex: (assistantModelIndex) => {
    writeStorage(ASSISTANT_MODEL_INDEX_KEY, assistantModelIndex == null ? '' : String(assistantModelIndex))
    set({ assistantModelIndex })
  },
  setPreviewEnabled: (previewEnabled) => {
    writeStorage(PREVIEW_ENABLED_KEY, previewEnabled ? '1' : '0')
    set({ previewEnabled })
  },
  setPreviewIntervalSec: (previewIntervalSec) => {
    writeStorage(PREVIEW_INTERVAL_KEY, String(previewIntervalSec))
    set({ previewIntervalSec })
  },
  setPreviewMinChars: (previewMinChars) => {
    writeStorage(PREVIEW_MIN_CHARS_KEY, String(previewMinChars))
    set({ previewMinChars })
  },
  setTranslationProvider: (translationProvider) => {
    writeStorage(BASE_TRANSLATION_PROVIDER_KEY, translationProvider)
    set({ translationProvider })
  },
  setTranslationTarget: (translationTarget) => {
    writeStorage(BASE_TRANSLATION_TARGET_KEY, translationTarget)
    set({ translationTarget })
  },
  setAnswerProfile: (answerProfile) => {
    const contextOptions = defaultContextForProfile(answerProfile)
    const presetVoice = answerProfile === 'interview' || answerProfile === 'meeting'
      ? true
      : answerProfile === 'exam'
        ? false
        : readBoolean(VOICE_CUSTOM_KEY, true)
    set((state) => ({
      answerProfile,
      contextOptions,
      voiceEnabledByProfile: {
        ...state.voiceEnabledByProfile,
        [answerProfile]: presetVoice,
      },
    }))
  },
  setContextOption: (key, enabled) => {
    const storageKeys: Record<keyof AnswerContextOptions, string> = {
      resume: CONTEXT_RESUME_KEY,
      jobDescription: CONTEXT_JD_KEY,
      knowledgeBase: CONTEXT_KB_KEY,
      previousAnswers: CONTEXT_PREVIOUS_KEY,
      candidateAnswers: CONTEXT_CANDIDATE_KEY,
    }
    set((state) => ({
      answerProfile: 'custom',
      contextOptions: { ...state.contextOptions, [key]: enabled },
    }))
    writeStorage(storageKeys[key], enabled ? '1' : '0')
  },
  setVoiceEnabled: (profile, enabled) => {
    const storageKeys: Record<AnswerProfile, string> = {
      interview: VOICE_INTERVIEW_KEY,
      meeting: VOICE_MEETING_KEY,
      custom: VOICE_CUSTOM_KEY,
      exam: VOICE_EXAM_KEY,
    }
    if (profile === 'custom') {
      writeStorage(storageKeys[profile], enabled ? '1' : '0')
    }
    set((state) => ({
      voiceEnabledByProfile: {
        ...state.voiceEnabledByProfile,
        [profile]: enabled,
      },
    }))
  },
  receiveTrigger: (text, kind) => set((state) => {
    const trigger = { id: ++_triggerSeq, text, kind, at: Date.now() }
    return {
      autoTrigger: trigger,
      pendingSmartTriggers: state.smartExecutionMode === 'confirm'
        ? [...state.pendingSmartTriggers, trigger].slice(-20)
        : state.pendingSmartTriggers,
    }
  }),
  clearAutoTrigger: () => set({ autoTrigger: null }),
  removePendingSmartTrigger: (id) => {
    writeStorage(SMART_PENDING_REMOVED_KEY, String(id))
    set((state) => ({
      pendingSmartTriggers: state.pendingSmartTriggers.filter((trigger) => trigger.id !== id),
    }))
  },
  clearPendingSmartTriggers: () => set({ pendingSmartTriggers: [] }),
  beginTask: (id, instruction, lane, contextPreview, anchorIndex = null, sourceText = '') => set((state) => ({
    tasks: takeTasks([
      ...state.tasks,
      {
        id,
        instruction,
        lane,
        output: '',
        think: '',
        status: 'streaming',
        contextPreview,
        anchorIndex,
        sourceText,
        createdAt: Date.now(),
      },
    ]),
  })),
  appendChunk: (id, chunk) => set((state) => ({
    tasks: state.tasks.map((task) => (
      task.id === id ? { ...task, output: task.output + chunk } : task
    )),
  })),
  appendThink: (id, chunk) => set((state) => ({
    tasks: state.tasks.map((task) => (
      task.id === id ? { ...task, think: task.think + chunk } : task
    )),
  })),
  finishTask: (id, text, think) => set((state) => ({
    tasks: state.tasks.map((task) => (
      task.id === id
        ? { ...task, output: text || task.output, think: think || task.think, status: 'done' }
        : task
    )),
  })),
  failTask: (id, message) => set((state) => ({
    tasks: state.tasks.map((task) => (
      task.id === id ? { ...task, status: 'error', error: message } : task
    )),
  })),
  cancelTask: (id) => set((state) => ({
    tasks: state.tasks.map((task) => (
      task.id === id ? { ...task, status: 'cancelled' } : task
    )),
  })),
  clearTasks: () => set({ tasks: [] }),
}))

if (typeof window !== 'undefined') {
  const syncedKeys = new Set([
    ANSWER_PROFILE_KEY,
    VOICE_INTERVIEW_KEY,
    VOICE_MEETING_KEY,
    VOICE_CUSTOM_KEY,
    VOICE_EXAM_KEY,
    CONTEXT_RESUME_KEY,
    CONTEXT_JD_KEY,
    CONTEXT_KB_KEY,
    CONTEXT_PREVIOUS_KEY,
    CONTEXT_CANDIDATE_KEY,
    MEETING_PROMPT_KEY,
    SMART_PROMPT_KEY,
    SMART_TASK_PROMPT_KEY,
    SMART_PROMPT_MODE_KEY,
    SMART_EXECUTION_MODE_KEY,
    INTERVIEW_PROMPT_OVERRIDE_KEY,
    EXAM_PROMPT_OVERRIDE_KEY,
  ])
  window.addEventListener('storage', (event) => {
    if (event.key === SMART_PENDING_REMOVED_KEY && event.newValue) {
      const removedId = Number(event.newValue)
      if (Number.isFinite(removedId)) {
        useCustomAssistantStore.setState((state) => ({
          pendingSmartTriggers: state.pendingSmartTriggers.filter((trigger) => trigger.id !== removedId),
        }))
      }
      return
    }
    if (event.key && !syncedKeys.has(event.key)) return
    useCustomAssistantStore.setState((state) => {
      const answerProfile = readAnswerProfile()
      return {
        answerProfile,
        voiceEnabledByProfile: readVoiceEnabledByProfile(),
        contextOptions: readContextOptions(answerProfile),
        meetingPrompt: readMeetingPrompt(),
        smartPrompt: readString(SMART_PROMPT_KEY, DEFAULT_CUSTOM_TASK_PROMPT),
        smartTaskPrompt: readString(SMART_TASK_PROMPT_KEY, DEFAULT_SMART_TASK_PROMPT),
        smartPromptMode: readString(SMART_PROMPT_MODE_KEY, 'profile') === 'custom' ? 'custom' : 'profile',
        smartExecutionMode: readSmartExecutionMode(),
        interviewPromptOverride: readString(INTERVIEW_PROMPT_OVERRIDE_KEY, ''),
        examPromptOverride: readString(EXAM_PROMPT_OVERRIDE_KEY, ''),
        basePrompt: readString(BASE_PROMPT_KEY, state.basePrompt),
      }
    })
  })
}
