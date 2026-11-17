#!/usr/bin/env node

// Replaces non-Wikipedia image URLs in scenarios/*.json with Wikipedia
// thumbnails. Run build-easy-scenarios.mjs afterward to rebuild the bundle.
//
// Usage: node scripts/fix-scenario-images.mjs

import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

import { writeJsonAtomic } from './lib/json.mjs'
import { ROOT } from './lib/paths.mjs'
import {
  fetchWikipediaThumbnail,
  isWikipediaUrl,
  mapWithConcurrency,
} from './lib/wikipedia.mjs'

const SCENARIOS_DIR = join(ROOT, 'scenarios')

function loadScenarios() {
  return readdirSync(SCENARIOS_DIR)
    .filter(f => f.endsWith('.json'))
    .map(file => ({
      file,
      data: JSON.parse(readFileSync(join(SCENARIOS_DIR, file), 'utf8')),
    }))
}

function needsReplacement(o) {
  return o.imageUrl && !isWikipediaUrl(o.imageUrl)
}

async function main() {
  const scenarios = loadScenarios()
  const allOrgs = scenarios.flatMap(s => s.data.organisms)

  const toFetch = [
    ...new Map(
      allOrgs.filter(needsReplacement).map(o => [o.scientificName, o]),
    ).values(),
  ]
  console.log(`${toFetch.length} unique organisms need Wikipedia images`)

  if (toFetch.length === 0) {
    return
  }

  const urlByName = await mapWithConcurrency(
    toFetch,
    async o => {
      const url = await fetchWikipediaThumbnail(o.wikiTitle).catch(error => {
        console.warn(`  ${o.commonName}: lookup failed (${error.message})`)
        return null
      })
      console.log(`  ${o.commonName}: ${url ? '✓' : '✗ no image'}`)
      return url
    },
    { concurrency: 4, delayMs: 300, keyOf: o => o.scientificName },
  )

  let replaced = 0
  const dirty = new Set()
  for (const { file, data } of scenarios) {
    for (const o of data.organisms) {
      if (!needsReplacement(o)) {
        continue
      }
      const url = urlByName.get(o.scientificName)
      if (url) {
        o.imageUrl = url
        replaced++
        dirty.add(file)
      }
    }
  }

  for (const { file, data } of scenarios) {
    if (dirty.has(file)) {
      writeJsonAtomic(join(SCENARIOS_DIR, file), data, {
        space: 2,
        trailingNewline: true,
      })
    }
  }

  console.log(`\nReplaced ${replaced} URLs across ${dirty.size} files`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
