import { describe, expect, it } from 'vitest'
import { getMonthDays, groupMonthWeeks, isFutureDate, isScheduledOn, localDateKey } from './dates'

describe('calendar dates', () => {
  it('handles leap years and local weekday positions', () => {
    expect(getMonthDays(2024, 1)).toHaveLength(29)
    expect(getMonthDays(2025, 1)).toHaveLength(28)
    expect(getMonthDays(2024, 1)[0]).toEqual({
      day: 1,
      weekday: 4,
      dateKey: '2024-02-01',
    })
  })

  it('groups days into seven-day blocks beginning on the first', () => {
    const weeks = groupMonthWeeks(getMonthDays(2025, 0))
    expect(weeks.map(({ days }) => days.length)).toEqual([7, 7, 7, 7, 3])
    expect(weeks[0].days[0].day).toBe(1)
  })

  it('uses the device local date for future locking and schedules', () => {
    const today = new Date(2025, 5, 10, 23, 30)
    expect(localDateKey(today)).toBe('2025-06-10')
    expect(isFutureDate('2025-06-11', today)).toBe(true)
    expect(isFutureDate('2025-06-10', today)).toBe(false)
    expect(isScheduledOn(null, 2)).toBe(true)
    expect(isScheduledOn([1, 3, 5], 3)).toBe(true)
    expect(isScheduledOn([1, 3, 5], 4)).toBe(false)
  })
})
