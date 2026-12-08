import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'

export type PageHeading = { depth: number; text: string; slug: string }

// The same remark/rehype steps the reader uses (components/markdown-content.tsx),
// so these slugs are exactly the anchor ids on the page.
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

/** Every heading in a topic page, in order, with its anchor slug. */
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
