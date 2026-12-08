import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { problems } from '@/features/deepdive/data/problems'
import { emptyGameState } from '@/features/deepdive/game/reducer'
import { useGameStore } from '@/features/deepdive/store/game.store'
import { useProblemTracker } from './useDeepDive'

beforeEach(() => useGameStore.setState({ game: emptyGameState() }))
afterEach(() => window.localStorage.clear())

test('solving a problem pays its XP once, however often it is marked solved', () => {
  const problem = problems.find((entry) => entry.difficulty === 'Medium')!
  const { result } = renderHook(() => useProblemTracker())

  act(() => result.current.updateProblem(problem.id, 'attempted'))
  expect(useGameStore.getState().game.xp.total).toBe(0)

  act(() => result.current.updateProblem(problem.id, 'solved'))
  expect(useGameStore.getState().game.xp.awarded[`problem:${problem.id}`]).toBe(15)

  act(() => result.current.updateProblem(problem.id, 'needs_retry'))
  act(() => result.current.updateProblem(problem.id, 'solved'))
  expect(
    Object.keys(useGameStore.getState().game.xp.awarded).filter((id) => id.startsWith('problem:'))
  ).toEqual([`problem:${problem.id}`])
})
