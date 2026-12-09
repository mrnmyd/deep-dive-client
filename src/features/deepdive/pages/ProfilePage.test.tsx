import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { addDays, gameDay } from '@/features/deepdive/game/day'
import { emptyGameState } from '@/features/deepdive/game/reducer'
import { emptyMastery } from '@/features/deepdive/game/srs'
import { useGameStore } from '@/features/deepdive/store/game.store'
import { ProfilePage } from './ProfilePage'

const renderProfile = () =>
  render(
    <MemoryRouter>
      <ProfilePage />
    </MemoryRouter>
  )

const quizzable = CATALOG.order.filter((id) => CATALOG.topics[id].hasQuiz)

describe('ProfilePage', () => {
  beforeEach(() => useGameStore.setState({ game: emptyGameState() }))
  afterEach(() => window.localStorage.clear())

  test('a fresh start: Intern, the Junior checklist, and empty charts', () => {
    renderProfile()
    const ladder = screen.getByRole('list', { name: 'Rank ladder' })
    expect(within(ladder).getByText('Intern').getAttribute('aria-current')).toBe('step')
    expect(screen.getByText('To reach Junior')).toBeTruthy()
    expect(screen.getByText(/8 core topics cleared/)).toBeTruthy()
    expect(screen.getByText('(0 of 8)')).toBeTruthy()
    expect(screen.getByText('Read, pass quizzes or log focus time to earn XP.')).toBeTruthy()
    expect(screen.getByText('No reviews due in the next 14 days')).toBeTruthy()
  })

  test('XP history and the review forecast summarize the game state', () => {
    const today = gameDay()
    useGameStore.setState({
      game: {
        ...emptyGameState(),
        xp: {
          total: 140,
          awarded: {},
          daily: { [today]: 40, [addDays(today, -3)]: 100, [addDays(today, -40)]: 999 },
        },
        topics: {
          [quizzable[0]]: { ...emptyMastery(), state: 'cleared', stage: 1, dueDay: today },
          [quizzable[1]]: {
            ...emptyMastery(),
            state: 'cleared',
            stage: 2,
            dueDay: addDays(today, 3),
          },
        },
      },
    })
    renderProfile()
    expect(screen.getByText('140 XP in the last 30 days')).toBeTruthy()
    expect(screen.getByText('2 reviews due in the next 14 days, 1 today')).toBeTruthy()
    const forecast = screen.getByRole('table', { name: 'Reviews due, next 14 days' })
    expect(within(forecast).getByRole('rowheader', { name: 'Today' })).toBeTruthy()
  })

  test('mastery by paper lists every paper with core topics', () => {
    renderProfile()
    const heading = screen.getByText('Mastery by paper')
    const card = heading.closest('[data-slot="card"]') as HTMLElement
    expect(within(card).getAllByText(/0% mastered/).length).toBe(
      new Set(
        CATALOG.order
          .filter((id) => CATALOG.topics[id].tier === 'core')
          .map((id) => CATALOG.topics[id].paperId)
      ).size
    )
  })
})
