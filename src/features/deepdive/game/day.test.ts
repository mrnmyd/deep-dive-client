import { describe, expect, test } from 'vitest'
import { addDays, dayToDate, daysBetween, gameDay, isDayKey } from './day'

// Times are local to America/New_York (see src/test/setup.ts).
const local = (year: number, month: number, date: number, hour: number, minute = 0) =>
  new Date(year, month - 1, date, hour, minute)

describe('gameDay', () => {
  test('a day starts at 04:00, not midnight', () => {
    expect(gameDay(local(2026, 5, 12, 3, 59))).toBe('2026-05-11')
    expect(gameDay(local(2026, 5, 12, 4, 0))).toBe('2026-05-12')
  })

  test('01:00 belongs to the evening before', () => {
    expect(gameDay(local(2026, 5, 12, 1, 0))).toBe('2026-05-11')
    expect(gameDay(local(2026, 5, 11, 23, 30))).toBe('2026-05-11')
  })

  test('uses local time, not UTC', () => {
    // 22:00 in New York is already the next day in UTC.
    expect(gameDay(local(2026, 5, 11, 22, 0))).toBe('2026-05-11')
  })

  test('crosses month and year ends', () => {
    expect(gameDay(local(2027, 1, 1, 2, 0))).toBe('2026-12-31')
    expect(gameDay(local(2026, 3, 1, 0, 30))).toBe('2026-02-28')
  })

  test('spring-forward night (2026-03-08, 02:00 is skipped)', () => {
    expect(gameDay(local(2026, 3, 8, 1, 30))).toBe('2026-03-07')
    expect(gameDay(local(2026, 3, 8, 3, 30))).toBe('2026-03-07')
    expect(gameDay(local(2026, 3, 8, 4, 0))).toBe('2026-03-08')
  })

  test('fall-back night (2026-11-01, 01:00 happens twice)', () => {
    const firstOneAm = local(2026, 11, 1, 1, 30).getTime()
    const secondOneAm = firstOneAm + 60 * 60 * 1000
    expect(gameDay(firstOneAm)).toBe('2026-10-31')
    expect(gameDay(secondOneAm)).toBe('2026-10-31')
    expect(gameDay(local(2026, 11, 1, 4, 0))).toBe('2026-11-01')
  })

  test('accepts a timestamp number', () => {
    expect(gameDay(local(2026, 5, 12, 12, 0).getTime())).toBe('2026-05-12')
  })
})

describe('addDays', () => {
  test('moves by calendar days', () => {
    expect(addDays('2026-05-11', 1)).toBe('2026-05-12')
    expect(addDays('2026-05-11', -11)).toBe('2026-04-30')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })

  test('is not thrown off by DST changes', () => {
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08')
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02')
  })

  test('rejects a value that is not a day key', () => {
    expect(() => addDays('2026-5-1', 1)).toThrow()
  })
})

describe('daysBetween', () => {
  test('counts whole calendar days', () => {
    expect(daysBetween('2026-05-11', '2026-05-12')).toBe(1)
    expect(daysBetween('2026-05-12', '2026-05-11')).toBe(-1)
    expect(daysBetween('2026-05-11', '2026-05-11')).toBe(0)
    expect(daysBetween('2026-01-01', '2027-01-01')).toBe(365)
  })

  test('a DST day still counts as one day', () => {
    expect(daysBetween('2026-03-07', '2026-03-08')).toBe(1)
    expect(daysBetween('2026-03-08', '2026-03-09')).toBe(1)
    expect(daysBetween('2026-10-31', '2026-11-01')).toBe(1)
    expect(daysBetween('2026-11-01', '2026-11-02')).toBe(1)
  })
})

describe('helpers', () => {
  test('dayToDate gives local midnight', () => {
    const date = dayToDate('2026-03-08')
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([
      2026, 2, 8, 0,
    ])
  })

  test('isDayKey', () => {
    expect(isDayKey('2026-05-11')).toBe(true)
    expect(isDayKey('2026-05-11T00:00')).toBe(false)
  })
})
