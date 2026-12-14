import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Session } from '@supabase/supabase-js'
import { ArrowDown, ArrowUp, Award, Check, ChevronLeft, ChevronRight, Download, Flame, LogIn, LogOut, Moon, Plus, Settings2, Sun, Trophy, X } from 'lucide-react'
import { getMonthDays, getMonthLabel, groupMonthWeeks, isFutureDate, isScheduledOn, localDateKey } from './lib/dates'
import type { Habit } from './lib/habits'
import { getHabitSchedule } from './lib/habits'
import { isAppData, loadLocalData, saveLocalData, type AppData } from './lib/data'
import { supabase } from './lib/supabase'
import { calculateMonthStats } from './lib/stats'
import { getGameStats } from './lib/game'
import { exportMonthCsv } from './lib/csv'

const ChartDisplay = lazy(() => import('./components/ChartDisplay'))
const client = supabase
const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const monthNames = Array.from({ length: 12 }, (_, month) =>
  new Intl.DateTimeFormat(undefined, { month: 'long' }).format(new Date(2024, month, 1)),
)

function App() {
  const [now, setNow] = useState(() => new Date())
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [appData, setAppData] = useState<AppData>(loadLocalData)
  const { habits, checks } = appData
  const [showArchived, setShowArchived] = useState(false)
  const [editing, setEditing] = useState<Habit | null>(null)
  const [name, setName] = useState('')
  const [emoji, setEmoji] = useState('✨')
  const [schedule, setSchedule] = useState<number[] | null>(null)
  const [adding, setAdding] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authError, setAuthError] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const [cloudReady, setCloudReady] = useState(false)
  const [syncStatus, setSyncStatus] = useState('Local only')
  const [theme, setTheme] = useState<'light' | 'dark'>(() => localStorage.getItem('daymark-theme') === 'dark' ? 'dark' : 'light')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [taskTitle, setTaskTitle] = useState('')
  const [taskTime, setTaskTime] = useState('')
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null)
  const dataRef = useRef(appData)
  const appDataSnapshot = useRef(JSON.stringify(appData))
  const suppressCloudWrite = useRef(false)
  const pendingOfflineChanges = useRef(false)
  const userId = session?.user.id

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    dataRef.current = appData
  }, [appData])

  useEffect(() => {
    const snapshot = JSON.stringify(appData)
    if (snapshot !== appDataSnapshot.current && userId && !navigator.onLine) {
      pendingOfflineChanges.current = true
    }
    appDataSnapshot.current = snapshot
  }, [appData, userId])

  useEffect(() => {
    saveLocalData(appData)
  }, [appData])

  useEffect(() => {
    localStorage.setItem('daymark-theme', theme)
  }, [theme])

  useEffect(() => {
    const updateOnline = () => setOnline(navigator.onLine)
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
    }
  }, [])

  useEffect(() => {
    if (!client) return
    let active = true
    client.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) setAuthError(error.message)
      setSession(data.session)
    })
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthError('')
    })
    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!client || !userId) {
      setCloudReady(false)
      setSyncStatus(client ? 'Local only' : 'Add Supabase settings')
      return
    }
    if (!online) {
      setSyncStatus('Offline · changes saved on this device')
      return
    }
    let active = true
    let channel: ReturnType<typeof client.channel> | undefined
    setCloudReady(false)
    setSyncStatus('Connecting…')
    const connect = async () => {
      if (pendingOfflineChanges.current) {
        const { error: saveError } = await client.from('user_data').upsert({
          user_id: userId,
          data: dataRef.current,
        })
        if (saveError) throw saveError
        pendingOfflineChanges.current = false
      } else {
        const { data: remote, error } = await client
          .from('user_data')
          .select('data')
          .eq('user_id', userId)
          .maybeSingle()
        if (error) throw error
        if (!active) return
        if (remote) {
          if (!isAppData(remote.data)) throw new Error('Cloud data is not in a supported format.')
          suppressCloudWrite.current = true
          setAppData(remote.data)
        } else {
          const { error: saveError } = await client.from('user_data').upsert({
            user_id: userId,
            data: dataRef.current,
          })
          if (saveError) throw saveError
        }
      }
      if (!active) return
      setCloudReady(true)
      setSyncStatus('Synced')
      channel = client
        .channel(`user-data-${userId}`)
        .on('postgres_changes', {
          event: 'UPDATE',
          schema: 'public',
          table: 'user_data',
          filter: `user_id=eq.${userId}`,
        }, (payload) => {
          const nextData: unknown = payload.new.data
          if (navigator.onLine && !pendingOfflineChanges.current && isAppData(nextData) && JSON.stringify(nextData) !== JSON.stringify(dataRef.current)) {
            suppressCloudWrite.current = true
            setAppData(nextData)
            setSyncStatus('Synced')
          }
        })
        .subscribe((status) => {
          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            setSyncStatus('Sync connection error')
          }
        })
    }
    connect().catch((error: Error) => {
      if (active) setSyncStatus(`Sync error: ${error.message}`)
    })
    return () => {
      active = false
      if (channel) void client.removeChannel(channel)
    }
  }, [online, userId])

  useEffect(() => {
    if (!client || !userId) return
    if (!online) {
      setSyncStatus('Offline · changes saved on this device')
      return
    }
    if (!cloudReady) return
    if (suppressCloudWrite.current) {
      suppressCloudWrite.current = false
      return
    }
    const timeout = window.setTimeout(async () => {
      setSyncStatus('Saving…')
      const { error } = await client.from('user_data').upsert({
        user_id: userId,
        data: appData,
      })
      if (!error) pendingOfflineChanges.current = false
      setSyncStatus(error ? `Sync error: ${error.message}` : 'Synced')
    }, 500)
    return () => window.clearTimeout(timeout)
  }, [appData, cloudReady, online, userId])

  const days = useMemo(() => getMonthDays(year, month), [year, month])
  const weeks = useMemo(() => groupMonthWeeks(days), [days])
  const visibleHabits = habits
    .filter((habit) => showArchived || (!habit.archived && !habit.deletedAt))
    .sort((a, b) => a.position - b.position)
  const todayKey = localDateKey(now)
  const currentLabel = getMonthLabel(year, month)
  const monthStats = useMemo(
    () => calculateMonthStats(year, month, habits, checks, todayKey),
    [year, month, habits, checks, todayKey],
  )
  const rankedHabits = [...monthStats.habits]
    .filter((stat) => stat.goal > 0)
    .sort((a, b) => b.percentage - a.percentage || b.actual - a.actual)
    .slice(0, 3)
  const moodSleepData = days.flatMap(({ day, dateKey }) => {
    const log = appData.dailyLogs[dateKey]
    return log && (log.mood !== null || log.sleep !== null)
      ? [{ day, mood: log.mood, sleep: log.sleep }]
      : []
  })
  const gameStats = useMemo(() => getGameStats(appData, todayKey), [appData, todayKey])
  const selectedTasks = selectedDate
    ? appData.tasks.filter((task) => task.date === selectedDate).sort((a, b) => a.time.localeCompare(b.time))
    : []

  function moveMonth(offset: number) {
    const next = new Date(year, month + offset, 1)
    setYear(next.getFullYear())
    setMonth(next.getMonth())
  }

  function openEditor(habit?: Habit) {
    setEditing(habit ?? null)
    setName(habit?.name ?? '')
    setEmoji(habit?.emoji ?? '✨')
    setSchedule(habit?.weekdays ?? null)
    setAdding(!habit)
  }

  function saveHabit() {
    const trimmed = name.trim()
    if (!trimmed) return
    if (editing) {
      setAppData((current) => ({ ...current, habits: current.habits.map((habit) =>
        habit.id === editing.id ? {
          ...habit,
          name: trimmed,
          emoji,
          weekdays: schedule,
          scheduleHistory: [
            ...habit.scheduleHistory.filter((version) => version.effectiveFrom !== todayKey),
            { effectiveFrom: todayKey, weekdays: schedule },
          ],
        } : habit,
      ) }))
    } else {
      setAppData((current) => ({ ...current, habits: [...current.habits, {
        id: crypto.randomUUID(),
        name: trimmed,
        emoji,
        weekdays: schedule,
        scheduleHistory: [{ effectiveFrom: todayKey, weekdays: schedule }],
        activityHistory: [],
        archived: false,
        position: current.habits.length,
        createdAt: todayKey,
        deletedAt: null,
      }] }))
    }
    setAdding(false)
    setEditing(null)
  }

  function reorder(habit: Habit, direction: -1 | 1) {
    const ordered = [...visibleHabits]
    const index = ordered.findIndex((item) => item.id === habit.id)
    const other = ordered[index + direction]
    if (!other) return
    setAppData((current) => ({ ...current, habits: current.habits.map((item) => {
      if (item.id === habit.id) return { ...item, position: other.position }
      if (item.id === other.id) return { ...item, position: habit.position }
      return item
    }) }))
  }

  function toggleCheck(habit: Habit, dateKey: string) {
    const key = `${habit.id}:${dateKey}`
    setAppData((current) => ({ ...current, checks: { ...current.checks, [key]: !current.checks[key] } }))
  }

  function openPlanner(dateKey: string) {
    setSelectedDate(dateKey)
    setTaskTitle('')
    setTaskTime('')
    setEditingTaskId(null)
  }

  function saveTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = taskTitle.trim()
    if (!selectedDate || !title) return
    if (editingTaskId) {
      setAppData((current) => ({ ...current, tasks: current.tasks.map((task) =>
        task.id === editingTaskId ? { ...task, title, time: taskTime } : task,
      ) }))
    } else {
      setAppData((current) => ({ ...current, tasks: [...current.tasks, {
        id: crypto.randomUUID(),
        date: selectedDate,
        title,
        time: taskTime,
        completed: false,
        createdAt: new Date().toISOString(),
      }] }))
    }
    setTaskTitle('')
    setTaskTime('')
    setEditingTaskId(null)
  }

  function downloadCsv() {
    const file = new Blob([exportMonthCsv(appData, year, month)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = `daymark-${year}-${String(month + 1).padStart(2, '0')}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  function updateDailyLog(dateKey: string, field: 'mood' | 'sleep', value: number | null) {
    setAppData((current) => {
      const currentLog = current.dailyLogs[dateKey] ?? { mood: null, sleep: null }
      return { ...current, dailyLogs: { ...current.dailyLogs, [dateKey]: { ...currentLog, [field]: value } } }
    })
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client) return
    setAuthError('')
    const result = authMode === 'signin'
      ? await client.auth.signInWithPassword({ email, password })
      : await client.auth.signUp({ email, password })
    if (result.error) {
      setAuthError(result.error.message)
      return
    }
    if (authMode === 'signup' && !result.data.session) {
      setAuthError('Check your email to confirm your account, then sign in.')
      return
    }
    setAuthOpen(false)
    setPassword('')
  }

  return (
    <main className={`mx-auto min-h-screen max-w-[1440px] px-4 py-6 sm:px-8 lg:px-10 ${theme === 'dark' ? 'dark-mode' : ''}`}>
      <header className="mb-8 flex items-center justify-between border-b border-neutral-200 pb-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-950 text-white">
            <span className="text-xl">✳</span>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-500">Personal OS</p>
            <h1 className="text-lg font-semibold tracking-tight">Daymark</h1>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-medium text-neutral-600 sm:flex">
            <span className={`h-2 w-2 rounded-full ${online ? 'bg-neutral-900' : 'bg-amber-500'}`} />
            {syncStatus}
          </div>
          {session ? (
            <button onClick={() => client?.auth.signOut()} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50">
              <LogOut size={14} /> Sign out
            </button>
          ) : (
            <button onClick={() => setAuthOpen(true)} disabled={!supabase} title={!supabase ? 'Add Supabase settings to enable account sync' : 'Sign in to sync your data'} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 disabled:opacity-50">
              <LogIn size={14} /> Sign in
            </button>
          )}
          <button aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="rounded-lg border border-neutral-200 bg-white p-2 text-neutral-700 hover:bg-neutral-50">
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>
        </div>
      </header>

      <section className="mb-6 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-sm text-neutral-500">Your small steps, all in one place.</p>
          <h2 className="text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">Make it a month.</h2>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label="Previous month" onClick={() => moveMonth(-1)} className="rounded-lg border border-neutral-200 bg-white p-2 hover:bg-neutral-100">
            <ChevronLeft size={17} />
          </button>
          <select aria-label="Month" value={month} onChange={(event) => setMonth(Number(event.target.value))} className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium">
            {monthNames.map((label, index) => <option value={index} key={label}>{label}</option>)}
          </select>
          <select aria-label="Year" value={year} onChange={(event) => setYear(Number(event.target.value))} className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium">
            {Array.from({ length: 11 }, (_, index) => now.getFullYear() - 5 + index).map((value) => <option value={value} key={value}>{value}</option>)}
          </select>
          <button aria-label="Next month" onClick={() => moveMonth(1)} className="rounded-lg border border-neutral-200 bg-white p-2 hover:bg-neutral-100">
            <ChevronRight size={17} />
          </button>
          <button onClick={downloadCsv} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50">
            <Download size={14} /><span className="hidden sm:inline">Export CSV</span>
          </button>
        </div>
      </section>

      <section aria-label="Monthly dashboard" className="mb-6 space-y-4">
        <article className="flex flex-col gap-4 rounded-2xl border border-neutral-200 bg-neutral-950 p-5 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/10"><Award size={23} /></div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-400">Your progress</p>
              <h3 className="mt-1 text-lg font-semibold">Level {gameStats.level} <span className="text-xs font-normal text-neutral-400">· {gameStats.xp} XP</span></h3>
              <div className="mt-2 h-1.5 w-48 max-w-full overflow-hidden rounded-full bg-white/15">
                <div className="h-full rounded-full bg-white transition-all" style={{ width: `${gameStats.currentLevelXp}%` }} />
              </div>
              <p className="mt-1 text-[10px] text-neutral-400">{gameStats.nextLevelXp} XP to level {gameStats.level + 1}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {gameStats.badges.map((badge) => (
              <div key={badge.id} title={badge.description} className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${badge.unlocked ? 'border-white/30 bg-white/10' : 'border-white/10 opacity-40'}`}>
                <span aria-hidden="true">{badge.icon}</span>
                <span className="text-[10px] font-medium">{badge.name}</span>
              </div>
            ))}
          </div>
        </article>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { label: 'Monthly goal', value: monthStats.goal, note: 'scheduled checks' },
            { label: 'Completed', value: monthStats.completed, note: 'habits checked off' },
            { label: 'Left to go', value: monthStats.left, note: 'remaining this month' },
            { label: 'Completion', value: `${monthStats.percentage}%`, note: 'of your monthly goal' },
          ].map((metric) => (
            <article key={metric.label} className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-sm">
              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-neutral-500">{metric.label}</p>
              <p className="mt-2 text-2xl font-semibold tracking-tight">{metric.value}</p>
              <p className="mt-1 text-[11px] text-neutral-500">{metric.note}</p>
            </article>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
          <article className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="mb-3">
              <h3 className="text-sm font-semibold">Overall progress</h3>
              <p className="mt-1 text-xs text-neutral-500">A little progress adds up.</p>
            </div>
            <div className="flex items-center justify-center">
              {monthStats.goal > 0 ? (
                <div className="relative h-40 w-40">
                  <Suspense fallback={<div className="h-full w-full rounded-full bg-neutral-100" />}>
                    <ChartDisplay kind="donut" completed={monthStats.completed} left={monthStats.left} />
                  </Suspense>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-semibold tracking-tight">{monthStats.percentage}%</span>
                    <span className="text-[10px] text-neutral-500">complete</span>
                  </div>
                </div>
              ) : (
                <div className="flex h-40 flex-col items-center justify-center text-sm text-neutral-500">
                  <span className="mb-2 flex h-16 w-16 items-center justify-center rounded-full border-[10px] border-neutral-100"><span className="text-xl">—</span></span>
                  No scheduled checks
                </div>
              )}
            </div>
            <p className="text-center text-xs text-neutral-500">{monthStats.completed} of {monthStats.goal} scheduled check-ins</p>
          </article>

          <article className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="mb-3">
              <h3 className="text-sm font-semibold">Progress by week</h3>
              <p className="mt-1 text-xs text-neutral-500">Completed vs remaining scheduled check-ins.</p>
            </div>
            <div className="h-52">
              <Suspense fallback={<div className="h-full animate-pulse rounded-lg bg-neutral-100" />}>
                <ChartDisplay kind="weekly" weeks={monthStats.weeks} />
              </Suspense>
            </div>
          </article>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <article className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Habit progress</h3>
                <p className="mt-1 text-xs text-neutral-500">Month-to-date goals and completion.</p>
              </div>
              <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[10px] font-medium text-neutral-600">{monthStats.habits.filter((stat) => stat.goal > 0).length} tracked</span>
            </div>
            <div className="space-y-4">
              {monthStats.habits.filter((stat) => stat.goal > 0).length ? monthStats.habits.filter((stat) => stat.goal > 0).map((stat) => (
                <div key={stat.habit.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <span aria-hidden="true">{stat.habit.emoji}</span>
                      <span className="truncate text-xs font-medium">{stat.habit.name}</span>
                      {stat.streak > 1 && <span className="inline-flex items-center gap-0.5 text-[10px] text-neutral-500"><Flame size={11} />{stat.streak}</span>}
                    </div>
                    <span className="shrink-0 text-[10px] text-neutral-500">{stat.actual}/{stat.goal} · {stat.percentage}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                    <div className="h-full rounded-full bg-neutral-900 transition-all" style={{ width: `${stat.percentage}%` }} />
                  </div>
                  <p className="mt-1 text-right text-[9px] text-neutral-400">{stat.left} left</p>
                </div>
              )) : <p className="py-6 text-center text-xs text-neutral-500">Your habits will appear here when they have scheduled days.</p>}
            </div>
          </article>

          <div className="space-y-4">
            <article className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Trophy size={15} />
                <div>
                  <h3 className="text-sm font-semibold">Top habits</h3>
                  <p className="mt-1 text-xs text-neutral-500">Ranked by monthly completion rate.</p>
                </div>
              </div>
              {rankedHabits.length ? (
                <div className="space-y-2">
                  {rankedHabits.map((stat, index) => (
                    <div key={stat.habit.id} className="flex items-center gap-3 rounded-xl bg-neutral-50 px-3 py-2.5">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-900 text-[10px] font-semibold text-white">{index + 1}</span>
                      <span aria-hidden="true">{stat.habit.emoji}</span>
                      <span className="min-w-0 flex-1 truncate text-xs font-medium">{stat.habit.name}</span>
                      <span className="text-xs font-semibold">{stat.percentage}%</span>
                    </div>
                  ))}
                </div>
              ) : <p className="py-4 text-center text-xs text-neutral-500">Complete a scheduled habit to start your ranking.</p>}
            </article>

            <article className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div className="mb-3">
                <h3 className="text-sm font-semibold">Mood & sleep</h3>
                <p className="mt-1 text-xs text-neutral-500">Your daily check-ins over the month.</p>
              </div>
              {moodSleepData.length ? (
                <div className="h-40">
                  <Suspense fallback={<div className="h-full animate-pulse rounded-lg bg-neutral-100" />}>
                    <ChartDisplay kind="mood-sleep" entries={moodSleepData} />
                  </Suspense>
                </div>
              ) : <p className="py-6 text-center text-xs text-neutral-500">Mood and sleep trends show up after your first daily check-in.</p>}
              <div className="mt-2 flex justify-center gap-4 text-[10px] text-neutral-500"><span>● Mood / 10</span><span className="text-neutral-400">● Sleep / hours</span></div>
            </article>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-neutral-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-base font-semibold">{currentLabel}</h3>
            <p className="mt-0.5 text-xs text-neutral-500">{days.length} days · weeks start on the 1st</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setShowArchived((value) => !value)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 hover:bg-neutral-50">
              {showArchived ? 'Hide archived' : 'Show archived'}
            </button>
            <button onClick={() => openEditor()} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-700">
              <Plus size={14} /> Add habit
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse">
            <thead>
              <tr className="bg-neutral-50">
                <th rowSpan={2} className="sticky left-0 z-10 min-w-56 border-b border-r border-neutral-200 bg-neutral-50 px-4 py-2 text-left text-[10px] font-semibold uppercase tracking-[0.15em] text-neutral-500">Habit</th>
                {weeks.map(({ week, days: weekDays }) => (
                  <th key={week} colSpan={weekDays.length} className="border-b border-r border-neutral-200 px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
                    Week {week}
                  </th>
                ))}
              </tr>
              <tr className="bg-neutral-50">
                {days.map(({ day, weekday, dateKey }) => (
                  <th key={dateKey} className={`min-w-9 border-b border-r border-neutral-200 px-1 py-2 text-center ${dateKey === todayKey ? 'bg-neutral-900 text-white' : ''}`}>
                    <button onClick={() => openPlanner(dateKey)} aria-label={`Open planner for ${dateKey}`} title="Open daily planner" className="flex w-full flex-col items-center">
                      <span className={`block text-[9px] font-normal ${dateKey === todayKey ? 'text-neutral-300' : 'text-neutral-400'}`}>{weekdayNames[weekday]}</span>
                      <span className="text-[11px] font-semibold">{day}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleHabits.map((habit, index) => (
                <tr key={habit.id} className="group hover:bg-neutral-50/70">
                  <th scope="row" className="sticky left-0 z-[1] border-b border-r border-neutral-100 bg-white px-3 py-2 text-left group-hover:bg-neutral-50 sm:px-4">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="text-base" aria-hidden="true">{habit.emoji}</span>
                      <button onClick={() => openEditor(habit)} className={`min-w-0 flex-1 truncate text-left text-xs font-medium ${habit.archived ? 'text-neutral-400 line-through' : 'text-neutral-800'}`} title="Edit habit">{habit.name}</button>
                      <div className="hidden items-center gap-0.5 group-hover:flex">
                        <button aria-label={`Move ${habit.name} up`} onClick={() => reorder(habit, -1)} disabled={index === 0} className="rounded p-1 text-neutral-400 hover:bg-neutral-200 disabled:opacity-30"><ArrowUp size={12} /></button>
                        <button aria-label={`Move ${habit.name} down`} onClick={() => reorder(habit, 1)} disabled={index === visibleHabits.length - 1} className="rounded p-1 text-neutral-400 hover:bg-neutral-200 disabled:opacity-30"><ArrowDown size={12} /></button>
                      </div>
                    </div>
                  </th>
                  {days.map(({ weekday, dateKey }) => {
                    const checked = Boolean(checks[`${habit.id}:${dateKey}`])
                    const future = isFutureDate(dateKey, now)
                    const scheduled = isScheduledOn(getHabitSchedule(habit, dateKey), weekday)
                    const deleted = Boolean(habit.deletedAt && dateKey >= habit.deletedAt.slice(0, 10))
                    const archived = habit.archived && dateKey >= todayKey
                    return (
                      <td key={dateKey} className={`border-b border-r border-neutral-100 p-0.5 text-center ${dateKey === todayKey ? 'bg-neutral-50' : ''} ${!scheduled ? 'bg-neutral-50/50' : ''}`}>
                        <button
                          aria-label={`${habit.name}, ${dateKey}${checked ? ', completed' : ''}`}
                          aria-pressed={checked}
                          disabled={future || !scheduled || archived || deleted}
                          onClick={() => toggleCheck(habit, dateKey)}
                          className={`mx-auto flex h-6 w-6 items-center justify-center rounded-md transition ${checked ? 'bg-neutral-950 text-white' : 'bg-transparent'} ${future || !scheduled || archived || deleted ? 'cursor-not-allowed opacity-30' : 'hover:bg-neutral-200'}`}
                        >
                          {checked && <Check size={13} strokeWidth={2.5} />}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
              {visibleHabits.length === 0 && (
                <tr><td colSpan={days.length + 1} className="py-12 text-center text-sm text-neutral-500">No habits yet. Add one to begin.</td></tr>
              )}
              {selectedDate && createPortal(
                <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedDate(null) }}>
                  <section role="dialog" aria-modal="true" aria-labelledby="planner-dialog-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl">
                    <div className="mb-5 flex items-center justify-between">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-neutral-500">Daily planner</p>
                        <h2 id="planner-dialog-title" className="mt-1 text-lg font-semibold">
                          {new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(`${selectedDate}T12:00:00`))}
                        </h2>
                      </div>
                      <button aria-label="Close planner" onClick={() => setSelectedDate(null)} className="rounded-lg p-2 hover:bg-neutral-100"><X size={17} /></button>
                    </div>

                    <div className="mb-6">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="text-sm font-semibold">Tasks</h3>
                        <span className="text-[10px] text-neutral-500">{selectedTasks.filter((task) => task.completed).length}/{selectedTasks.length} done</span>
                      </div>
                      <div className="mb-4 space-y-2">
                        {selectedTasks.map((task) => (
                          <div key={task.id} className="flex items-center gap-2 rounded-xl border border-neutral-100 px-3 py-2">
                            <button aria-label={`${task.completed ? 'Mark incomplete' : 'Complete'} ${task.title}`} aria-pressed={task.completed} onClick={() => setAppData((current) => ({ ...current, tasks: current.tasks.map((item) => item.id === task.id ? { ...item, completed: !item.completed } : item) }))} className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${task.completed ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-300'}`}>
                              {task.completed && <Check size={12} />}
                            </button>
                            <button onClick={() => { setEditingTaskId(task.id); setTaskTitle(task.title); setTaskTime(task.time) }} className={`min-w-0 flex-1 truncate text-left text-xs ${task.completed ? 'text-neutral-400 line-through' : 'font-medium'}`}>{task.title}</button>
                            {task.time && <span className="text-[10px] text-neutral-500">{task.time}</span>}
                            <button aria-label={`Delete ${task.title}`} onClick={() => {
                              if (window.confirm(`Delete "${task.title}"?`)) setAppData((current) => ({ ...current, tasks: current.tasks.filter((item) => item.id !== task.id) }))
                            }} className="rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-red-600"><X size={13} /></button>
                          </div>
                        ))}
                        {!selectedTasks.length && <p className="py-2 text-xs text-neutral-500">No tasks planned for this day yet.</p>}
                      </div>
                      <form onSubmit={saveTask} className="flex flex-col gap-2 sm:flex-row">
                        <input aria-label="Task title" required maxLength={120} value={taskTitle} onChange={(event) => setTaskTitle(event.target.value)} placeholder="Add a task…" className="min-w-0 flex-1 rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
                        <input aria-label="Optional task time" type="time" value={taskTime} onChange={(event) => setTaskTime(event.target.value)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs" />
                        <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-semibold text-white">
                          {editingTaskId ? 'Save' : <><Plus size={13} /> Add</>}
                        </button>
                        {editingTaskId && <button type="button" onClick={() => { setEditingTaskId(null); setTaskTitle(''); setTaskTime('') }} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs">Cancel</button>}
                      </form>
                    </div>

                    <div className="border-t border-neutral-100 pt-4">
                      <h3 className="mb-3 text-sm font-semibold">Daily check-in</h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="text-xs font-medium text-neutral-600">
                          Mood · 1 to 10
                          <select value={appData.dailyLogs[selectedDate]?.mood ?? ''} onChange={(event) => updateDailyLog(selectedDate, 'mood', event.target.value ? Number(event.target.value) : null)} className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900">
                            <option value="">Not logged</option>
                            {Array.from({ length: 10 }, (_, index) => index + 1).map((score) => <option value={score} key={score}>{score} / 10</option>)}
                          </select>
                        </label>
                        <label className="text-xs font-medium text-neutral-600">
                          Hours of sleep
                          <input aria-label="Hours of sleep" type="number" min="0" max="24" step="0.25" placeholder="Not logged" value={appData.dailyLogs[selectedDate]?.sleep ?? ''} onChange={(event) => updateDailyLog(selectedDate, 'sleep', event.target.value ? Number(event.target.value) : null)} className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm text-neutral-900" />
                        </label>
                      </div>
                    </div>
                  </section>
                </div>
                , document.body,
              )}
              {authOpen && createPortal(
                <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/30 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false) }}>
                  <form onSubmit={submitAuth} role="dialog" aria-modal="true" aria-labelledby="auth-dialog-title" className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl">
                    <div className="mb-5 flex items-center justify-between">
                      <h2 id="auth-dialog-title" className="text-lg font-semibold">{authMode === 'signin' ? 'Welcome back' : 'Create your account'}</h2>
                      <button type="button" aria-label="Close dialog" onClick={() => setAuthOpen(false)} className="rounded-lg p-2 hover:bg-neutral-100"><X size={17} /></button>
                    </div>
                    <label htmlFor="account-email" className="mb-1 block text-xs font-medium text-neutral-600">Email</label>
                    <input id="account-email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} className="mb-3 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
                    <label htmlFor="account-password" className="mb-1 block text-xs font-medium text-neutral-600">Password</label>
                    <input id="account-password" type="password" autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} className="mb-4 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm" />
                    {authError && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{authError}</p>}
                    <button type="submit" className="w-full rounded-lg bg-neutral-950 px-4 py-2.5 text-sm font-semibold text-white">{authMode === 'signin' ? 'Sign in' : 'Create account'}</button>
                    <button type="button" onClick={() => { setAuthMode(authMode === 'signin' ? 'signup' : 'signin'); setAuthError('') }} className="mt-3 w-full text-center text-xs text-neutral-500 hover:text-neutral-900">
                      {authMode === 'signin' ? 'New here? Create an account' : 'Already registered? Sign in'}
                    </button>
                  </form>
                </div>
                , document.body,
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-neutral-200 px-5 py-3 text-[11px] text-neutral-500">
          <span>{visibleHabits.filter((habit) => !habit.archived && !habit.deletedAt).length} active habits</span>
          <span>Past days stay editable · future days are locked</span>
        </div>
      </section>

      {(adding || editing) && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/30 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setAdding(false); setEditing(null) } }}>
          <section role="dialog" aria-modal="true" aria-labelledby="habit-dialog-title" className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-5 shadow-xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 id="habit-dialog-title" className="text-lg font-semibold">{editing ? 'Edit habit' : 'New habit'}</h2>
              <button aria-label="Close dialog" onClick={() => { setAdding(false); setEditing(null) }} className="rounded-lg p-2 hover:bg-neutral-100"><X size={17} /></button>
            </div>
            <label className="mb-1 block text-xs font-medium text-neutral-600" htmlFor="habit-name">Habit name</label>
            <input id="habit-name" autoFocus maxLength={60} value={name} onChange={(event) => setName(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') saveHabit() }} className="mb-4 w-full rounded-lg border border-neutral-200 px-3 py-2 text-sm outline-none focus:border-neutral-500" />
            <label className="mb-1 block text-xs font-medium text-neutral-600" htmlFor="habit-emoji">Emoji</label>
            <input id="habit-emoji" maxLength={8} value={emoji} onChange={(event) => setEmoji(event.target.value)} className="mb-4 w-24 rounded-lg border border-neutral-200 px-3 py-2 text-center text-lg outline-none focus:border-neutral-500" />
            <p className="mb-2 text-xs font-medium text-neutral-600">Schedule</p>
            <div className="mb-5 flex flex-wrap gap-1.5">
              <button onClick={() => setSchedule(null)} className={`rounded-full border px-3 py-1.5 text-xs ${schedule === null ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-200'}`}>Every day</button>
              {weekdayNames.map((weekday, index) => (
                <button key={weekday} aria-pressed={schedule?.includes(index) ?? false} onClick={() => {
                  const selected = schedule ?? []
                  const next = selected.includes(index) ? selected.filter((day) => day !== index) : [...selected, index].sort()
                  setSchedule(next.length === 7 ? null : next)
                }} className={`h-8 w-9 rounded-full border text-xs ${(schedule?.includes(index) ?? false) ? 'border-neutral-950 bg-neutral-950 text-white' : 'border-neutral-200'}`}>{weekday[0]}</button>
              ))}
            </div>
            {editing && (
              <div className="mb-5 flex gap-2">
                <button onClick={() => { setAppData((current) => ({ ...current, habits: current.habits.map((habit) => habit.id === editing.id ? {
                  ...habit,
                  archived: !habit.archived,
                  activityHistory: [
                    ...habit.activityHistory.filter((version) => version.effectiveFrom !== todayKey),
                    { effectiveFrom: todayKey, active: habit.archived },
                  ],
                } : habit) })); setAdding(false); setEditing(null) }} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium hover:bg-neutral-50">{editing.archived ? 'Restore habit' : 'Archive habit'}</button>
                <button onClick={() => {
                  if (window.confirm(`Delete "${editing.name}"? Its earlier records will be kept.`)) {
                    setAppData((current) => ({ ...current, habits: current.habits.map((habit) => habit.id === editing.id ? { ...habit, deletedAt: todayKey } : habit) }))
                    setAdding(false); setEditing(null)
                  }
                }} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50">Delete</button>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button onClick={() => { setAdding(false); setEditing(null) }} className="rounded-lg border border-neutral-200 px-4 py-2 text-xs font-semibold">Cancel</button>
              <button onClick={saveHabit} disabled={!name.trim()} className="rounded-lg bg-neutral-950 px-4 py-2 text-xs font-semibold text-white disabled:opacity-40">Save habit</button>
            </div>
          </section>
        </div>
      )}
      <footer className="mt-5 flex items-center justify-between text-[11px] text-neutral-500">
        <span><Settings2 size={12} className="mr-1 inline" /> Designed for steady progress, not perfection.</span>
        <span>LOCAL TIME · {new Intl.DateTimeFormat(undefined, { timeZoneName: 'short' }).format(now)}</span>
      </footer>
    </main>
  )
}

export default App
