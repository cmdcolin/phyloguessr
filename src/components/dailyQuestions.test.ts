import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { isScenario } from '../data/surprisingFacts.ts'
import {
  findClosestPairFromData,
  isCompactTaxonomyData,
  unpackTaxonomyData,
} from '../utils/taxonomy.ts'
import {
  DAILY_EASY,
  DAILY_TRICKY,
  dailyOrder,
  localDateKey,
  pickDaily,
} from './dailyQuestions.ts'
import { comboKey } from './gameUtils.ts'

function readTaxonomyJson(name: string): unknown {
  return JSON.parse(
    readFileSync(
      new URL(`../../public/taxonomy/${name}`, import.meta.url),
      'utf8',
    ),
  )
}

const rawTaxonomy = readTaxonomyJson('parents-easy.json')
if (!isCompactTaxonomyData(rawTaxonomy)) {
  throw new Error('Malformed parents-easy.json')
}
const data = unpackTaxonomyData(rawTaxonomy)

const rawScenarios = readTaxonomyJson('easy-scenarios.json')
const scenarios = Array.isArray(rawScenarios)
  ? rawScenarios.filter(isScenario)
  : []

function dateKeys(count: number) {
  return Array.from({ length: count }, (_, i) =>
    new Date(Date.UTC(2026, 11, 20 + i)).toISOString().slice(0, 10),
  )
}

describe('localDateKey', () => {
  it('uses the local calendar date, zero-padded', () => {
    expect(localDateKey(new Date(2027, 0, 5, 0, 0, 1))).toBe('2027-01-05')
    expect(localDateKey(new Date(2027, 0, 5, 23, 59, 59))).toBe('2027-01-05')
  })
})

describe('pickDaily', () => {
  it('gives the easy questions first, then the tricky one', () => {
    expect(pickDaily(scenarios, '2026-12-23').map(s => s.difficulty)).toEqual([
      ...Array.from({ length: DAILY_EASY }, () => 'easy'),
      ...Array.from({ length: DAILY_TRICKY }, () => 'tricky'),
    ])
  })

  it('does not depend on the order scenarios are listed in', () => {
    expect(pickDaily(scenarios.toReversed(), '2026-12-23')).toEqual(
      pickDaily(scenarios, '2026-12-23'),
    )
  })

  it('repeats no question within four weeks', () => {
    const keys = dateKeys(28).flatMap(d =>
      pickDaily(scenarios, d).map(s => comboKey(s.organisms)),
    )
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('only has scenarios with a single closest pair to pick from', () => {
    const ambiguous = scenarios.filter(({ organisms: [a, b, c], ...s }) => {
      const ids: [number, number, number] = [
        a.ncbiTaxId,
        b.ncbiTaxId,
        c.ncbiTaxId,
      ]
      return (
        s.activelyDebated !== true &&
        s.correctPair === undefined &&
        findClosestPairFromData(ids, data).isPolytomy
      )
    })
    expect(
      ambiguous.map(s => s.organisms.map(o => o.commonName).join(' / ')),
    ).toEqual([])
  })

  it('leaves out debated scenarios, where any answer scores', () => {
    const debated = dateKeys(200)
      .flatMap(d => pickDaily(scenarios, d))
      .filter(s => s.activelyDebated === true)
    expect(debated).toEqual([])
  })
})

describe('dailyOrder', () => {
  it('keeps the same three organisms and moves the odd one out around', () => {
    const positions = new Set<number>()
    for (const date of dateKeys(60)) {
      for (const s of pickDaily(scenarios, date)) {
        const order = dailyOrder(s, date)
        expect(new Set(order)).toEqual(new Set(s.organisms))
        if (s.correctPair) {
          const pair = s.correctPair
          positions.add(order.findIndex(o => !pair.includes(o.commonName)))
        }
      }
    }
    expect(positions).toEqual(new Set([0, 1, 2]))
  })
})
