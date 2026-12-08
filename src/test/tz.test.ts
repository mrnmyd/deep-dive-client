import { expect, test } from 'vitest'
test('tests run in New York time', () => {
  expect(new Date(2026, 0, 1).getTimezoneOffset()).toBe(300)
  expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(240)
})
