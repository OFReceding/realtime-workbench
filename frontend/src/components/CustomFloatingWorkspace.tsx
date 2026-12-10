import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import {
  ArrowDown,
  Camera,
  EyeOff,
  Loader2,
  Mic,
  MicOff,
  Pause,
  Play,
  Send,
  Square,
  Trash2,
} from 'lucide-react'
import { useInterviewWS } from '@/hooks/useInterviewWS'
import {
  refreshAssistSessionSnapshot,
  useAssistSessionSync,
} from '@/hooks/useAssistSessionSync'
import { api, getErrorMessage } from '@/lib/api'
import {
  applyStoredColorSchemeToDocument,
  COLOR_SCHEME_STORAGE_KEY,
} from '@/lib/colorScheme'
import { useInterviewStore } from '@/stores/configStore'
import { useCustomAssistantStore } from '@/stores/customAssistantStore'
import { useUiPrefsStore } from '@/stores/uiPrefsStore'
import { SMART_PROMPT_PRESETS } from '@/lib/assistantPrompts'
import ScreenshotRegionPicker from '@/components/ScreenshotRegionPicker'
import {
  beginNewWorkspaceConversation,
  getPendingWorkspaceContinuation,
  markContinuationStarted,
} from '@/lib/workspaceConversation'
import { resetWorkspaceOutputs } from '@/lib/workspaceSnapshot'

type PaneKey = 'left' | 'right'

function resolveDefaultMeetingDevice(devices: ReturnType<typeof useInterviewStore.getState>['devices']) {
  const available = devices.filter((device) => !device.is_loopback || device.is_default_output)
  const loopback = available.find((device) => device.is_loopback && device.is_default_output)
    ?? available.find((device) => device.is_loopback)
  return loopback?.id ?? available[0]?.id ?? devices[0]?.id ?? null
}

export default function CustomFloatingWorkspace() {
  const transcriptions = useInterviewStore((s) => s.transcriptions)
  const interviewerPartial = useInterviewStore((s) => s.interviewerPartial)
  const candidateTranscriptions = useInterviewStore((s) => s.candidateTranscriptions)
  const interviewQaPairs = useInterviewStore((s) => s.qaPairs)
  const interviewStreamingIds = useInterviewStore((s) => s.streamingIds)
  const isRecording = useInterviewStore((s) => s.isRecording)
  const isPaused = useInterviewStore((s) => s.isPaused)
  const devices = useInterviewStore((s) => s.devices)
  const setDevices = useInterviewStore((s) => s.setDevices)
  const config = useInterviewStore((s) => s.config)
  const setConfig = useInterviewStore((s) => s.setConfig)
  const tasks = useCustomAssistantStore((s) => s.tasks)
  const baseModelIndex = useCustomAssistantStore((s) => s.baseModelIndex)
  const assistantModelIndex = useCustomAssistantStore((s) => s.assistantModelIndex)
  const answerProfile = useCustomAssistantStore((s) => s.answerProfile)
  const smartExecutionMode = useCustomAssistantStore((s) => s.smartExecutionMode)
  const pendingSmartTriggers = useCustomAssistantStore((s) => s.pendingSmartTriggers)
  const meetingPrompt = useCustomAssistantStore((s) => s.meetingPrompt)
  const smartPrompt = useCustomAssistantStore((s) => s.smartPrompt)
  const smartTaskPrompt = useCustomAssistantStore((s) => s.smartTaskPrompt)
  const smartPromptMode = useCustomAssistantStore((s) => s.smartPromptMode)
  const contextOptions = useCustomAssistantStore((s) => s.contextOptions)
  const voiceEnabledByProfile = useCustomAssistantStore((s) => s.voiceEnabledByProfile)
  const interviewPromptOverride = useCustomAssistantStore((s) => s.interviewPromptOverride)
  const examPromptOverride = useCustomAssistantStore((s) => s.examPromptOverride)
  const setVoiceEnabled = useCustomAssistantStore((s) => s.setVoiceEnabled)
  const setSmartExecutionMode = useCustomAssistantStore((s) => s.setSmartExecutionMode)
  const removePendingSmartTrigger = useCustomAssistantStore((s) => s.removePendingSmartTrigger)
  const enabled = useUiPrefsStore((s) => s.interviewOverlayEnabled)
  const opacity = useUiPrefsStore((s) => s.interviewOverlayOpacity)
  const fontSize = useUiPrefsStore((s) => s.interviewOverlayFontSize)
  const fontColor = useUiPrefsStore((s) => s.interviewOverlayFontColor)
  const showBg = useUiPrefsStore((s) => s.interviewOverlayShowBg)
  const applyState = useUiPrefsStore((s) => s.applyInterviewOverlayState)
  const syncPrefs = useUiPrefsStore((s) => s.syncInterviewOverlayPrefs)

  const [questionPrompt, setQuestionPrompt] = useState('')
  const [questionImage, setQuestionImage] = useState<string | null>(null)
  const [screenshotPickerImage, setScreenshotPickerImage] = useState<string | null>(null)
  const [composerBehavior, setComposerBehavior] = useState<'profile' | 'temporary'>('profile')
  const [questionSending, setQuestionSending] = useState(false)
  const [questionError, setQuestionError] = useState('')
  const [lifecycleBusy, setLifecycleBusy] = useState(false)
  const [lifecycleError, setLifecycleError] = useState('')
  const [voiceToggleBusy, setVoiceToggleBusy] = useState(false)
  const [followPanels, setFollowPanels] = useState({ left: true, right: true })
  const leftScrollRef = useRef<HTMLDivElement>(null)
  const rightScrollRef = useRef<HTMLDivElement>(null)
  const leftAutoFollowRef = useRef(true)
  const rightAutoFollowRef = useRef(true)
  const leftProgrammaticScrollRef = useRef(false)
  const rightProgrammaticScrollRef = useRef(false)

  useInterviewWS(enabled)
  useAssistSessionSync(enabled)

  useEffect(() => {
    const setWorkspaceMode = window.electronAPI?.setOverlayWorkspaceMode
    if (!setWorkspaceMode) return
    void setWorkspaceMode(true).catch(() => {})
    return () => {
      void setWorkspaceMode(false).catch(() => {})
    }
  }, [])

  useEffect(() => {
    applyStoredColorSchemeToDocument()
    let active = true
    api.getConfig().then((next) => {
      if (active) setConfig(next)
    }).catch(() => {})
    api.getDevices().then((next) => {
      if (active) setDevices(next.devices ?? [], next.platform ?? null)
    }).catch(() => {})
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === COLOR_SCHEME_STORAGE_KEY) {
        applyStoredColorSchemeToDocument()
      }
      syncPrefs()
    }
    window.addEventListener('storage', onStorage)
    const removeOverlayState = window.electronAPI?.onOverlayState?.((payload) => {
      applyState(payload)
    })
    return () => {
      active = false
      window.removeEventListener('storage', onStorage)
      removeOverlayState?.()
    }
  }, [applyState, setConfig, setDevices, syncPrefs])

  const baseByAnchor = useMemo(() => {
    const result = new Map<number, (typeof tasks)[number]>()
    for (const task of tasks) {
      if (task.lane === 'base' && task.anchorIndex != null) {
        result.set(task.anchorIndex, task)
      }
    }
    return result
  }, [tasks])

  const rightAnswers = useMemo(() => {
    const interviewAnswers = interviewQaPairs.map((qa) => ({
      id: `interview-${qa.id}`,
      label: String(qa.questionSource || '').includes('manual') ? '临时问题' : '智能问题',
      question: qa.question,
      output: qa.answer,
      error: qa.errorMessage,
      status: qa.status ?? (interviewStreamingIds.includes(qa.id) ? 'streaming' : 'done'),
      createdAt: qa.timestamp * 1000,
      isThinking: qa.isThinking,
    }))
    const customAnswers = tasks
      .filter((task) => task.lane !== 'base')
      .map((task) => ({
        id: `custom-${task.id}`,
        label: task.lane === 'smart' ? '智能问题' : '临时命令',
        question: task.lane === 'manual'
          ? task.sourceText || task.instruction
          : task.sourceText || task.instruction || task.contextPreview,
        output: task.output,
        error: task.error,
        status: task.status,
        createdAt: task.createdAt,
        isThinking: false,
      }))
    return [...interviewAnswers, ...customAnswers].sort((left, right) => left.createdAt - right.createdAt)
  }, [interviewQaPairs, interviewStreamingIds, tasks])

  const leftSignature = useMemo(() => [
    transcriptions.length,
    transcriptions[transcriptions.length - 1] ?? '',
    interviewerPartial,
    candidateTranscriptions.length,
    candidateTranscriptions[candidateTranscriptions.length - 1] ?? '',
    ...tasks
      .filter((task) => task.lane === 'base')
      .map((task) => `${task.id}:${task.output.length}:${task.status}`),
  ].join('|'), [candidateTranscriptions, interviewerPartial, tasks, transcriptions])

  const rightSignature = useMemo(() => [
    ...tasks
      .filter((task) => task.lane !== 'base')
      .map((task) => `${task.id}:${task.output.length}:${task.status}`),
    ...interviewQaPairs.map((qa) => `${qa.id}:${qa.answer.length}:${qa.status}`),
  ].join('|'), [interviewQaPairs, tasks])

  const getPaneState = useCallback((pane: PaneKey) => {
    if (pane === 'left') {
      return {
        element: leftScrollRef.current,
        autoFollow: leftAutoFollowRef,
        programmatic: leftProgrammaticScrollRef,
      }
    }
    return {
      element: rightScrollRef.current,
      autoFollow: rightAutoFollowRef,
      programmatic: rightProgrammaticScrollRef,
    }
  }, [])

  const updateFollowState = useCallback(() => {
    setFollowPanels({
      left: leftAutoFollowRef.current,
      right: rightAutoFollowRef.current,
    })
  }, [])

  const scrollToLatest = useCallback((pane: PaneKey, behavior: ScrollBehavior = 'auto') => {
    const { element, autoFollow, programmatic } = getPaneState(pane)
    if (!element) return
    programmatic.current = true
    if (typeof element.scrollTo === 'function') {
      element.scrollTo({ top: element.scrollHeight, behavior })
    } else {
      element.scrollTop = element.scrollHeight
    }
    autoFollow.current = true
    updateFollowState()
    requestAnimationFrame(() => {
      programmatic.current = false
    })
  }, [getPaneState, updateFollowState])

  const handlePaneScroll = useCallback((pane: PaneKey) => {
    const { element, autoFollow, programmatic } = getPaneState(pane)
    if (!element || programmatic.current) return
    autoFollow.current = element.scrollHeight - element.scrollTop - element.clientHeight <= 36
    updateFollowState()
  }, [getPaneState, updateFollowState])

  useEffect(() => {
    if (!leftAutoFollowRef.current) return
    requestAnimationFrame(() => scrollToLatest('left'))
  }, [leftSignature, scrollToLatest])

  useEffect(() => {
    if (!rightAutoFollowRef.current) return
    requestAnimationFrame(() => scrollToLatest('right'))
  }, [rightSignature, scrollToLatest])

  const toggleFollowAll = () => {
    const next = !(leftAutoFollowRef.current && rightAutoFollowRef.current)
    leftAutoFollowRef.current = next
    rightAutoFollowRef.current = next
    updateFollowState()
    if (next) {
      scrollToLatest('left', 'smooth')
      scrollToLatest('right', 'smooth')
    }
  }

  const isExamMode = config?.written_exam_mode === true
  const activeVoiceProfile = isExamMode ? 'exam' : answerProfile
  const voiceEnabled = voiceEnabledByProfile[activeVoiceProfile]

  const defaultDeviceId = useMemo(() => {
    return resolveDefaultMeetingDevice(devices)
  }, [devices])

  const defaultCandidateMicId = useMemo(() => {
    if (!(config?.candidate_asr_enabled ?? false) || isExamMode) return null
    const mic = devices.find((device) => !device.is_loopback && device.id !== defaultDeviceId)
      ?? devices.find((device) => !device.is_loopback)
    return mic?.id ?? null
  }, [config?.candidate_asr_enabled, defaultDeviceId, devices, isExamMode])

  const conversationContext = () => {
    const meeting = transcriptions.map((text, index) => `[会议 ${index + 1}] ${text}`)
    const partial = interviewerPartial.trim()
      ? [`[会议 当前未定稿] ${interviewerPartial.trim()}`]
      : []
    const participant = candidateTranscriptions.map(
      (text, index) => `[我方/参与者 ${index + 1}] ${text}`,
    )
    return [...meeting, ...partial, ...participant].join('\n')
  }

  const profileStrategyPrompt = answerProfile === 'meeting'
    ? meetingPrompt
    : answerProfile === 'custom'
      ? smartPrompt
      : '回答当前问题'
  const effectiveSmartPrompt = smartPromptMode === 'custom'
    ? smartTaskPrompt
    : profileStrategyPrompt

  const executePendingSmartTrigger = async (trigger: { id: number; text: string }) => {
    setQuestionSending(true)
    setQuestionError('')
    try {
      await api.runCustomTask(
        effectiveSmartPrompt,
        conversationContext(),
        'smart',
        assistantModelIndex ?? baseModelIndex,
        'chat',
        'auto',
        null,
        trigger.text,
        isExamMode ? 'exam' : answerProfile,
        contextOptions,
        undefined,
        answerProfile === 'interview' ? interviewPromptOverride
          : answerProfile === 'exam' ? examPromptOverride : '',
      )
      removePendingSmartTrigger(trigger.id)
    } catch (err) {
      setQuestionError(getErrorMessage(err, '执行智能任务失败'))
    } finally {
      setQuestionSending(false)
    }
  }

  const captureQuestionScreenshot = async () => {
    if (questionSending) return
    setQuestionSending(true)
    setQuestionError('')
    try {
      const capture = await api.captureFullScreen()
      if (capture.image) setScreenshotPickerImage(capture.image)
    } catch (err) {
      setQuestionError(getErrorMessage(err, '截图失败'))
    } finally {
      setQuestionSending(false)
    }
  }

  const submitQuestion = async () => {
    const question = questionPrompt.trim()
    if (questionSending || (!question && !questionImage)) return
    setQuestionSending(true)
    setQuestionError('')
    try {
      const useProfile = composerBehavior === 'profile'
      const effectiveProfile = useProfile
        ? isExamMode ? 'exam' : answerProfile
        : 'custom'
      const systemPromptOverride = useProfile
        ? effectiveProfile === 'interview'
          ? interviewPromptOverride
          : effectiveProfile === 'exam'
            ? examPromptOverride
            : ''
        : ''
      const images = questionImage ? [questionImage] : undefined
      const instruction = question || (
        isExamMode && useProfile
          ? '请按笔试答题规则回答当前截图中的题目'
          : '请回答当前截图中的问题'
      )
      await api.runCustomTask(
        instruction,
        conversationContext(),
        'manual',
        assistantModelIndex ?? baseModelIndex,
        'chat',
        'auto',
        null,
        question,
        effectiveProfile,
        useProfile
          ? contextOptions
          : {
              resume: false,
              jobDescription: false,
              knowledgeBase: true,
              previousAnswers: false,
              candidateAnswers: true,
            },
        images,
        systemPromptOverride,
      )
      setQuestionPrompt('')
      setQuestionImage(null)
      rightAutoFollowRef.current = true
      updateFollowState()
    } catch (err) {
      setQuestionError(getErrorMessage(err, '统一提问失败'))
    } finally {
      setQuestionSending(false)
    }
  }

  const ensureDevicesLoaded = async () => {
    if (devices.length > 0) {
      return {
        deviceId: resolveDefaultMeetingDevice(devices),
        candidateMicId: defaultCandidateMicId,
      }
    }
    const next = await api.getDevices()
    const nextDevices = next.devices ?? []
    setDevices(nextDevices, next.platform ?? null)
    const deviceId = resolveDefaultMeetingDevice(nextDevices)
    const candidateMicId = (config?.candidate_asr_enabled ?? false) && !isExamMode
      ? nextDevices.find(
          (device) => !device.is_loopback && device.id !== deviceId,
        )?.id
        ?? nextDevices.find((device) => !device.is_loopback)?.id
        ?? null
      : null
    return { deviceId, candidateMicId: candidateMicId ?? null }
  }

  const handleLifecycle = async (action: 'start' | 'pause' | 'resume' | 'stop' | 'clear') => {
    if (lifecycleBusy) return
    if (action === 'clear' && !window.confirm('清空本次转写和回答？')) return
    setLifecycleBusy(true)
    setLifecycleError('')
    try {
      if (action === 'start') {
        const continuation = getPendingWorkspaceContinuation()
        const conversation = continuation ?? beginNewWorkspaceConversation()
        if (!continuation) resetWorkspaceOutputs()
        const target = await ensureDevicesLoaded()
        await api.start(
          target.deviceId,
          target.candidateMicId,
          voiceEnabled,
          continuation?.id ?? null,
        )
        if (continuation) markContinuationStarted()
        await refreshAssistSessionSnapshot().catch(() => undefined)
      } else if (action === 'pause') {
        await api.pause()
      } else if (action === 'resume') {
        await api.resume(
          voiceEnabled ? defaultDeviceId ?? undefined : undefined,
          voiceEnabled ? defaultCandidateMicId : null,
        )
      } else if (action === 'stop') {
        await api.stop()
        await refreshAssistSessionSnapshot().catch(() => undefined)
      } else {
        await api.clear()
        beginNewWorkspaceConversation()
        resetWorkspaceOutputs()
      }
    } catch (err) {
      setLifecycleError(getErrorMessage(err, `${action === 'start' ? '开始' : action === 'clear' ? '清空' : '控制'}失败`))
    } finally {
      setLifecycleBusy(false)
    }
  }

  const toggleVoiceCapture = async () => {
    if (voiceToggleBusy) return
    const next = !voiceEnabled
    setVoiceToggleBusy(true)
    setLifecycleError('')
    try {
      const session = await refreshAssistSessionSnapshot()
      if (session.is_recording) {
        const target = await ensureDevicesLoaded()
        const preferredDevice = Number(session.last_device_id)
        const preferredCandidate = Number(session.last_candidate_mic_device_id)
        await api.setAudioCapture(
          next,
          next
            ? Number.isInteger(preferredDevice) && preferredDevice >= 0
              ? preferredDevice
              : target.deviceId
            : null,
          next
            ? Number.isInteger(preferredCandidate) && preferredCandidate >= 0
              ? preferredCandidate
              : target.candidateMicId
            : null,
        )
      }
      setVoiceEnabled(activeVoiceProfile, next)
    } catch (err) {
      setLifecycleError(getErrorMessage(err, '切换语音采集失败'))
    } finally {
      setVoiceToggleBusy(false)
    }
  }

  if (!enabled) return <div className="h-screen w-screen bg-transparent" />

  return (
    <div className="ov-root cfo-root">
      <div
        className={`cfo-shell ${showBg ? 'cfo-shell--bg' : 'cfo-shell--plain'}`}
        style={{ opacity, '--cfo-font-color': fontColor } as CSSProperties}
      >
        <div className="cfo-toolbar">
          <div className="cfo-title">
            实时工作台
            <span>{isRecording ? voiceEnabled ? '正在聆听' : '无语音会话' : '等待开始'}</span>
          </div>
          <div className="cfo-actions">
            <div className="cfo-primary-actions">
              <button
                type="button"
                disabled={voiceToggleBusy}
                onClick={() => void toggleVoiceCapture()}
                title={isRecording ? '会话中实时启停语音采集' : voiceEnabled ? '关闭语音转写' : '开启语音转写'}
                className={`cfo-primary-button cfo-voice-toggle ${voiceEnabled ? 'cfo-voice-toggle--on' : 'cfo-voice-toggle--off'}`}
              >
                {voiceToggleBusy
                  ? <Loader2 className="h-4 w-4 animate-spin" />
                  : voiceEnabled ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
                语音{voiceEnabled ? '开' : '关'}
              </button>
              {!isRecording ? (
                <button
                  type="button"
                  disabled={lifecycleBusy || (voiceEnabled && defaultDeviceId == null)}
                  onClick={() => void handleLifecycle('start')}
                  title={isExamMode ? '开始题目解答会话' : '使用默认会议音频开始实时转写'}
                  className="cfo-primary-button cfo-primary-button--start"
                >
                  {lifecycleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  开始
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={lifecycleBusy}
                    onClick={() => void handleLifecycle(isPaused ? 'resume' : 'pause')}
                    className="cfo-primary-button cfo-primary-button--pause"
                  >
                    {lifecycleBusy
                      ? <Loader2 className="h-4 w-4 animate-spin" />
                      : isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                    {isPaused ? '继续' : '暂停'}
                  </button>
                  <button
                    type="button"
                    disabled={lifecycleBusy}
                    onClick={() => void handleLifecycle('stop')}
                    className="cfo-primary-button cfo-primary-button--stop"
                  >
                    <Square className="h-4 w-4" />
                    结束
                  </button>
                </>
              )}
            </div>
            <div className="cfo-secondary-actions">
              <button
                type="button"
                disabled={lifecycleBusy}
                onClick={() => void handleLifecycle('clear')}
                title="清空本次转写和回答"
              >
                <Trash2 className="h-3.5 w-3.5" />
                清空
              </button>
              <button
                type="button"
                className={followPanels.left && followPanels.right ? 'cfo-following' : ''}
                onClick={toggleFollowAll}
              >
                {followPanels.left && followPanels.right ? '跟随中' : '恢复跟随'}
              </button>
              <button
                type="button"
                onClick={() => void window.electronAPI?.syncOverlayWindow?.({ visible: false })}
                title="隐藏悬浮窗"
              >
                <EyeOff className="h-3.5 w-3.5" />
                隐藏
              </button>
            </div>
          </div>
        </div>
        {lifecycleError && <div className="cfo-inline-error">{lifecycleError}</div>}

        <div className="cfo-workspace" style={{ fontSize }}>
          <section className="cfo-pane cfo-pane--transcript">
            <div className="cfo-pane-header">
              <span>实时转写</span>
              <small>原声与常驻结果</small>
            </div>
            <div
              ref={leftScrollRef}
              className="cfo-pane-scroll"
              onScroll={() => handlePaneScroll('left')}
            >
              {transcriptions.length === 0 && !interviewerPartial && (
                <p className="cfo-empty">等待语音输入…</p>
              )}
              {transcriptions.map((text, index) => {
                const task = baseByAnchor.get(index)
                return (
                  <div key={`meeting-${index}-${text.slice(0, 20)}`} className="cfo-pair">
                    <div className="cfo-source">
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      {text}
                    </div>
                    {(task || index === transcriptions.length - 1) && (
                      <div className={`cfo-result ${task?.status === 'error' ? 'cfo-result--error' : ''}`}>
                        <span className="cfo-result-label">
                          {task?.status === 'streaming' ? '常驻结果 · 生成中' : '常驻结果'}
                        </span>
                        <span className="cfo-result-text">
                          {task?.error || task?.output || (index === transcriptions.length - 1 ? '等待常驻结果…' : '')}
                        </span>
                      </div>
                    )}
                  </div>
                )
              })}
              {interviewerPartial && (
                <div className="cfo-pair cfo-pair--live">
                  <div className="cfo-source">
                    <span>··</span>
                    {interviewerPartial}
                  </div>
                  {baseByAnchor.get(transcriptions.length) && (
                    <div className="cfo-result">
                      <span className="cfo-result-label">常驻实时预览</span>
                      <span className="cfo-result-text">
                        {baseByAnchor.get(transcriptions.length)?.output}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {candidateTranscriptions.length > 0 && (
                <div className="cfo-participant-block">
                  <div className="cfo-subsection-title">我方 / 参与者转写</div>
                  {candidateTranscriptions.map((text, index) => (
                    <div key={`participant-${index}-${text.slice(0, 20)}`} className="cfo-pair">
                      <div className="cfo-source cfo-source--participant">
                        <span>{String(index + 1).padStart(2, '0')}</span>
                        {text}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {!followPanels.left && (
              <button
                type="button"
                className="cfo-pane-jump"
                onClick={() => scrollToLatest('left', 'smooth')}
              >
                <ArrowDown className="h-3.5 w-3.5" />
                转写回到最新
              </button>
            )}
          </section>

          <section className="cfo-pane cfo-pane--answers">
            <div className="cfo-pane-header">
              <div className="cfo-smart-heading">
                <span>智能回答</span>
                <small>自动生成、待确认问题与临时任务</small>
              </div>
              <select
                value={smartExecutionMode}
                onChange={(event) => setSmartExecutionMode(event.target.value as 'auto' | 'confirm' | 'off')}
                aria-label="悬浮窗智能回答模式"
                title="任务进行中也可以随时切换"
                className="cfo-smart-mode"
              >
                <option value="auto">智能自动</option>
                <option value="confirm">先询问</option>
                <option value="off">智能关闭</option>
              </select>
            </div>
            <div
              ref={rightScrollRef}
              className="cfo-pane-scroll"
              onScroll={() => handlePaneScroll('right')}
            >
              {pendingSmartTriggers.length > 0 && (
                <div className="cfo-smart cfo-pending-smart">
                  <div className="cfo-question">
                    <span>待确认 · {pendingSmartTriggers.length}</span>
                  </div>
                  {pendingSmartTriggers.map((trigger) => (
                    <div key={trigger.id} className="border-t border-white/10 px-2 py-2 first:border-t-0">
                      <p className="text-xs leading-5 text-text-primary">{trigger.text}</p>
                      <div className="cfo-pending-actions">
                        <button
                          type="button"
                          disabled={questionSending}
                          onClick={() => void executePendingSmartTrigger(trigger)}
                          className="cfo-pending-action cfo-pending-execute"
                        >
                          执行
                        </button>
                        <button
                          type="button"
                          onClick={() => removePendingSmartTrigger(trigger.id)}
                          className="cfo-pending-action"
                        >
                          忽略
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {rightAnswers.length === 0 && pendingSmartTriggers.length === 0 ? (
                <p className="cfo-empty">检测到问题后会在这里显示问题和回答。</p>
              ) : rightAnswers.map((answer) => (
                <article key={answer.id} className="cfo-smart">
                  <div className="cfo-question">
                    <span>{answer.label}</span>
                    {answer.question}
                  </div>
                  <div className="cfo-answer">
                    <span className="cfo-answer-label">
                      {answer.status === 'streaming'
                        ? answer.isThinking ? '正在思考' : '正在回答'
                        : answer.status === 'error'
                          ? '回答失败'
                          : answer.status === 'cancelled'
                            ? '已取消'
                            : '回答'}
                    </span>
                    {answer.error
                      || answer.output
                      || (answer.status === 'streaming'
                        ? answer.isThinking ? '正在思考…' : '正在生成…'
                        : answer.status === 'cancelled' ? '这条回答已取消。' : '')}
                  </div>
                </article>
              ))}
            </div>
            {!followPanels.right && (
              <button
                type="button"
                className="cfo-pane-jump"
                onClick={() => scrollToLatest('right', 'smooth')}
              >
                <ArrowDown className="h-3.5 w-3.5" />
                回答回到最新
              </button>
            )}
          </section>
        </div>

        <div className="cfo-question-area">
          <div className="cfo-compose-modes">
            <button
              type="button"
              className={composerBehavior === 'profile' ? 'cfo-compose-mode--active' : ''}
              onClick={() => setComposerBehavior('profile')}
            >
              {isExamMode
                ? '题目解答提示词'
                : answerProfile === 'interview'
                  ? '面试策略'
                  : answerProfile === 'meeting' ? '会议策略' : '自定义策略'}
            </button>
            <button
              type="button"
              className={composerBehavior === 'temporary' ? 'cfo-compose-mode--active' : ''}
              onClick={() => setComposerBehavior('temporary')}
            >
              临时命令
            </button>
            <span>截图、文字或两者一起发送</span>
          </div>
          <div className="cfo-exam-composer">
            <button
              type="button"
              disabled={questionSending}
              onClick={() => void captureQuestionScreenshot()}
              title="按设置中的区域截图，先加入当前输入"
            >
              <Camera className="h-3.5 w-3.5" />
              截图
            </button>
            <input
              value={questionPrompt}
              onChange={(event) => setQuestionPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void submitQuestion()
                }
              }}
              placeholder={composerBehavior === 'temporary'
                ? '输入临时命令，可附带截图'
                : isExamMode ? '输入题干，可附带截图，按笔试规则作答' : '输入文字，可附带截图'}
              aria-label="统一提问输入"
            />
            <button
              type="button"
              disabled={questionSending || (!questionPrompt.trim() && !questionImage)}
              onClick={() => void submitQuestion()}
              aria-label="发送统一提问"
            >
              {questionSending
                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                : <Send className="h-3.5 w-3.5" />}
            </button>
          </div>
          {questionImage && (
            <div className="cfo-image-attachment">
              <img src={questionImage} alt="待发送截图" />
              <span>截图已附在本次输入</span>
              <button type="button" onClick={() => setQuestionImage(null)}>移除</button>
            </div>
          )}
          <div className="cfo-question-presets">
            {SMART_PROMPT_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                title={preset.prompt}
                onClick={() => setQuestionPrompt(preset.prompt)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        {questionError && <div className="cfo-inline-error">{questionError}</div>}
        {screenshotPickerImage && (
          <ScreenshotRegionPicker
            image={screenshotPickerImage}
            onCancel={() => setScreenshotPickerImage(null)}
            onSelect={(croppedImage) => {
              setQuestionImage(croppedImage)
              setScreenshotPickerImage(null)
            }}
          />
        )}
      </div>
    </div>
  )
}
