import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import type { PageHeading } from '@/features/deepdive/quiz/validate'

// The same remark/rehype steps the reader uses (components/markdown-content.tsx),
// so heading slugs here are exactly the anchor ids on the page.
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype).use(rehypeSlug)

type HastNode = {
  type: string
  tagName?: string
  value?: string
  properties?: { id?: unknown }
  children?: HastNode[]
}

const textOf = (node: HastNode): string =>
  node.type === 'text' ? (node.value ?? '') : (node.children ?? []).map(textOf).join('')

export function pageHeadings(markdown: string): PageHeading[] {
  const tree = processor.runSync(processor.parse(markdown)) as HastNode
  const headings: PageHeading[] = []
  const visit = (node: HastNode) => {
    const match = node.type === 'element' ? /^h([1-6])$/.exec(node.tagName ?? '') : null
    if (match) {
      headings.push({
        depth: Number(match[1]),
        text: textOf(node).trim(),
        slug: String(node.properties?.id ?? ''),
      })
      return
    }
    node.children?.forEach(visit)
  }
  visit(tree)
  return headings
}

/** Mermaid blocks with the line each starts on. */
export function mermaidBlocks(markdown: string): Array<{ line: number; source: string }> {
  const blocks: Array<{ line: number; source: string }> = []
  const pattern = /^```mermaid[^\S\n]*\n([\s\S]*?)^```/gm
  let match: RegExpExecArray | null
  while ((match = pattern.exec(markdown))) {
    blocks.push({ line: markdown.slice(0, match.index).split('\n').length, source: match[1] })
  }
  return blocks
}
