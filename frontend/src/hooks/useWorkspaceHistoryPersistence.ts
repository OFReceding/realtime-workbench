import { useEffect, useRef } from 'react'
import { api, type WorkspaceHistorySnapshot } from '@/lib/api'
import { useInterviewStore } from '@/stores/configStore'
import { useCustomAssistantStore } from '@/stores/customAssistantStore'
import {
  beginNewWorkspaceConversation,
  getActiveWorkspaceConversation,
} from '@/lib/workspaceConversation'

const SNAPSHOT_DEBOUNCE_MS = 1000

function buildSnapshot(endedAt: number | null = null): WorkspaceHistorySnapshot {
  const interview = useInterviewStore.getState()
  const custom = useCustomAssistantStore.getState()
  const profile = interview.config?.written_exam_mode === true
    ? 'exam'
    : custom.answerProfile
  return {
    transcriptions: [...interview.transcriptions],
    interviewerPartial: interview.interviewerPartial,
    candidateTranscriptions: [...interview.candidateTranscriptions],
    qaPairs: interview.qaPairs.map((qa) => ({ ...qa })),
    tasks: custom.tasks.map((task) => ({ ...task })),
    answerProfile: profile,
    voiceEnabled: Boolean(custom.voiceEnabledByProfile[profile]),
    jobDescription: interview.jobDescription,
    savedAt: endedAt ?? Date.now() / 1000,
  }
}

function hasContent(snapshot: WorkspaceHistorySnapshot): boolean {
  return Boolean(
    snapshot.transcriptions.length
    || snapshot.candidateTranscriptions.length
    || snapshot.qaPairs.length
    || snapshot.tasks.length
    || snapshot.interviewerPartial.trim(),
  )
}

/**
 * Debounced persistence runs beside the streaming paths. It never touches the
 * ASR token pipeline and therefore does not add latency to realtime captions.
 */
export function useWorkspaceHistoryPersistence() {
  const sessionIdRef = useRef<string | null>(null)
  const startedAtRef = useRef(0)
  const endedAtRef = useRef<number | null>(null)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveChainRef = useRef<Promise<void>>(Promise.resolve())

  useEffect(() => {
    const queueSave = (
      id: string | null,
      snapshot: WorkspaceHistorySnapshot,
      endedAt: number | null,
    ) => {
      if (!id || !hasContent(snapshot)) return
      const startedAt = startedAtRef.current || Date.now() / 1000
      saveChainRef.current = saveChainRef.current
        .catch(() => undefined)
        .then(async () => {
          await api.workspaceHistorySave(id, {
            snapshot,
            answer_profile: snapshot.answerProfile,
            started_at: startedAt,
            ended_at: endedAt,
          })
        })
        .catch((error) => {
          console.warn('[workspace-history] snapshot save failed', error)
        })
    }

    const flush = (endedAt: number | null = null) => {
      if (debounceRef.current !== null) {
        clearTimeout(debounceRef.current)
        debounceRef.current = null
      }
      endedAtRef.current = endedAt
      queueSave(sessionIdRef.current, buildSnapshot(endedAt), endedAt)
    }

    const scheduleSave = () => {
      if (!sessionIdRef.current) return
      if (debounceRef.current !== null) clearTimeout(debounceRef.current)
      debounceRef.current = setTimeout(() => {
        debounceRef.current = null
        queueSave(sessionIdRef.current, buildSnapshot(endedAtRef.current), endedAtRef.current)
      }, SNAPSHOT_DEBOUNCE_MS)
    }

    const beginSession = () => {
      const conversation = getActiveWorkspaceConversation()
        ?? beginNewWorkspaceConversation()
      sessionIdRef.current = conversation.id
      startedAtRef.current = conversation.startedAt
      endedAtRef.current = null
      scheduleSave()
    }

    const interviewState = useInterviewStore.getState()
    if (interviewState.isRecording) beginSession()

    const unsubscribeInterview = useInterviewStore.subscribe((next, previous) => {
      if (next.isRecording && !previous.isRecording) {
        beginSession()
        return
      }
      if (!next.isRecording && previous.isRecording) {
        flush(Date.now() / 1000)
        sessionIdRef.current = null
        return
      }
      if (!next.isRecording || !sessionIdRef.current) return

      if (
        next.transcriptions !== previous.transcriptions
        || next.interviewerPartial !== previous.interviewerPartial
        || next.candidateTranscriptions !== previous.candidateTranscriptions
        || next.qaPairs !== previous.qaPairs
        || next.jobDescription !== previous.jobDescription
      ) {
        scheduleSave()
      }
    })

    const unsubscribeCustom = useCustomAssistantStore.subscribe((next, previous) => {
      if (!useInterviewStore.getState().isRecording || !sessionIdRef.current) return
      if (
        next.tasks !== previous.tasks
        || next.answerProfile !== previous.answerProfile
        || next.voiceEnabledByProfile !== previous.voiceEnabledByProfile
      ) {
        scheduleSave()
      }
    })

    const onBeforeUnload = () => flush(Date.now() / 1000)
    window.addEventListener('beforeunload', onBeforeUnload)

    return () => {
      unsubscribeInterview()
      unsubscribeCustom()
      window.removeEventListener('beforeunload', onBeforeUnload)
      if (sessionIdRef.current) flush(Date.now() / 1000)
    }
  }, [])
}
