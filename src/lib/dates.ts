export type CalendarDay = {
  day: number
  weekday: number
  dateKey: string
}

export type CalendarWeek = {
  week: number
  days: CalendarDay[]
}

export function getMonthDays(year: number, month: number): CalendarDay[] {
  const count = new Date(year, month + 1, 0).getDate()
  return Array.from({ length: count }, (_, index) => {
    const day = index + 1
    const date = new Date(year, month, day)
    return {
      day,
      weekday: date.getDay(),
      dateKey: `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
    }
  })
}

export function groupMonthWeeks(days: CalendarDay[]): CalendarWeek[] {
  const weeks: CalendarWeek[] = []
  for (let index = 0; index < days.length; index += 7) {
    weeks.push({ week: weeks.length + 1, days: days.slice(index, index + 7) })
  }
  return weeks
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function isFutureDate(dateKey: string, today = new Date()): boolean {
  return dateKey > localDateKey(today)
}

export function isScheduledOn(weekdays: number[] | null, weekday: number): boolean {
  return weekdays === null || weekdays.includes(weekday)
}

export function getMonthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
    new Date(year, month, 1),
  )
}
