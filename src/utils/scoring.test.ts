import { describe, expect, it } from 'vitest'

import { MAX_POINTS, calculateMultiScore, calculateScore } from './scoring.ts'

describe('calculateScore', () => {
  it('gives full points for a correct answer without hints', () => {
    expect(calculateScore(true, 0)).toBe(MAX_POINTS)
  })

  it('halves points when a hint was used', () => {
    expect(calculateScore(true, 1)).toBe(MAX_POINTS / 2)
  })

  it('gives nothing for a wrong answer', () => {
    expect(calculateScore(false, 0)).toBe(0)
  })
})

describe('calculateMultiScore', () => {
  it('gives full points for the closest pair', () => {
    expect(calculateMultiScore(1, 15, false)).toBe(MAX_POINTS)
  })

  it('gives nothing for the most distant pair', () => {
    expect(calculateMultiScore(15, 15, false)).toBe(0)
  })

  it('falls off quadratically with rank', () => {
    expect(calculateMultiScore(8, 15, false)).toBe(25)
  })

  it('halves points when a hint was used', () => {
    expect(calculateMultiScore(1, 15, true)).toBe(MAX_POINTS / 2)
    expect(calculateMultiScore(8, 15, true)).toBe(13)
  })

  it('gives full points when there is only one pair', () => {
    expect(calculateMultiScore(1, 1, false)).toBe(MAX_POINTS)
  })
})
