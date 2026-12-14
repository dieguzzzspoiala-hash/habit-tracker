import { describe, expect, it } from 'vitest'
import { getGameStats } from './game'
import { createInitialData } from './data'

describe('game progression', () => {
  it('awards XP per completion, advances levels and unlocks enduring badges', () => {
    const data = createInitialData()
    const habit = data.habits[0]
    data.checks = Object.fromEntries([
      ...Array.from({ length: 10 }, (_, index) => [`${habit.id}:2026-12-${String(index + 1).padStart(2, '0')}`, true]),
      ...data.habits.slice(1).map((item) => [`${item.id}:2026-12-10`, true]),
    ])
    const game = getGameStats(data, '2026-12-10')
    expect(game.xp).toBe(170)
    expect(game.level).toBe(2)
    expect(game.currentLevelXp).toBe(70)
    expect(game.badges.find((badge) => badge.id === 'week-streak')?.unlocked).toBe(true)
    expect(game.badges.find((badge) => badge.id === 'perfect-day')?.unlocked).toBe(true)
  })
})
