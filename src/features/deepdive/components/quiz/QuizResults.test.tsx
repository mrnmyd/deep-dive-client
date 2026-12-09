import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, test } from 'vitest'
import { QuizResults, type QuizOutcome } from './QuizResults'

const outcome = (xp: QuizOutcome['xp']): QuizOutcome => ({
  requested: 'clear',
  kind: 'clear',
  passed: true,
  correct: 10,
  total: 10,
  lines: [{ tone: 'celebrate', text: 'Level 2!' }],
  xp,
})

const renderResults = (xp: QuizOutcome['xp']) =>
  render(
    <MemoryRouter>
      <QuizResults
        topicId="topic_jvm"
        topicTitle="JVM"
        items={[]}
        answers={{}}
        results={[]}
        outcome={outcome(xp)}
      />
    </MemoryRouter>
  )

describe('QuizResults XP panel', () => {
  test('shows the total, each award and the level progress', () => {
    renderResults({
      earned: 50,
      total: 120,
      items: [
        { amount: 30, label: 'Topic cleared' },
        { amount: 20, label: 'First-try bonus' },
      ],
    })
    expect(screen.getByText('+50 XP')).toBeTruthy()
    expect(screen.getByText('+30 · Topic cleared')).toBeTruthy()
    expect(screen.getByText('+20 · First-try bonus')).toBeTruthy()
    // Level 2 starts at 100 XP and level 3 at 300.
    expect(screen.getByText('Level 2 · 180 XP to level 3')).toBeTruthy()
    expect(screen.getByText('Level 2!')).toBeTruthy()
  })

  test('is left out when nothing was earned', () => {
    renderResults({ earned: 0, total: 0, items: [] })
    expect(screen.queryByText(/XP to level/)).toBeNull()
  })
})
