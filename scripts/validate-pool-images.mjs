#!/usr/bin/env node

// Validates that every species in the pool has an image available from
// Wikipedia or iNaturalist. Removes species without images and embeds
// the image URL as a 4th element in each pool entry.
//
// Usage:
//   node scripts/validate-pool-images.mjs            # check new entries only
//   node scripts/validate-pool-images.mjs --refresh   # re-check entries older than 90 days
//
// Reads:  public/taxonomy/species-pool.json
// Writes: public/taxonomy/species-pool.json (filtered, with image URLs)
//         .taxonomy-build/image-cache.json (persistent lookup cache with timestamps)

import { readFileSync } from 'fs'
import { join } from 'path'

import { fetchJson, sleep } from './lib/http.mjs'
import { loadImageCache, saveImageCache } from './lib/image-cache.mjs'
import { writeJsonAtomic } from './lib/json.mjs'
import { ROOT } from './lib/paths.mjs'

const POOL_PATH = join(ROOT, 'public', 'taxonomy', 'species-pool.json')

const CONCURRENCY = 10
const RATE_DELAY_MS = 100
const REFRESH_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000

const refreshMode = process.argv.includes('--refresh')

function isCacheStale(entry) {
  if (!refreshMode) {
    return false
  }
  return Date.now() - entry.ts > REFRESH_MAX_AGE_MS
}

async function checkWikipediaImage(scientificName) {
  const wikiTitle = scientificName.replace(/ /g, '_')
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`
  const data = await fetchJson(url)
  return data?.thumbnail?.source ?? null
}

async function processInBatches(pool, cache) {
  let checked = 0
  let hits = 0
  let misses = 0
  let cached = 0
  let refreshed = 0
  let failed = 0
  const imageUrls = new Array(pool.length)
  const unresolved = new Set()

  for (let i = 0; i < pool.length; i += CONCURRENCY) {
    const batch = pool.slice(i, i + CONCURRENCY)
    const promises = batch.map(async (entry, j) => {
      const scientificName = entry[2]
      const idx = i + j

      // Entry already has an embedded image URL (4th element from jb2hubs)
      if (entry[3]) {
        cached++
        imageUrls[idx] = entry[3]
        cache.set(scientificName, { url: entry[3], ts: Date.now() })
        return
      }

      const cachedEntry = cache.get(scientificName)
      if (cachedEntry && !isCacheStale(cachedEntry)) {
        cached++
        imageUrls[idx] = cachedEntry.url
        return
      }

      if (cachedEntry) {
        refreshed++
      }

      await sleep(j * RATE_DELAY_MS)

      try {
        const img = await checkWikipediaImage(scientificName)
        cache.set(scientificName, { url: img, ts: Date.now() })
        imageUrls[idx] = img
        if (img) {
          hits++
        } else {
          misses++
        }
      } catch (error) {
        failed++
        imageUrls[idx] = undefined
        unresolved.add(idx)
        console.warn(`  Lookup failed for ${scientificName}: ${error.message}`)
      }
    })

    await Promise.all(promises)
    checked += batch.length

    if (checked % 500 === 0 || checked === pool.length) {
      const parts = [
        `${checked}/${pool.length} checked`,
        `${hits} new hits`,
        `${misses} new misses`,
        `${cached} cached`,
      ]
      if (refreshed > 0) {
        parts.push(`${refreshed} refreshed`)
      }
      if (failed > 0) {
        parts.push(`${failed} failed`)
      }
      console.log(`  ${parts.join(', ')}`)
      saveImageCache(cache)
    }
  }

  return { imageUrls, unresolved }
}

async function main() {
  const pool = JSON.parse(readFileSync(POOL_PATH, 'utf8'))
  console.log(`Loaded ${pool.length} species from pool`)
  if (refreshMode) {
    console.log(`Refresh mode: re-checking entries older than 90 days`)
  }

  const cache = loadImageCache()
  console.log(`Loaded ${cache.size} cached image lookups`)

  console.log('Checking images...')
  const { imageUrls, unresolved } = await processInBatches(pool, cache)

  saveImageCache(cache)

  if (unresolved.size > 0) {
    throw new Error(
      `${unresolved.size} lookups failed; pool left unchanged. Failures are not cached, so re-run to retry them.`,
    )
  }

  const filtered = []
  for (let i = 0; i < pool.length; i++) {
    if (imageUrls[i]) {
      const entry = pool[i].slice(0, 3)
      entry.push(imageUrls[i])
      filtered.push(entry)
    }
  }
  const removed = pool.length - filtered.length

  console.log(`\nResults:`)
  console.log(`  ${filtered.length} species with images`)
  console.log(`  ${removed} species without images (removed)`)

  writeJsonAtomic(POOL_PATH, filtered)
  console.log(`Wrote filtered pool to ${POOL_PATH}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
