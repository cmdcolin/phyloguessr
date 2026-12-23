import { comboKey } from './gameUtils.ts'

import type { Organism } from '../data/organisms.ts'
import type { SurprisingScenario } from '../data/surprisingFacts.ts'

export const DAILY_EASY = 4
export const DAILY_TRICKY = 1

const MS_PER_DAY = 24 * 60 * 60 * 1000

// The player's own calendar date, so the questions change at local midnight
export function localDateKey(now: Date) {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

// FNV-1a: a fixed pseudo-random order that every browser agrees on
function hash(text: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  return h >>> 0
}

function sortedByHash<T>(items: readonly T[], key: (item: T) => string) {
  return items
    .map(item => ({ item, key: key(item), order: hash(key(item)) }))
    .toSorted((a, b) => a.order - b.order || (a.key < b.key ? -1 : 1))
    .map(({ item }) => item)
}

// Walks a fixed order a few places per day, so nothing repeats until the whole
// list has been used. Adding or removing a scenario moves the walk.
export function pickDaily(
  scenarios: readonly SurprisingScenario[],
  dateKey: string,
) {
  const day = Math.round(Date.parse(`${dateKey}T00:00:00Z`) / MS_PER_DAY)
  // A debated scenario accepts any pair, so it would be free points
  const take = (difficulty: SurprisingScenario['difficulty'], n: number) => {
    const list = sortedByHash(
      scenarios.filter(
        s => s.difficulty === difficulty && s.activelyDebated !== true,
      ),
      s => comboKey(s.organisms),
    )
    return Array.from(
      { length: Math.min(n, list.length) },
      (_, i) => list[(day * n + i) % list.length],
    )
  }
  return [...take('easy', DAILY_EASY), ...take('tricky', DAILY_TRICKY)]
}

// Scenario files tend to list the closest pair first, so the cards need mixing
export function dailyOrder(
  scenario: SurprisingScenario,
  dateKey: string,
): Organism[] {
  return sortedByHash(scenario.organisms, o => `${dateKey}:${o.ncbiTaxId}`)
}
