/**
 * The game day: the only place that turns a timestamp into a day.
 *
 * A day runs from 04:00 local time to 03:59 the next morning, so a session
 * that ends at 01:00 counts for the evening it started in. Days are
 * 'YYYY-MM-DD' strings. Day arithmetic works on calendar dates, never on
 * 86,400,000 ms steps, so days with a DST change are still one day long.
 */

export const DAY_START_HOUR = 4

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const pad = (value: number) => String(value).padStart(2, '0')

const parts = (day: string): [number, number, number] => {
  const match = DAY_PATTERN.exec(day)
  if (!match) throw new Error(`Not a day key: ${day}`)
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

const utcMidnight = (day: string) => {
  const [year, month, date] = parts(day)
  return Date.UTC(year, month - 1, date)
}

export const isDayKey = (value: string) => DAY_PATTERN.test(value)

/** The game day that the given moment belongs to, in local time. */
export function gameDay(at: number | Date = Date.now()): string {
  const moment = new Date(at)
  const calendarDay = `${moment.getFullYear()}-${pad(moment.getMonth() + 1)}-${pad(moment.getDate())}`
  return moment.getHours() < DAY_START_HOUR ? addDays(calendarDay, -1) : calendarDay
}

/** The day `amount` calendar days after `day` (negative goes back). */
export function addDays(day: string, amount: number): string {
  const [year, month, date] = parts(day)
  return new Date(Date.UTC(year, month - 1, date + amount)).toISOString().slice(0, 10)
}

/** Whole calendar days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / 86_400_000)
}

/** Local midnight of the day, for display and for date-fns formatting. */
export function dayToDate(day: string): Date {
  const [year, month, date] = parts(day)
  return new Date(year, month - 1, date)
}
