import { describe, expect, it } from 'vitest'
import { percentage, getStreak, getHabitStreak, calculateMonthStats } from './stats'
import { createStarterHabits } from './habits'

describe('dashboard calculations', () => {
  it('calculates bounded percentages and handles an empty goal', () => {
    expect(percentage(3, 4)).toBe(75)
    expect(percentage(8, 4)).toBe(100)
    expect(percentage(0, 0)).toBe(0)
  })

  it('counts a live streak through today or from yesterday when today is blank', () => {
    expect(getStreak(['2025-03-08', '2025-03-09', '2025-03-10'], '2025-03-10')).toBe(3)
    expect(getStreak(['2025-03-08', '2025-03-09'], '2025-03-10')).toBe(2)
    expect(getStreak(['2025-03-08'], '2025-03-10')).toBe(0)
  })

  it('keeps schedule edits from changing earlier goal counts', () => {
    const [habit] = createStarterHabits('2025-03-01')
    habit.scheduleHistory.push({ effectiveFrom: '2025-03-15', weekdays: [1] })
    habit.weekdays = [1]
    const stats = calculateMonthStats(2025, 2, [habit], {}, '2025-03-20')
    expect(stats.habits[0].goal).toBe(17)
    expect(stats.habits[0].actual).toBe(0)
  })

  it('counts streaks across scheduled weekdays, ignoring unscheduled days', () => {
    const [habit] = createStarterHabits('2025-03-01')
    habit.weekdays = [1, 3, 5]
    habit.scheduleHistory = [{ effectiveFrom: '2025-03-01', weekdays: [1, 3, 5] }]
    const checks = {
      [`${habit.id}:2025-03-10`]: true,
      [`${habit.id}:2025-03-07`]: true,
      [`${habit.id}:2025-03-05`]: true,
      [`${habit.id}:2025-03-03`]: true,
    }
    expect(getHabitStreak(habit, checks, '2025-03-10')).toBe(4)
  })
})
