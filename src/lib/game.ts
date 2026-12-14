import type { AppData } from './data'
import { getHabitSchedule, isHabitActiveOn } from './habits'
import { getHabitStreak } from './stats'
import { isScheduledOn } from './dates'

export type Badge = {
  id: string
  name: string
  description: string
  icon: string
  unlocked: boolean
}

function addLocalDays(dateKey: string, offset: number): string {
  const date = new Date(`${dateKey}T12:00:00`)
  date.setDate(date.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function getGameStats(data: AppData, today: string) {
  const completedEntries = Object.entries(data.checks).filter(([, completed]) => completed)
  const xp = completedEntries.length * 10
  const level = Math.floor(xp / 100) + 1
  const currentLevelXp = xp % 100
  const currentStreaks = data.habits.map((habit) => getHabitStreak(habit, data.checks, today))
  const longestCurrentStreak = Math.max(0, ...currentStreaks)
  const firstDay = data.habits.reduce((date, habit) => habit.createdAt.slice(0, 10) < date ? habit.createdAt.slice(0, 10) : date, today)
  let longestHistoricalStreak = 0
  let hasPerfectDay = false
  for (let dateKey = firstDay; dateKey <= today; dateKey = addLocalDays(dateKey, 1)) {
    const activeScheduled = data.habits.filter((habit) =>
      isHabitActiveOn(habit, dateKey) && isScheduledOn(getHabitSchedule(habit, dateKey), new Date(`${dateKey}T12:00:00`).getDay()),
    )
    if (activeScheduled.length && activeScheduled.every((habit) => data.checks[`${habit.id}:${dateKey}`])) hasPerfectDay = true
  }
  for (const habit of data.habits) {
    let streak = 0
    for (let dateKey = habit.createdAt.slice(0, 10); dateKey <= today; dateKey = addLocalDays(dateKey, 1)) {
      if (!isHabitActiveOn(habit, dateKey)) continue
      const weekday = new Date(`${dateKey}T12:00:00`).getDay()
      if (!isScheduledOn(getHabitSchedule(habit, dateKey), weekday)) continue
      if (data.checks[`${habit.id}:${dateKey}`]) {
        streak += 1
        longestHistoricalStreak = Math.max(longestHistoricalStreak, streak)
      } else {
        streak = 0
      }
    }
  }
  const badges: Badge[] = [
    { id: 'first-check', name: 'First step', description: 'Complete your first habit.', icon: '🌱', unlocked: completedEntries.length > 0 },
    { id: 'week-streak', name: 'One-week rhythm', description: 'Keep a habit streak for 7 scheduled days.', icon: '🔥', unlocked: longestHistoricalStreak >= 7 },
    { id: 'century', name: 'Century club', description: 'Earn 100 XP.', icon: '💯', unlocked: xp >= 100 },
    { id: 'perfect-day', name: 'All in', description: 'Complete every habit scheduled on a day.', icon: '✨', unlocked: hasPerfectDay },
  ]
  return {
    xp,
    level,
    currentLevelXp,
    nextLevelXp: 100 - currentLevelXp,
    longestCurrentStreak,
    longestHistoricalStreak,
    badges,
  }
}
