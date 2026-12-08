import { expect, test } from 'vitest'
import { mermaidBlocks, pageHeadings } from './markdown'

test('heading slugs match the reader (rehype-slug, GitHub style)', () => {
  const page = [
    '# Title',
    "## Kadane's algorithm — maximum subarray sum",
    '### The `equals` and `hashCode` contract',
    '## Common mistakes',
    '## Common mistakes',
    '```md',
    '## not a heading',
    '```',
  ].join('\n')
  expect(pageHeadings(page).map((heading) => [heading.depth, heading.slug])).toEqual([
    [1, 'title'],
    [2, 'kadanes-algorithm--maximum-subarray-sum'],
    [3, 'the-equals-and-hashcode-contract'],
    [2, 'common-mistakes'],
    [2, 'common-mistakes-1'],
  ])
})

test('finds mermaid blocks and their lines', () => {
  const page = 'intro\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\n```ts\nx\n```\n'
  expect(mermaidBlocks(page)).toEqual([{ line: 3, source: 'flowchart LR\n  A --> B\n' }])
})
