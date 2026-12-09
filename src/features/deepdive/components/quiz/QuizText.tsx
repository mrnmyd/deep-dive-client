import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MarkdownContent } from '@/features/deepdive/components/markdown-content'
import { cn } from '@/lib/utils'

/**
 * Short markdown from a question bank: prompts, choices and explanations.
 * `inline` drops the paragraph wrapper so a choice sits on one line.
 */
export function QuizText({
  text,
  inline = false,
  className,
}: {
  text: string
  inline?: boolean
  className?: string
}) {
  const Wrapper = inline ? 'span' : 'div'
  return (
    <Wrapper className={cn('quiz-text', !inline && 'space-y-2', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => (inline ? <>{children}</> : <p>{children}</p>),
          pre: ({ children }) => (
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-sm [&_code]:bg-transparent [&_code]:p-0">
              {children}
            </pre>
          ),
          code: ({ children }) => (
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em]">
              {children}
            </code>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary underline underline-offset-2"
            >
              {children}
            </a>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
    </Wrapper>
  )
}

/** A question's code snippet, highlighted like the reader's code blocks. */
export function QuizCode({ lang, text }: { lang: string; text: string }) {
  const fence = text.includes('```') ? '~~~~' : '```'
  return <MarkdownContent content={`${fence}${lang}\n${text.replace(/\n$/, '')}\n${fence}`} />
}
