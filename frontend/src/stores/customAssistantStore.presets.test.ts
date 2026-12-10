import { beforeEach, describe, expect, it } from 'vitest'
import { useCustomAssistantStore } from './customAssistantStore'

describe('custom assistant presets', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('restores fixed voice and context defaults for preset profiles', () => {
    const store = useCustomAssistantStore.getState()
    store.setVoiceEnabled('meeting', false)
    expect(localStorage.getItem('ia_unified_voice_meeting')).toBeNull()

    store.setAnswerProfile('interview')
    const interview = useCustomAssistantStore.getState()
    expect(interview.voiceEnabledByProfile.interview).toBe(true)
    expect(interview.contextOptions).toEqual({
      resume: true,
      jobDescription: true,
      knowledgeBase: true,
      previousAnswers: true,
      candidateAnswers: true,
    })

    interview.setAnswerProfile('meeting')
    expect(useCustomAssistantStore.getState().voiceEnabledByProfile.meeting).toBe(true)
    interview.setAnswerProfile('exam')
    expect(useCustomAssistantStore.getState().voiceEnabledByProfile.exam).toBe(false)
  })

  it('persists custom voice, context and independent smart prompt settings', () => {
    const store = useCustomAssistantStore.getState()
    store.setVoiceEnabled('custom', false)
    store.setContextOption('knowledgeBase', false)
    store.setSmartPromptMode('custom')
    store.setSmartTaskPrompt('只给出三条行动项')

    const state = useCustomAssistantStore.getState()
    expect(state.answerProfile).toBe('custom')
    expect(state.voiceEnabledByProfile.custom).toBe(false)
    expect(state.contextOptions.knowledgeBase).toBe(false)
    expect(localStorage.getItem('ia_unified_voice_custom')).toBe('0')
    expect(localStorage.getItem('ia_custom_assistant_smart_prompt_mode')).toBe('custom')
    expect(localStorage.getItem('ia_custom_assistant_smart_task_prompt')).toBe('只给出三条行动项')
  })

  it('supports auto, confirm and off modes for smart answers', () => {
    const store = useCustomAssistantStore.getState()
    store.setSmartExecutionMode('confirm')
    store.receiveTrigger('需要确认的问题', 'question')
    let state = useCustomAssistantStore.getState()
    expect(state.smartExecutionMode).toBe('confirm')
    expect(state.pendingSmartTriggers).toHaveLength(1)
    expect(localStorage.getItem('ia_custom_assistant_smart_execution_mode')).toBe('confirm')

    state.setSmartExecutionMode('auto')
    state.receiveTrigger('自动执行的问题', 'question')
    state = useCustomAssistantStore.getState()
    expect(state.smartExecutionMode).toBe('auto')
    expect(state.pendingSmartTriggers).toHaveLength(1)

    state.setSmartExecutionMode('off')
    expect(useCustomAssistantStore.getState().smartExecutionMode).toBe('off')
  })
})
