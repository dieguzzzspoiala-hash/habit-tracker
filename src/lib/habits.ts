export type Habit = {
  id: string
  name: string
  emoji: string
  weekdays: number[] | null
  scheduleHistory: { effectiveFrom: string; weekdays: number[] | null }[]
  activityHistory: { effectiveFrom: string; active: boolean }[]
  archived: boolean
  position: number
  createdAt: string
  deletedAt: string | null
}

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

const starterNames = [
  ['Wake up early', '🌅'],
  ['Gym', '🏋️'],
  ['Reading / Learning', '📚'],
  ['French practice', '🇫🇷'],
  ['Day planning', '📝'],
  ['Project work', '💻'],
  ['Social media detox', '📵'],
  ['Goal journaling', '✍️'],
]

export function createStarterHabits(createdAt = `${dateKey(new Date()).slice(0, 7)}-01`): Habit[] {
  return starterNames.map(([name, emoji], position) => ({
    id: `starter-${position + 1}`,
    name,
    emoji,
    weekdays: null,
    scheduleHistory: [{ effectiveFrom: createdAt, weekdays: null }],
    activityHistory: [],
    archived: false,
    position,
    createdAt,
    deletedAt: null,
  }))
}

export function getHabitSchedule(habit: Habit, dateKey: string): number[] | null {
  const version = habit.scheduleHistory
    .filter((version) => version.effectiveFrom <= dateKey)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]
  return version ? version.weekdays : habit.weekdays
}

export function isHabitActiveOn(habit: Habit, dateKey: string): boolean {
  if (dateKey < habit.createdAt.slice(0, 10)) return false
  if (habit.deletedAt && dateKey >= habit.deletedAt.slice(0, 10)) return false
  return habit.activityHistory
    .filter((version) => version.effectiveFrom <= dateKey)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0]?.active ?? true
}
