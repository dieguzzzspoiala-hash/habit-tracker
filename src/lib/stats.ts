import { getMonthDays, isScheduledOn } from './dates'
import { getHabitSchedule, isHabitActiveOn, type Habit } from './habits'

export type HabitMonthStats = {
  habit: Habit
  goal: number
  actual: number
  left: number
  percentage: number
  streak: number
}

export type WeekMonthStats = {
  label: string
  goal: number
  completed: number
}

export type MonthStats = {
  goal: number
  completed: number
  left: number
  percentage: number
  habits: HabitMonthStats[]
  weeks: WeekMonthStats[]
}

export function percentage(completed: number, goal: number): number {
  if (goal <= 0) return 0
  return Math.min(100, Math.round((completed / goal) * 100))
}

export function getStreak(completedDates: Iterable<string>, today: string): number {
  const completed = new Set(completedDates)
  let date = new Date(`${today}T12:00:00`)
  if (!completed.has(today)) date.setDate(date.getDate() - 1)
  let streak = 0
  while (completed.has(localDateKey(date))) {
    streak += 1
    date.setDate(date.getDate() - 1)
  }
  return streak
}

export function getHabitStreak(habit: Habit, checks: Record<string, boolean>, today: string): number {
  const date = new Date(`${today}T12:00:00`)
  let streak = 0
  while (localDateKey(date) >= habit.createdAt.slice(0, 10)) {
    const dateKey = localDateKey(date)
    if (isHabitActiveOn(habit, dateKey) && isScheduledOn(getHabitSchedule(habit, dateKey), date.getDay())) {
      if (!checks[`${habit.id}:${dateKey}`]) break
      streak += 1
    }
    date.setDate(date.getDate() - 1)
  }
  return streak
}

function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function calculateMonthStats(
  year: number,
  month: number,
  habits: Habit[],
  checks: Record<string, boolean>,
  today: string,
): MonthStats {
  const days = getMonthDays(year, month)
  const weeks = Array.from({ length: Math.ceil(days.length / 7) }, (_, index) => ({
    label: `Week ${index + 1}`,
    goal: 0,
    completed: 0,
  }))
  const rows = habits.map((habit): HabitMonthStats => {
    let goal = 0
    let actual = 0
    for (const day of days) {
      if (!isHabitActiveOn(habit, day.dateKey)) continue
      if (!isScheduledOn(getHabitSchedule(habit, day.dateKey), day.weekday)) continue
      goal += 1
      const completed = Boolean(checks[`${habit.id}:${day.dateKey}`])
      const week = weeks[Math.floor((day.day - 1) / 7)]
      week.goal += 1
      if (completed) {
        actual += 1
        week.completed += 1
      }
    }
    return {
      habit,
      goal,
      actual,
      left: Math.max(goal - actual, 0),
      percentage: percentage(actual, goal),
      streak: getHabitStreak(habit, checks, today),
    }
  })
  const goal = rows.reduce((total, row) => total + row.goal, 0)
  const completed = rows.reduce((total, row) => total + row.actual, 0)
  return {
    goal,
    completed,
    left: Math.max(goal - completed, 0),
    percentage: percentage(completed, goal),
    habits: rows,
    weeks,
  }
}
