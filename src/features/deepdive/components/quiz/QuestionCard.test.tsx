import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import type { Answer } from '@/features/deepdive/quiz/score'
import type { QuizItem } from '@/features/deepdive/quiz/select'
import { QuestionCard } from './QuestionCard'

const single: QuizItem = {
  question: {
    id: 'pick-one',
    type: 'single',
    difficulty: 'recall',
    source: 'a',
    prompt: 'Which one?',
    choices: ['Alpha', 'Beta', 'Gamma'],
    answer: 1,
    explanation: 'Because.',
  },
  choiceOrder: [0, 1, 2],
}

const order: QuizItem = {
  question: {
    id: 'put-in-order',
    type: 'order',
    difficulty: 'apply',
    source: 'a',
    prompt: 'Put them in order.',
    choices: ['First', 'Second', 'Third'],
    explanation: 'Because.',
  },
  choiceOrder: [1, 0, 2],
}

function Harness({ item }: { item: QuizItem }) {
  const [answer, setAnswer] = useState<Answer | undefined>()
  return <QuestionCard item={item} answer={answer} number={1} total={1} onChange={setAnswer} />
}

describe('QuestionCard keyboard and screen-reader support', () => {
  test('a radio group is one tab stop named by the prompt; arrows move and select', () => {
    render(<Harness item={single} />)
    const group = screen.getByRole('radiogroup', { name: 'Which one?' })
    const radios = screen.getAllByRole('radio')
    expect(group).toBeTruthy()
    expect(radios.map((radio) => radio.tabIndex)).toEqual([0, -1, -1])

    radios[0].focus()
    fireEvent.keyDown(radios[0], { key: 'ArrowDown' })
    expect(radios[1].getAttribute('aria-checked')).toBe('true')
    expect(document.activeElement).toBe(radios[1])
    expect(radios.map((radio) => radio.tabIndex)).toEqual([-1, 0, -1])

    fireEvent.keyDown(radios[1], { key: 'ArrowUp' })
    fireEvent.keyDown(radios[0], { key: 'ArrowUp' })
    // Wraps from the first to the last.
    expect(radios[2].getAttribute('aria-checked')).toBe('true')
  })

  test('moving an item to the top keeps focus on its button and announces the move', () => {
    render(<Harness item={order} />)
    const up = screen.getByRole('button', { name: 'Move "First" up' })
    up.focus()
    fireEvent.click(up)
    const items = screen.getAllByRole('listitem').map((item) => item.textContent)
    expect(items[0]).toContain('First')
    expect(document.activeElement).toBe(up)
    expect(up.getAttribute('aria-disabled')).toBe('true')
    expect(screen.getByText('Moved "First" to position 1 of 3.')).toBeTruthy()

    // At the top, Up does nothing.
    fireEvent.click(up)
    expect(screen.getAllByRole('listitem')[0].textContent).toContain('First')
  })
})
