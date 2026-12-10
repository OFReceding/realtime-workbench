import type { QAPair } from '@/stores/configStore'
import { useInterviewStore } from '@/stores/configStore'
import {
  useCustomAssistantStore,
  type AnswerProfile,
  type CustomTaskItem,
  type CustomTaskLane,
  type CustomTaskStatus,
} from '@/stores/customAssistantStore'
import type { WorkspaceHistorySnapshot } from '@/lib/api'

function text(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function numberValue(value: unknown, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function restoreQaPair(raw: Record<string, unknown>, index: number): QAPair {
  const vision = raw.visionVerify ?? raw.vision_verify
  const visionRecord = vision && typeof vision === 'object'
    ? vision as Record<string, unknown>
    : null
  const verdict = text(visionRecord?.verdict).toUpperCase()
  return {
    id: text(raw.id) || `history-qa-${index}`,
    question: text(raw.question),
    answer: text(raw.answer),
    timestamp: numberValue(raw.timestamp, Date.now() / 1000),
    questionSource: text(raw.source ?? raw.questionSource),
    modelLabel: text(raw.model_name ?? raw.modelLabel),
    status: 'done',
    thinkContent: text(raw.thinkContent),
    isThinking: false,
    ...(verdict === 'PASS' || verdict === 'FAIL' || verdict === 'UNKNOWN'
      ? {
          visionVerify: {
            verdict,
            reason: text(visionRecord?.reason),
          },
        }
      : {}),
  }
}

function restoreTask(raw: Record<string, unknown>, index: number): CustomTaskItem {
  const rawStatus = text(raw.status)
  const status: CustomTaskStatus = rawStatus === 'error'
    ? 'error'
    : rawStatus === 'cancelled'
      ? 'cancelled'
      : 'done'
  const laneValue = text(raw.lane)
  const lane: CustomTaskLane = laneValue === 'base' || laneValue === 'smart'
    ? laneValue
    : 'manual'
  return {
    id: text(raw.id) || `history-task-${index}`,
    instruction: text(raw.instruction),
    lane,
    output: text(raw.output),
    think: text(raw.think),
    status,
    error: text(raw.error) || undefined,
    contextPreview: text(raw.contextPreview),
    anchorIndex: typeof raw.anchorIndex === 'number' ? raw.anchorIndex : null,
    sourceText: text(raw.sourceText),
    createdAt: numberValue(raw.createdAt, Date.now()),
  }
}

export function restoreWorkspaceSnapshot(snapshot: WorkspaceHistorySnapshot): void {
  const qaPairs = (snapshot.qaPairs ?? [])
    .filter((qa): qa is Record<string, unknown> => Boolean(qa && typeof qa === 'object'))
    .map(restoreQaPair)
    .slice(-80)
  const tasks = (snapshot.tasks ?? [])
    .filter((task): task is Record<string, unknown> => Boolean(task && typeof task === 'object'))
    .map(restoreTask)
  useInterviewStore.setState((state) => ({
    transcriptions: (Array.isArray(snapshot.transcriptions) ? snapshot.transcriptions : []).slice(-200),
    historyRestoreVersion: state.historyRestoreVersion + 1,
    interviewerPartial: '',
    candidateTranscriptions: (
      Array.isArray(snapshot.candidateTranscriptions) ? snapshot.candidateTranscriptions : []
    ).slice(-200),
    qaPairs,
    currentStreamingId: null,
    streamingIds: [],
    jobDescription: text(snapshot.jobDescription),
  }))
  const profile = text(snapshot.answerProfile)
  useCustomAssistantStore.setState({
    tasks,
    autoTrigger: null,
    pendingSmartTriggers: [],
    ...(profile === 'meeting' || profile === 'interview' || profile === 'custom' || profile === 'exam'
      ? { answerProfile: profile as AnswerProfile }
      : {}),
  })
}

export function resetWorkspaceOutputs(): void {
  useInterviewStore.setState({
    transcriptions: [],
    interviewerPartial: '',
    candidateTranscriptions: [],
    qaPairs: [],
    currentStreamingId: null,
    streamingIds: [],
  })
  useCustomAssistantStore.setState({
    tasks: [],
    autoTrigger: null,
    pendingSmartTriggers: [],
  })
}

export function restoreWorkspaceTasks(rawTasks: unknown): void {
  const tasks = (Array.isArray(rawTasks) ? rawTasks : [])
    .filter((task): task is Record<string, unknown> => Boolean(task && typeof task === 'object'))
    .map(restoreTask)
  useCustomAssistantStore.setState({ tasks, autoTrigger: null, pendingSmartTriggers: [] })
}

export function detachRestoredBaseResults(): void {
  useCustomAssistantStore.setState((state) => ({
    tasks: state.tasks.map((task) => (
      task.lane === 'base'
        ? { ...task, anchorIndex: null }
        : task
    )),
  }))
}
