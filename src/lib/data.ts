import { createStarterHabits, type Habit } from './habits'

export type PlannerTask = {
  id: string
  date: string
  title: string
  time: string
  completed: boolean
  createdAt: string
}

export type DailyLog = {
  mood: number | null
  sleep: number | null
}

export type AppData = {
  habits: Habit[]
  checks: Record<string, boolean>
  tasks: PlannerTask[]
  dailyLogs: Record<string, DailyLog>
}

export const STORAGE_KEY = 'daymark-data-v1'

export function createInitialData(): AppData {
  return { habits: createStarterHabits(), checks: {}, tasks: [], dailyLogs: {} }
}

export function isAppData(value: unknown): value is AppData {
  if (!value || typeof value !== 'object') return false
  const data = value as Record<string, unknown>
  return Array.isArray(data.habits)
    && Boolean(data.checks && typeof data.checks === 'object')
    && Array.isArray(data.tasks)
    && Boolean(data.dailyLogs && typeof data.dailyLogs === 'object')
}

export function loadLocalData(): AppData {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (!saved) return createInitialData()
  const parsed: unknown = JSON.parse(saved)
  if (!isAppData(parsed)) throw new Error('Saved Daymark data is not in a supported format.')
  return parsed
}

export function saveLocalData(data: AppData): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}
