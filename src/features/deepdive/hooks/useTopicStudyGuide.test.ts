import { renderHook, waitFor } from '@testing-library/react'
import { expect, test } from 'vitest'
import { useTopicStudyGuide } from './useTopicStudyGuide'

test('loads a guide on demand, then serves it at once', async () => {
  const first = renderHook(() => useTopicStudyGuide('topic_jvm'))
  expect(first.result.current.status).toBe('loading')

  await waitFor(() => expect(first.result.current.status).toBe('ready'))
  const guide = first.result.current
  expect(guide.status === 'ready' && guide.markdown.length).toBeGreaterThan(1000)

  const second = renderHook(() => useTopicStudyGuide('topic_jvm'))
  expect(second.result.current.status).toBe('ready')
})

test('a topic with no guide file shows the missing-guide page', async () => {
  const { result } = renderHook(() => useTopicStudyGuide('topic_does_not_exist'))
  await waitFor(() => expect(result.current.status).toBe('ready'))
  const guide = result.current
  expect(guide.status === 'ready' && guide.markdown).toContain('Study guide missing')
})

test('switching topics does not show the previous guide', async () => {
  const { result, rerender } = renderHook(({ id }) => useTopicStudyGuide(id), {
    initialProps: { id: 'topic_jvm' },
  })
  await waitFor(() => expect(result.current.status).toBe('ready'))

  rerender({ id: 'topic_spring_boot_practice' })
  const guide = result.current
  if (guide.status === 'ready') expect(guide.markdown).toContain('Spring')
  await waitFor(() => expect(result.current.status).toBe('ready'))
})
