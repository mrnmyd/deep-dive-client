import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { CATALOG } from '@/features/deepdive/game/catalog'
import { addDays, gameDay } from '@/features/deepdive/game/day'
import { emptyGameState } from '@/features/deepdive/game/reducer'
import { emptyMastery } from '@/features/deepdive/game/srs'
import type { GameState } from '@/features/deepdive/game/types'
import { dispatchGame, useGameStore } from '@/features/deepdive/store/game.store'
import { TodayPage } from './TodayPage'

const renderToday = () =>
  render(
    <MemoryRouter>
      <TodayPage />
    </MemoryRouter>
  )

const quizzable = CATALOG.order.filter((id) => CATALOG.topics[id].hasQuiz)

describe('TodayPage', () => {
  beforeEach(() => useGameStore.setState({ game: emptyGameState() }))
  afterEach(() => window.localStorage.clear())

  test('a fresh start: level 1, no streak, Intern, Next up is the first topic', () => {
    dispatchGame({ type: 'DAY_OPENED' })
    renderToday()
    expect(screen.getByText('Intern')).toBeTruthy()
    expect(screen.getByText('0 days')).toBeTruthy()
    expect(screen.getByText('Nothing to review today.')).toBeTruthy()
    expect(screen.getByText('Next up')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Start/ })).toBeTruthy()
    // Standard intensity: three quests.
    expect(screen.getByText('0 of 3 done')).toBeTruthy()
  })

  test('due reviews are listed with a Start reviews button', () => {
    const today = gameDay()
    useGameStore.setState({
      game: {
        ...emptyGameState(),
        topics: {
          [quizzable[0]]: { ...emptyMastery(), state: 'cleared', stage: 1, dueDay: today },
        },
      },
    })
    dispatchGame({ type: 'DAY_OPENED' })
    renderToday()
    expect(screen.getByRole('link', { name: 'Start reviews' }).getAttribute('href')).toBe('/review')
    expect(screen.getByText('Pass the due review')).toBeTruthy()
  })

  test('a rank at risk says how long is left and which rusty topics to review', () => {
    const today = gameDay()
    const game: GameState = {
      ...emptyGameState(),
      topics: {
        [quizzable[0]]: {
          ...emptyMastery(),
          state: 'mastered',
          stage: 4,
          dueDay: addDays(today, -10),
        },
      },
      rank: { current: 'junior', atRiskSince: addDays(today, -2), history: [] },
      lastOpenedDay: today,
    }
    useGameStore.setState({ game })
    renderToday()
    const alert = screen.getByRole('region', { name: /rank is at risk/ })
    expect(alert.textContent).toContain('Your Junior rank is at risk')
    expect(alert.textContent).toContain('within 5 days')
    expect(within(alert).getByRole('link').getAttribute('href')).toBe(
      `/quiz/${quizzable[0]}?mode=review`
    )
  })
})
