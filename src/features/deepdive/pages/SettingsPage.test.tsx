import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { emptyGameState } from '@/features/deepdive/game/reducer'
import { useGameStore } from '@/features/deepdive/store/game.store'
import { SettingsPage } from './SettingsPage'

const WAIT = { timeout: 5000 }

const renderSettings = () =>
  render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>
  )

describe('SettingsPage', () => {
  beforeEach(() => useGameStore.setState({ game: emptyGameState() }))
  afterEach(() => window.localStorage.clear())

  test('choosing an intensity changes the game setting', () => {
    renderSettings()
    const group = screen.getByRole('radiogroup', { name: 'Study intensity' })
    expect(
      within(group).getByRole('radio', { name: 'Standard' }).getAttribute('aria-checked')
    ).toBe('true')
    fireEvent.click(within(group).getByRole('radio', { name: 'Intense' }))
    expect(useGameStore.getState().game.settings.intensity).toBe('intense')
  })

  test('flagged questions are listed with their prompt and can be removed', async () => {
    useGameStore.setState({
      game: {
        ...emptyGameState(),
        flags: [
          {
            topicId: 'topic_collections',
            questionId: 'hashmap-power-of-two',
            at: Date.UTC(2026, 4, 1),
            note: 'Mentions Java 7 only',
          },
        ],
      },
    })
    renderSettings()
    expect(await screen.findByText(/capacity always a power of two/, undefined, WAIT)).toBeTruthy()
    expect(screen.getByText('Note: Mentions Java 7 only')).toBeTruthy()
    expect(
      screen.getByText('src/features/deepdive/content/quizzes/topic_collections.yaml')
    ).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: /Remove the flag on .* hashmap-power-of-two/ })
    )
    expect(useGameStore.getState().game.flags).toEqual([])
    expect(screen.getByText(/No flagged questions/)).toBeTruthy()
  })
})
