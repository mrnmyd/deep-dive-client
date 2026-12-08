export { pageHeadings } from '@/features/deepdive/utils/headings'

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
