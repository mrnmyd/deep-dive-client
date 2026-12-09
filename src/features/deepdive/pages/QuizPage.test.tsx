import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { emptyGameState } from '@/features/deepdive/game/reducer'
import { emptyMastery } from '@/features/deepdive/game/srs'
import { loadBank } from '@/features/deepdive/quiz/load'
import { createQuiz, readSavedQuiz, writeSavedQuiz } from '@/features/deepdive/quiz/session'
import { useGameStore } from '@/features/deepdive/store/game.store'
import { useShortcutStore } from '@/stores/shortcuts.store'
import { QuizPage } from './QuizPage'

// Every topic has a bank now, so pretend topic_jvm doesn't, to test the empty state.
vi.mock('@/features/deepdive/quiz/banks', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/deepdive/quiz/banks')>()
  const missing = (topicId: string) => topicId === 'topic_jvm'
  return {
    ...actual,
    hasBank: (topicId: string) => !missing(topicId) && actual.hasBank(topicId),
    bankTopicIds: () => actual.bankTopicIds().filter((topicId) => !missing(topicId)),
    loadBankText: (topicId: string) =>
      missing(topicId) ? Promise.resolve(null) : actual.loadBankText(topicId),
  }
})

const TOPIC = 'topic_caching'
// Loading and parsing a bank can be slow when the whole suite runs in parallel.
const WAIT = { timeout: 5000 }

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/quiz/:topicId" element={<QuizPage />} />
        <Route path="/" element={<p>Reader</p>} />
      </Routes>
    </MemoryRouter>
  )

describe('QuizPage', () => {
  beforeEach(() => {
    useGameStore.setState({ game: emptyGameState() })
  })
  afterEach(() => {
    window.sessionStorage.clear()
    window.localStorage.clear()
  })

  test('a practice quiz runs to the results and is recorded as practice', async () => {
    renderAt(`/quiz/${TOPIC}?mode=practice`)
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }, WAIT))

    // The Start button is gone, so focus moves to the first question.
    expect(document.activeElement?.textContent).toBe('Question 1 of 10')
    expect(readSavedQuiz(TOPIC, 'practice')).not.toBeNull()

    // Submitting with gaps asks first.
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit quiz' })[0])
    expect(screen.getByRole('alert').textContent).toContain('unanswered')
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit anyway' })[0])

    expect(await screen.findByText(/of 10 correct/, undefined, WAIT)).toBe(document.activeElement)
    expect(screen.getByText('Practice only: no stage change.')).toBeTruthy()
    expect(screen.getAllByText(/Read this section:/)).toHaveLength(10)
    expect(readSavedQuiz(TOPIC, 'practice')).toBeNull()

    const { game } = useGameStore.getState()
    expect(game.attempts).toHaveLength(1)
    expect(game.attempts[0]).toMatchObject({ topicId: TOPIC, kind: 'practice', total: 10 })
  })

  test('number keys pick the choice shown at that position', async () => {
    const result = await loadBank(TOPIC)
    if (!result.ok) throw new Error('bank failed to load')
    const question = result.bank.questions.find((entry) => entry.type === 'single')!
    if (question.type !== 'single') throw new Error('expected a single-choice question')
    const choiceOrder = question.choices.map((_, index) => index).reverse()
    writeSavedQuiz(createQuiz(TOPIC, 'practice', [{ question, choiceOrder }], Date.now()))

    renderAt(`/quiz/${TOPIC}?mode=practice`)
    await screen.findByText('Question 1 of 1', undefined, WAIT)
    const binding = useShortcutStore.getState().groups.quiz.find((entry) => entry.keys === '2')!
    act(() => binding.handler(new KeyboardEvent('keydown', { key: '2' })))

    expect(readSavedQuiz(TOPIC, 'practice')!.answers[question.id]).toEqual({
      type: 'single',
      choice: choiceOrder[1],
    })
    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(
      radios.map((_, position) => String(position === 1))
    )
  })

  test('a reload resumes the quiz where it was', async () => {
    const result = await loadBank(TOPIC)
    if (!result.ok) throw new Error('bank failed to load')
    const items = result.bank.questions.slice(0, 3).map((question) => ({
      question,
      choiceOrder: 'choices' in question ? question.choices.map((_, index) => index).reverse() : [],
    }))
    writeSavedQuiz({ ...createQuiz(TOPIC, 'clear', items, Date.now()), index: 2 })

    renderAt(`/quiz/${TOPIC}?mode=clear`)
    expect(await screen.findByText('Question 3 of 3', undefined, WAIT)).toBeTruthy()
  })

  test('the clear quiz refuses a topic that is already cleared', async () => {
    useGameStore.setState({
      game: {
        ...emptyGameState(),
        topics: {
          [TOPIC]: { ...emptyMastery(), state: 'cleared', stage: 1, dueDay: '2099-01-01' },
        },
      },
    })
    renderAt(`/quiz/${TOPIC}?mode=clear`)
    expect(
      await screen.findByText('You have already cleared this topic', undefined, WAIT)
    ).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Practice instead' }).getAttribute('href')).toBe(
      `/quiz/${TOPIC}?mode=practice`
    )
  })

  test('a topic without a bank says so', async () => {
    renderAt('/quiz/topic_jvm?mode=clear')
    expect(await screen.findByText('No quiz for this topic yet', undefined, WAIT)).toBeTruthy()
  })
})
