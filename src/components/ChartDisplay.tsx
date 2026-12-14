import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { WeekMonthStats } from '../lib/stats'

type MoodSleepEntry = { day: number; mood: number | null; sleep: number | null }

type ChartDisplayProps =
  | { kind: 'donut'; completed: number; left: number }
  | { kind: 'weekly'; weeks: WeekMonthStats[] }
  | { kind: 'mood-sleep'; entries: MoodSleepEntry[] }

export default function ChartDisplay(props: ChartDisplayProps) {
  if (props.kind === 'donut') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={[{ value: props.completed }, { value: props.left }]} dataKey="value" innerRadius={55} outerRadius={72} paddingAngle={2} stroke="none">
            <Cell fill="#171717" />
            <Cell fill="#e5e5e5" />
          </Pie>
        </PieChart>
      </ResponsiveContainer>
    )
  }

  if (props.kind === 'weekly') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={props.weeks.map((week) => ({ ...week, remaining: week.goal - week.completed }))} margin={{ top: 8, right: 4, left: -22, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="#eeeeee" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: '#f5f5f5' }} />
          <Bar dataKey="completed" name="Completed" stackId="checks" fill="#171717" radius={[3, 3, 0, 0]} />
          <Bar dataKey="remaining" name="Remaining" stackId="checks" fill="#e5e5e5" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    )
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={props.entries} margin={{ top: 8, right: 2, left: -24, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="#eeeeee" />
        <XAxis dataKey="day" tick={{ fontSize: 9 }} axisLine={false} tickLine={false} />
        <YAxis yAxisId="mood" domain={[1, 10]} tick={{ fontSize: 9 }} axisLine={false} tickLine={false} />
        <YAxis yAxisId="sleep" orientation="right" domain={[0, 12]} hide />
        <Tooltip labelFormatter={(day) => `Day ${day}`} />
        <Line yAxisId="mood" dataKey="mood" name="Mood" type="monotone" stroke="#171717" strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
        <Line yAxisId="sleep" dataKey="sleep" name="Sleep (hours)" type="monotone" stroke="#a3a3a3" strokeWidth={2} dot={{ r: 2 }} connectNulls={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}
