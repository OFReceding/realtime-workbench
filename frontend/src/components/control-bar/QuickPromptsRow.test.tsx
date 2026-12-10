import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { QuickPromptsRow } from './QuickPromptsRow'

describe('QuickPromptsRow labels', () => {
  it('uses compact preset labels while keeping the full prompt as title', () => {
    const prompt = '根据当前问题给出 3 条自然、简洁、可直接说出口的回复。'
    render(
      <QuickPromptsRow
        prompts={[prompt]}
        labels={['直接回复']}
        onPick={vi.fn()}
      />,
    )

    const button = screen.getByRole('button', { name: '直接回复' })
    expect(button).toHaveAttribute('title', expect.stringContaining(prompt))
  })

  it('compacts long custom prompts for display', () => {
    render(
      <QuickPromptsRow
        prompts={['这是一个非常非常长的自定义快捷命令，后面还有很长的内容']}
        onPick={vi.fn()}
      />,
    )

    expect(screen.getByRole('button')).toHaveTextContent('这是一个非常非常长的…')
  })
})
