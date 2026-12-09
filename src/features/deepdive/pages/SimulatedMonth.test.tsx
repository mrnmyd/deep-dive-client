import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { GAME_CONFIG } from '@/features/deepdive/game/config'
import { simulateMonth } from '@/features/deepdive/game/simulate-month.fixture'
import { levelFor } from '@/features/deepdive/game/xp'
import { useGameStore } from '@/features/deepdive/store/game.store'
import { ProfilePage } from './ProfilePage'
import { TodayPage } from './TodayPage'

/** Phase 4 "done when": the screens show the simulated month correctly. */

const { state } = simulateMonth()
const level = levelFor(state.xp.total, GAME_CONFIG)

const renderPage = (page: React.ReactNode) => render(<MemoryRouter>{page}</MemoryRouter>)

describe('the simulated month on screen', () => {
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 4, 31, 21))
  })
  afterAll(() => vi.useRealTimers())
  beforeEach(() => useGameStore.setState({ game: state }))

  test('Today: level, a 30-day streak, Junior, and every quest done', () => {
    renderPage(<TodayPage />)
    expect(screen.getByText(String(level))).toBeTruthy()
    expect(screen.getByText(`${state.xp.total.toLocaleString()} XP`, { exact: false })).toBeTruthy()
    expect(screen.getByText('30 days')).toBeTruthy()
    expect(screen.getByText(/2 of 2 freezes · longest 30/)).toBeTruthy()
    expect(screen.getByText('Junior')).toBeTruthy()
    expect(screen.getByText('3 of 3 done')).toBeTruthy()
    expect(screen.getByText('Nothing to review today.')).toBeTruthy()
  })

  test('Profile: Junior on the ladder, what Mid-level needs, XP and mastery by paper', () => {
    renderPage(<ProfilePage />)
    const ladder = screen.getByRole('list', { name: 'Rank ladder' })
    expect(within(ladder).getByText('Junior').getAttribute('aria-current')).toBe('step')
    expect(screen.getByText('To reach Mid-level')).toBeTruthy()
    expect(screen.getByText('(done)')).toBeTruthy()
    expect(screen.getByText('(2 of 4)')).toBeTruthy()

    // The chart covers 2–31 May, so the 1st's XP is outside it.
    const last30 = state.xp.total - (state.xp.daily['2026-05-01'] ?? 0)
    expect(screen.getByText(`${last30.toLocaleString()} XP in the last 30 days`)).toBeTruthy()
    // Every Backend core topic was cleared by the 17th and mastered by the 28th;
    // three Frontend topics were cleared by the 20th.
    expect(screen.getByText(/^100% mastered · 16 mastered, 16 cleared of 16$/)).toBeTruthy()
    expect(screen.getByText(/· 3 mastered, 12 cleared of/)).toBeTruthy()
  })
})
