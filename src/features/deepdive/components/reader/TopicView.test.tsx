import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { addDays, gameDay } from '@/features/deepdive/game/day'
import { emptyGameState } from '@/features/deepdive/game/reducer'
import { emptyMastery } from '@/features/deepdive/game/srs'
import { useGameStore } from '@/features/deepdive/store/game.store'
import { TopicView } from './TopicView'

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

const renderTopic = (topicId = TOPIC) =>
  render(
    <MemoryRouter>
      <TopicView topicId={topicId} onNavigate={() => {}} />
    </MemoryRouter>
  )

const mastery = () => useGameStore.getState().game.topics[TOPIC]

/** jsdom has no layout, so give the scroll container a size and scroll it. */
const scrollTo = (container: HTMLElement, share: number) => {
  Object.defineProperty(container, 'scrollHeight', { value: 1100, configurable: true })
  Object.defineProperty(container, 'clientHeight', { value: 100, configurable: true })
  container.scrollTop = share * 1000
  fireEvent.scroll(container)
}

describe('TopicView', () => {
  beforeEach(() => useGameStore.setState({ game: emptyGameState() }))
  afterEach(() => {
    vi.useRealTimers()
    window.localStorage.clear()
  })

  test('a new topic offers the clear quiz and practice, not "Mark done"', () => {
    renderTopic()
    expect(screen.getByRole('link', { name: /Take the clear quiz/ }).getAttribute('href')).toBe(
      `/quiz/${TOPIC}?mode=clear`
    )
    expect(screen.getByRole('link', { name: /Practice/ })).toBeTruthy()
    expect(screen.queryByText(/Mark done/)).toBeNull()
    expect(screen.getByRole('img', { name: 'New' })).toBeTruthy()
  })

  test('a due topic shows its stage and offers the review', () => {
    useGameStore.setState({
      game: {
        ...emptyGameState(),
        topics: {
          [TOPIC]: { ...emptyMastery(), state: 'cleared', stage: 2, dueDay: gameDay() },
        },
      },
    })
    renderTopic()
    expect(screen.getByRole('img', { name: 'Cleared, stage 2, review due' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Take the review/ }).getAttribute('href')).toBe(
      `/quiz/${TOPIC}?mode=review`
    )
    expect(screen.queryByRole('link', { name: /Take the clear quiz/ })).toBeNull()
  })

  test('a cleared topic not yet due says when its review is', () => {
    useGameStore.setState({
      game: {
        ...emptyGameState(),
        topics: {
          [TOPIC]: {
            ...emptyMastery(),
            state: 'cleared',
            stage: 1,
            dueDay: addDays(gameDay(), 1),
          },
        },
      },
    })
    renderTopic()
    expect(screen.getByText('Next review tomorrow.')).toBeTruthy()
  })

  test('a topic without a bank says its quiz is coming', () => {
    renderTopic('topic_jvm')
    expect(screen.getByText(/No quiz for this topic yet/)).toBeTruthy()
  })

  test('scrolling past 25% marks it Reading; reaching the end marks it read to the end', () => {
    const { container } = renderTopic()
    const scroller = container.firstElementChild as HTMLElement

    scrollTo(scroller, 0.1)
    expect(mastery()).toBeUndefined()
    scrollTo(scroller, 0.3)
    expect(mastery()).toMatchObject({ state: 'reading', readToEnd: false })
    scrollTo(scroller, 0.95)
    expect(mastery()).toMatchObject({ state: 'reading', readToEnd: true })
    expect(screen.getByText('Finished reading?')).toBeTruthy()
  })

  test('three minutes on the topic marks it Reading', () => {
    vi.useFakeTimers()
    renderTopic()
    act(() => vi.advanceTimersByTime(2 * 60_000))
    expect(mastery()).toBeUndefined()
    act(() => vi.advanceTimersByTime(60_000))
    expect(mastery()).toMatchObject({ state: 'reading' })
  })
})
