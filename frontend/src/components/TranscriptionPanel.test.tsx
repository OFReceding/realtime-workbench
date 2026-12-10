import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import TranscriptionPanel from './TranscriptionPanel'
import { useInterviewStore } from '@/stores/configStore'
import { useCustomAssistantStore } from '@/stores/customAssistantStore'

function setScrollMetrics(el: HTMLElement, metrics: { scrollHeight: number; clientHeight: number; scrollTop: number }) {
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: metrics.scrollHeight })
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: metrics.clientHeight })
  el.scrollTop = metrics.scrollTop
}

describe('TranscriptionPanel auto-follow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Element.prototype.scrollTo = vi.fn(function scrollTo(this: Element, options?: ScrollToOptions | number) {
      if (typeof options === 'object' && typeof options.top === 'number') {
        ;(this as HTMLElement).scrollTop = options.top
      }
    }) as any
    useInterviewStore.setState({
      transcriptions: ['第一段', '第二段'],
      isRecording: true,
      audioLevel: 0,
      isTranscribing: false,
      config: { written_exam_mode: false },
    } as any)
    useCustomAssistantStore.setState({ tasks: [] })
  })

  it('does not force-scroll when the user is reviewing older transcription lines', async () => {
    render(<TranscriptionPanel />)

    const scroller = screen.getByLabelText('转写记录')
    setScrollMetrics(scroller, { scrollHeight: 1000, clientHeight: 240, scrollTop: 760 })
    await waitFor(() => expect(scroller.scrollTop).toBe(1000))
    scroller.scrollTop = 120
    fireEvent.scroll(scroller)

    expect(await screen.findByRole('button', { name: '回到最新转写' })).toBeInTheDocument()

    act(() => {
      useInterviewStore.getState().addTranscription('第三段')
    })

    await waitFor(() => expect(screen.getByText('第三段')).toBeInTheDocument())
    expect(scroller.scrollTop).toBe(120)
  })

  it('keeps following new transcription lines while the user is near the bottom', async () => {
    render(<TranscriptionPanel />)

    const scroller = screen.getByLabelText('转写记录')
    setScrollMetrics(scroller, { scrollHeight: 1000, clientHeight: 240, scrollTop: 760 })
    fireEvent.scroll(scroller)

    act(() => {
      useInterviewStore.getState().addTranscription('第三段')
    })

    await waitFor(() => expect(scroller.scrollTop).toBe(1000))
    expect(screen.queryByRole('button', { name: '回到最新转写' })).not.toBeInTheDocument()
  })

  it('lets the user jump back to the latest transcription', async () => {
    render(<TranscriptionPanel />)

    const scroller = screen.getByLabelText('转写记录')
    setScrollMetrics(scroller, { scrollHeight: 1000, clientHeight: 240, scrollTop: 760 })
    await waitFor(() => expect(scroller.scrollTop).toBe(1000))
    scroller.scrollTop = 120
    fireEvent.scroll(scroller)

    fireEvent.click(await screen.findByRole('button', { name: '回到最新转写' }))

    expect(scroller.scrollTop).toBe(1000)
    expect(screen.queryByRole('button', { name: '回到最新转写' })).not.toBeInTheDocument()
  })

  it('shows the first live partial before any final transcription exists', () => {
    useInterviewStore.setState({
      transcriptions: [],
      interviewerPartial: '第一道题正在识别',
    })

    render(<TranscriptionPanel />)

    expect(screen.getByText('第一道题正在识别')).toBeInTheDocument()
    expect(screen.queryByText('等待语音输入…')).not.toBeInTheDocument()
  })

  it('renders the base task result directly below its transcript segment', () => {
    useInterviewStore.setState({
      transcriptions: ['Hello everyone', 'Second segment'],
      interviewerPartial: '',
    })
    useCustomAssistantStore.setState({
      tasks: [{
        id: 'base-1',
        instruction: '翻译成中文',
        lane: 'base',
        output: '大家好',
        think: '',
        status: 'done',
        contextPreview: 'Hello everyone',
        anchorIndex: 0,
        sourceText: 'Hello everyone',
        createdAt: 1,
      }],
    })

    render(<TranscriptionPanel />)

    expect(screen.getByText('Hello everyone')).toBeInTheDocument()
    expect(screen.getByText('大家好')).toBeInTheDocument()
  })
})
