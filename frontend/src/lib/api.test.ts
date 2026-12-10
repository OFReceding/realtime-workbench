import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, getErrorMessage } from './api'

function jsonResponse(body: unknown, init: ResponseInit) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
}

describe('api error handling', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('posts custom assistant tasks to the registered API route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(
      { ok: true, job_id: 'job-1' },
      { status: 200 },
    ))
    vi.stubGlobal('fetch', fetchMock)

    await expect(api.runCustomTask('翻译成中文', 'hello', 'base')).resolves.toEqual({
      ok: true,
      job_id: 'job-1',
    })
    const [url, options] = fetchMock.mock.calls[0]
    expect(String(url)).toContain('/api/custom-task')
    expect(options).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        instruction: '翻译成中文',
        context: 'hello',
        lane: 'base',
        engine: 'chat',
        translation_target: 'auto',
        source_text: '',
        answer_profile: 'custom',
        system_prompt_override: '',
        context_options: {
          resume: false,
          job_description: false,
          knowledge_base: true,
          previous_answers: false,
          candidate_answers: true,
        },
      }),
    })
  })

  it('passes an uploaded screenshot through the unified custom-task route', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(
      { ok: true, job_id: 'job-image' },
      { status: 200 },
    ))
    vi.stubGlobal('fetch', fetchMock)

    await api.runCustomTask(
      '解释截图中的题目',
      'meeting context',
      'manual',
      null,
      'chat',
      'auto',
      null,
      '解释截图中的题目',
      'meeting',
      {
        resume: false,
        jobDescription: false,
        knowledgeBase: true,
        previousAnswers: false,
        candidateAnswers: true,
      },
      ['data:image/png;base64,AAAA'],
    )

    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.images).toEqual(['data:image/png;base64,AAAA'])
    expect(body.answer_profile).toBe('meeting')
  })

  it('formats FastAPI validation detail arrays into readable field messages', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      jsonResponse(
        {
          detail: [
            {
              loc: ['body', 'screen_capture_region'],
              msg: 'Input should be one of full,left_half',
            },
          ],
        },
        { status: 422, statusText: 'Unprocessable Entity' },
      ),
    ))

    await expect(api.getConfig()).rejects.toThrow(
      '请求失败 (422): body.screen_capture_region: Input should be one of full,left_half',
    )
  })

  it('keeps non-json server failures actionable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response('upstream gateway timeout', { status: 504, statusText: 'Gateway Timeout' }),
    ))

    await expect(api.getConfig()).rejects.toThrow(
      '请求失败 (504): upstream gateway timeout',
    )
  })

  it('normalizes network failures to a product-facing backend message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(api.getConfig()).rejects.toThrow(
      '无法连接后端服务，请确认应用服务已启动后重试',
    )
  })

  it('normalizes upload network failures to the same backend message', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(api.uploadResume(new File(['demo'], 'resume.pdf'))).rejects.toThrow(
      '无法连接后端服务，请确认应用服务已启动后重试',
    )
    await expect(api.kbUpload(new File(['demo'], 'notes.md'))).rejects.toThrow(
      '无法连接后端服务，请确认应用服务已启动后重试',
    )
  })

  it('extracts safe messages from unknown caught values', () => {
    expect(getErrorMessage(new Error('boom'))).toBe('boom')
    expect(getErrorMessage({ detail: 'backend says no' })).toBe('backend says no')
    expect(getErrorMessage(null, '兜底失败')).toBe('兜底失败')
  })
})
