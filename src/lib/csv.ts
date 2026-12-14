import { getMonthDays, isScheduledOn } from './dates'
import { getHabitSchedule, isHabitActiveOn } from './habits'
import type { AppData } from './data'

function escapeCsv(value: string | number | boolean | null): string {
  const text = value === null ? '' : String(value)
  return `"${text.replaceAll('"', '""')}"`
}

export function exportMonthCsv(data: AppData, year: number, month: number): string {
  const rows: (string | number | boolean | null)[][] = [
    ['Date', 'Type', 'Habit or task', 'Status / value', 'Time'],
  ]
  for (const day of getMonthDays(year, month)) {
    for (const habit of data.habits) {
      if (!isHabitActiveOn(habit, day.dateKey)) continue
      if (!isScheduledOn(getHabitSchedule(habit, day.dateKey), day.weekday)) continue
      rows.push([day.dateKey, 'Habit', `${habit.emoji} ${habit.name}`, data.checks[`${habit.id}:${day.dateKey}`] ? 'Completed' : 'Not completed', null])
    }
    for (const task of data.tasks.filter((item) => item.date === day.dateKey)) {
      rows.push([day.dateKey, 'Task', task.title, task.completed ? 'Completed' : 'Not completed', task.time || null])
    }
    const log = data.dailyLogs[day.dateKey]
    if (log && (log.mood !== null || log.sleep !== null)) {
      rows.push([day.dateKey, 'Daily log', 'Mood', log.mood, null])
      rows.push([day.dateKey, 'Daily log', 'Sleep (hours)', log.sleep, null])
    }
  }
  return rows.map((row) => row.map(escapeCsv).join(',')).join('\r\n')
}
