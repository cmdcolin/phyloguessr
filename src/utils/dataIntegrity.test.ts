import { readFileSync } from 'fs'
import { resolve } from 'path'

import { describe, expect, it } from 'vitest'

import { isCompactTaxonomyData } from './taxonomy.ts'

function readTaxonomyJson(file: string): unknown {
  return JSON.parse(
    readFileSync(resolve(__dirname, `../../public/taxonomy/${file}`), 'utf8'),
  )
}

function loadParents() {
  const parents = readTaxonomyJson('parents.json')
  if (!isCompactTaxonomyData(parents)) {
    throw new Error('parents.json is not in compact { R, D } format')
  }
  return parents
}

function loadPoolIds() {
  const pool = readTaxonomyJson('species-pool.json')
  if (!Array.isArray(pool)) {
    throw new Error('species-pool.json is not an array')
  }
  return pool.map((entry: unknown) => {
    if (!Array.isArray(entry) || typeof entry[0] !== 'number') {
      throw new Error(`Malformed species-pool entry: ${JSON.stringify(entry)}`)
    }
    return entry[0]
  })
}

describe('taxonomy data integrity', () => {
  it('has a parents.json entry for every species-pool id', () => {
    const parents = loadParents()
    const missing = loadPoolIds().filter(id => !(String(id) in parents.D))
    expect(
      missing,
      `species-pool ids missing from parents.json: ${missing.join(', ')}`,
    ).toEqual([])
  })

  it('has no duplicate species-pool ids', () => {
    const ids = loadPoolIds()
    expect(new Set(ids).size).toBe(ids.length)
  })
})
