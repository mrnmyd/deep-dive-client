import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { addDays, gameDay } from '@/features/deepdive/game/day'
import { emptyGameState } from '@/features/deepdive/game/reducer'
import { emptyMastery } from '@/features/deepdive/game/srs'
import type { Stage, TopicMastery } from '@/features/deepdive/game/types'
import { useGameStore } from '@/features/deepdive/store/game.store'
import { ReviewSessionPage } from './ReviewSessionPage'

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

const WAIT = { timeout: 5000 }

const due = (stage: Stage, daysAgo: number): TopicMastery => ({
  ...emptyMastery(),
  state: 'cleared',
  stage,
  dueDay: addDays(gameDay(), -daysAgo),
})

const renderPage = () =>
  render(
    <MemoryRouter>
      <ReviewSessionPage />
    </MemoryRouter>
  )

describe('ReviewSessionPage', () => {
  afterEach(() => {
    window.sessionStorage.clear()
    window.localStorage.clear()
  })

  test('with nothing due it says so', () => {
    useGameStore.setState({ game: emptyGameState() })
    renderPage()
    expect(screen.getByRole('heading', { name: 'No reviews due' })).toBeTruthy()
  })

  test('runs the due reviews in order and sums them up', async () => {
    useGameStore.setState({
      game: {
        ...emptyGameState(),
        topics: {
          topic_caching: due(1, 0),
          topic_collections: due(2, 2),
          // Due, but its bank is mocked away above.
          topic_jvm: due(1, 0),
        },
      },
    })
    renderPage()

    expect(screen.getByRole('heading', { name: '2 reviews due' })).toBeTruthy()
    expect(screen.getByText('1 more due topic has no quiz yet')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Start reviews' }))

    // The more overdue topic comes first.
    expect(screen.getByText('Review 1 of 2')).toBeTruthy()
    expect(screen.getByRole('heading', { name: /^Collections:/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Skip for now' }))

    expect(screen.getByText('Review 2 of 2')).toBeTruthy()
    expect(document.activeElement?.tagName).toBe('H1')
    await screen.findByText('Question 1 of 5', undefined, WAIT)
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit quiz' })[0])
    fireEvent.click(screen.getAllByRole('button', { name: 'Submit anyway' })[0])

    expect(screen.getByRole('heading', { name: 'Reviews done' })).toBe(document.activeElement)
    expect(screen.getByText(/0 of 1 passed\. 1 skipped; it stays due\. \+\d+ XP\./)).toBeTruthy()

    const { game } = useGameStore.getState()
    expect(game.attempts).toMatchObject([{ topicId: 'topic_caching', kind: 'review' }])
    expect(game.topics.topic_collections.dueDay).toBe(addDays(gameDay(), -2))
  })
})
