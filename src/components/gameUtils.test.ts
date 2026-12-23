import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildResultText, loadRunFor, saveRun } from './gameUtils.ts'

import type { SavedRun } from './gameUtils.ts'

const run: SavedRun = {
  ids: [9606, 9598, 9593],
  questionNumber: 4,
  totalScore: 150,
  roundResults: [
    {
      correct: true,
      score: 100,
      organisms: ['Cashew', 'Mango', 'Peanut'],
      answer: ['Cashew', 'Mango'],
    },
  ],
  isSharedQuestion: false,
  answer: { selected: [0, 1], score: 50 },
}

function stubSessionStorage() {
  const items = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => items.set(key, value),
  })
  return items
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('saved runs', () => {
  it('restores a run for the question it was saved on', () => {
    stubSessionStorage()
    saveRun('k', run)
    expect(loadRunFor('k', run.ids)).toEqual(run)
  })

  it('ignores a run saved on a different question', () => {
    stubSessionStorage()
    saveRun('k', run)
    expect(loadRunFor('k', [9606, 9598, 9601])).toBeNull()
  })

  it('ignores a run with malformed rounds', () => {
    const items = stubSessionStorage()
    items.set('k', JSON.stringify({ ...run, roundResults: [{ score: 1 }] }))
    expect(loadRunFor('k', run.ids)).toBeNull()
  })
})

describe('buildResultText', () => {
  it('shows full, partial and zero scores as squares under the total', () => {
    const rounds = [100, 50, 0].map(score => ({
      ...run.roundResults[0],
      score,
    }))
    expect(buildResultText('Easy', rounds, 'https://example.org/easy')).toBe(
      'PhyloGuessr Easy 150/300\n🟩🟨🟥\nhttps://example.org/easy',
    )
  })
})
