import type { Ref } from 'react'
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

  return (
    <section aria-labelledby={headingId} className="space-y-5">
      <div className="space-y-3">
        <h2
          id={headingId}
          ref={headingRef}
          tabIndex={-1}
          className="text-xs font-medium uppercase tracking-wide text-muted-foreground outline-none"
        >
          Question {number} of {total}
        </h2>
        <QuizText text={question.prompt} className="text-base leading-7" />
        {question.code && <QuizCode lang={question.code.lang} text={question.code.text} />}
        <p className="text-sm text-muted-foreground">{instructionFor(question)}</p>
      </div>
      <AnswerInput item={item} answer={answer} onChange={onChange} onEnter={onEnter} />
    </section>
  )
}

function AnswerInput({
  item,
  answer,
  onChange,
  onEnter,
}: Omit<Props, 'number' | 'total' | 'headingRef'>) {
  const { question } = item

  if (question.type === 'fill') {
    return (
      <Input
        aria-label="Your answer"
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
    return (
      <ol className="space-y-2" aria-label="Items in your order">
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
                aria-label={`Move "${question.choices[original]}" up`}
                disabled={position === 0}
                onClick={() =>
                  onChange({ type: 'order', order: moveItem(order, position, position - 1) })
                }
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Move "${question.choices[original]}" down`}
                disabled={position === order.length - 1}
                onClick={() =>
                  onChange({ type: 'order', order: moveItem(order, position, position + 1) })
                }
              >
                <ArrowDown />
              </Button>
            </div>
          </li>
        ))}
      </ol>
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

  return (
    <div role={isMulti ? 'group' : 'radiogroup'} aria-label="Choices" className="space-y-2">
      {options.map((option, position) => (
        <button
          key={position}
          type="button"
          role={isMulti ? 'checkbox' : 'radio'}
          aria-checked={Boolean(option.selected)}
          onClick={() => {
            const next = pickChoice(item, answer, position)
            if (next) onChange(next)
          }}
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
