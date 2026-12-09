import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { MarkdownContent } from './markdown-content'

const fence = (lang: string, code: string) => `\`\`\`${lang}\n${code}\n\`\`\``

describe('MarkdownContent code blocks', () => {
  test('a known language is highlighted, and Copy copies the plain code', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    const { container } = render(
      <MarkdownContent content={fence('java', 'public class A { int x = 1; }')} />
    )
    const code = container.querySelector('code.hljs')!
    expect(code.classList).toContain('language-java')
    expect(code.querySelector('.hljs-keyword')?.textContent).toBe('public')

    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }))
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('public class A { int x = 1; }\n'))
  })

  test('aliases work (tsx), and an unknown language is left as plain text', () => {
    const { container } = render(
      <MarkdownContent
        content={`${fence('tsx', 'const a = <b />')}\n\n${fence('promql', 'rate(x[5m])')}`}
      />
    )
    const [tsx, promql] = container.querySelectorAll('pre code')
    expect(tsx.classList).toContain('hljs')
    expect(promql.classList).not.toContain('hljs')
    expect(promql.textContent).toBe('rate(x[5m])\n')
  })
})
