import { expect, test } from 'vitest'
import { bankTopicIds, hasBank } from './banks'
import { loadBank } from './load'

test('loads and validates a real bank, and reports a missing one', async () => {
  expect(hasBank('topic_collections')).toBe(true)
  expect(bankTopicIds()).toContain('topic_collections')
  const result = await loadBank('topic_collections')
  expect(result.ok && result.bank.questions.length).toBeGreaterThan(15)
  expect(await loadBank('topic_nope')).toEqual({ ok: false, reason: 'missing' })
})
