import { useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { ArrowDown, ArrowUp, Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { QuizCode, QuizText } from '@/features/deepdive/components/quiz/QuizText'
import { instructionFor, moveItem, pickChoice, shownChoices } from '@/features/deepdive/quiz/answer'
import type { Answer } from '@/features/deepdive/quiz/score'
import type { QuizItem } from '@/features/deepdive/quiz/select'
import { cn } from '@/lib/utils'

type Props = {
  item: QuizItem
  answer: Answer | undefined
  number: number
  total: number
  onChange: (answer: Answer) => void
  /** Enter in the fill-in box. */
  onEnter?: () => void
  /** Focus moves here when the question changes. */
  headingRef?: Ref<HTMLHeadingElement>
}

/** One question with the input its type needs. Controlled: the answer lives in the quiz. */
export function QuestionCard({
  item,
  answer,
  number,
  total,
  onChange,
  onEnter,
  headingRef,
}: Props) {
  const { question } = item
  const headingId = `question-${question.id}`
  const ids = { prompt: `prompt-${question.id}`, instruction: `instruction-${question.id}` }

  return (
    <section aria-labelledby={headingId} className="space-y-5">
      <div className="space-y-3">
        <h2
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          aria-describedby={ids.prompt}
          className="text-xs font-medium uppercase tracking-wide text-muted-foreground outline-none"
        >
          Question {number} of {total}
        </h2>
        <div id={ids.prompt}>
          <QuizText text={question.prompt} className="text-base leading-7" />
        </div>
        {question.code && <QuizCode lang={question.code.lang} text={question.code.text} />}
        <p id={ids.instruction} className="text-sm text-muted-foreground">
          {instructionFor(question)}
        </p>
      </div>
      <AnswerInput item={item} answer={answer} onChange={onChange} onEnter={onEnter} ids={ids} />
    </section>
  )
}

/** Markdown choice text as plain words, for labels and announcements. */
const plain = (text: string) => text.replace(/[`*_]/g, '')

function AnswerInput({
  item,
  answer,
  onChange,
  onEnter,
  ids,
}: Omit<Props, 'number' | 'total' | 'headingRef'> & {
  ids: { prompt: string; instruction: string }
}) {
  const { question } = item
  const choiceRefs = useRef<Array<HTMLButtonElement | null>>([])
  const [announcement, setAnnouncement] = useState('')

  if (question.type === 'fill') {
    return (
      <Input
        aria-label="Your answer"
        aria-describedby={`${ids.prompt} ${ids.instruction}`}
        autoComplete="off"
        spellCheck={false}
        value={answer?.type === 'fill' ? answer.text : ''}
        onChange={(event) => onChange({ type: 'fill', text: event.target.value })}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            onEnter?.()
          }
        }}
        className="max-w-md font-mono"
      />
    )
  }

  if (question.type === 'order') {
    const order = answer?.type === 'order' ? answer.order : item.choiceOrder
    // Buttons at the ends stay focusable (aria-disabled), so focus isn't lost
    // when an item reaches the top or bottom.
    const move = (position: number, to: number) => {
      if (to < 0 || to >= order.length) return
      onChange({ type: 'order', order: moveItem(order, position, to) })
      setAnnouncement(
        `Moved "${plain(question.choices[order[position]])}" to position ${to + 1} of ${order.length}.`
      )
    }
    const moveButton =
      'aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-transparent'
    return (
      <>
        <ol className="space-y-2" aria-labelledby={ids.prompt} aria-describedby={ids.instruction}>
          {order.map((original, position) => (
            <li
              key={original}
              className="flex items-center gap-3 rounded-lg border bg-card px-3 py-2 text-sm"
            >
              <span className="w-5 text-right font-mono text-xs text-muted-foreground">
                {position + 1}
              </span>
              <QuizText text={question.choices[original]} inline className="flex-1" />
              <div className="flex gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move "${plain(question.choices[original])}" up`}
                  aria-disabled={position === 0}
                  className={moveButton}
                  onClick={() => move(position, position - 1)}
                >
                  <ArrowUp />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Move "${plain(question.choices[original])}" down`}
                  aria-disabled={position === order.length - 1}
                  className={moveButton}
                  onClick={() => move(position, position + 1)}
                >
                  <ArrowDown />
                </Button>
              </div>
            </li>
          ))}
        </ol>
        <p aria-live="polite" className="sr-only">
          {announcement}
        </p>
      </>
    )
  }

  const options =
    question.type === 'truefalse'
      ? [
          { label: 'True', selected: answer?.type === 'truefalse' && answer.value },
          { label: 'False', selected: answer?.type === 'truefalse' && !answer.value },
        ]
      : shownChoices(item).map(({ original, text }) => ({
          label: text,
          selected:
            answer?.type === 'multi'
              ? answer.choices.includes(original)
              : (answer?.type === 'single' || answer?.type === 'output') &&
                answer.choice === original,
        }))
  const isMulti = question.type === 'multi'
  const pick = (position: number) => {
    const next = pickChoice(item, answer, position)
    if (next) onChange(next)
  }
  // A radio group is one tab stop; the arrow keys move and select (WAI-ARIA
  // radio group pattern). Left and right stay free for moving between questions.
  const selected = options.findIndex((option) => option.selected)
  const tabStop = selected === -1 ? 0 : selected
  const onKeyDown = (event: KeyboardEvent, position: number) => {
    if (isMulti) return
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (step === 0) return
    event.preventDefault()
    const next = (position + step + options.length) % options.length
    pick(next)
    choiceRefs.current[next]?.focus()
  }

  return (
    <div
      role={isMulti ? 'group' : 'radiogroup'}
      aria-labelledby={ids.prompt}
      aria-describedby={ids.instruction}
      className="space-y-2"
    >
      {options.map((option, position) => (
        <button
          key={position}
          ref={(element) => {
            choiceRefs.current[position] = element
          }}
          type="button"
          role={isMulti ? 'checkbox' : 'radio'}
          aria-checked={Boolean(option.selected)}
          tabIndex={isMulti || position === tabStop ? 0 : -1}
          onKeyDown={(event) => onKeyDown(event, position)}
          onClick={() => pick(position)}
          className={cn(
            'flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50',
            option.selected && 'border-primary bg-primary/5 hover:bg-primary/10'
          )}
        >
          <span
            aria-hidden
            className={cn(
              'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border font-mono text-[0.7rem] text-muted-foreground',
              isMulti ? 'rounded' : 'rounded-full',
              option.selected && 'border-primary bg-primary text-primary-foreground'
            )}
          >
            {option.selected && isMulti ? <Check className="h-3 w-3" /> : position + 1}
          </span>
          <QuizText text={option.label} inline className="flex-1 leading-6" />
        </button>
      ))}
    </div>
  )
}
