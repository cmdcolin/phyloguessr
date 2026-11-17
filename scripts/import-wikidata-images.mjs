#!/usr/bin/env node

// Imports species images from Wikidata via SPARQL.
// Wikidata links NCBI taxonomy IDs to Wikimedia Commons images.
// This finds species we're missing from NCBI common names + jb2hubs.
//
// Usage:
//   node scripts/import-wikidata-images.mjs

import { readFileSync, existsSync, mkdirSync, unlinkSync } from 'fs'
import { join, dirname } from 'path'

import { fetchJson, sleep } from './lib/http.mjs'
import { loadImageCache, saveImageCache } from './lib/image-cache.mjs'
import { writeJsonAtomic } from './lib/json.mjs'
import { BUILD_DIR } from './lib/paths.mjs'

const WIKIDATA_CACHE_PATH = join(BUILD_DIR, 'wikidata-species.json')

const SPARQL_ENDPOINT = 'https://query.wikidata.org/sparql'
const BATCH_SIZE = 20000

// Convert Wikimedia Commons file URL to a usable thumbnail URL
function toThumbUrl(commonsUrl, width = 330) {
  // Input:  http://commons.wikimedia.org/wiki/Special:FilePath/Example.jpg
  // Output: https://upload.wikimedia.org/wikipedia/commons/thumb/hash/Example.jpg/330px-Example.jpg
  const filename = decodeURIComponent(commonsUrl.split('/').pop())
  return `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(filename)}`
}

async function fetchSparql(query) {
  const url = `${SPARQL_ENDPOINT}?query=${encodeURIComponent(query)}&format=json`
  const data = await fetchJson(url, { retries: 2, baseDelayMs: 30000 })
  if (data === null) {
    throw new Error('SPARQL endpoint returned 404')
  }
  return data
}

async function fetchAllSpecies() {
  // Check for cached results
  if (existsSync(WIKIDATA_CACHE_PATH)) {
    const cached = JSON.parse(readFileSync(WIKIDATA_CACHE_PATH, 'utf8'))
    console.log(`Using cached Wikidata results (${cached.length} species)`)
    return cached
  }

  console.log('Fetching species from Wikidata SPARQL...')
  let allResults = []

  // Load partial progress if it exists
  const partialPath = WIKIDATA_CACHE_PATH + '.partial'
  let offset = 0
  if (existsSync(partialPath)) {
    allResults = JSON.parse(readFileSync(partialPath, 'utf8'))
    offset = allResults.length
    console.log(`  Resuming from ${offset} (partial cache)`)
  }

  while (true) {
    const query = `
SELECT ?taxId ?scientificName ?image ?commonName WHERE {
  ?item wdt:P685 ?taxId .
  ?item wdt:P18 ?image .
  ?item wdt:P225 ?scientificName .
  ?item wdt:P105 wd:Q7432 .
  OPTIONAL {
    ?item rdfs:label ?commonName .
    FILTER(LANG(?commonName) = "en")
  }
}
LIMIT ${BATCH_SIZE} OFFSET ${offset}
`
    console.log(`  Fetching offset ${offset}...`)
    const data = await fetchSparql(query)
    const results = data.results.bindings

    if (results.length === 0) break

    for (const r of results) {
      allResults.push({
        taxId: Number(r.taxId.value),
        scientificName: r.scientificName.value,
        commonName: r.commonName?.value || '',
        imageUrl: r.image.value,
      })
    }

    console.log(`  Got ${results.length} results (total: ${allResults.length})`)

    // Save partial progress
    writeJsonAtomic(partialPath, allResults)

    offset += BATCH_SIZE
    if (results.length < BATCH_SIZE) break
    await sleep(5000)
  }

  // Save final cache and remove partial
  mkdirSync(dirname(WIKIDATA_CACHE_PATH), { recursive: true })
  writeJsonAtomic(WIKIDATA_CACHE_PATH, allResults)
  if (existsSync(partialPath)) {
    unlinkSync(partialPath)
  }
  console.log(`Cached ${allResults.length} species to ${WIKIDATA_CACHE_PATH}`)

  return allResults
}

function commonsUrlToThumb(commonsUrl, width = 330) {
  // http://commons.wikimedia.org/wiki/Special:FilePath/Foo.jpg
  // -> https://upload.wikimedia.org/wikipedia/commons/thumb/<md5[0]>/<md5[0:2]>/Foo.jpg/330px-Foo.jpg
  const filename = decodeURIComponent(commonsUrl.split('/').pop()).replace(
    / /g,
    '_',
  )
  // Use the Wikimedia thumbnail API shortcut
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}?width=${width}`
}

async function main() {
  const species = await fetchAllSpecies()

  // Deduplicate by taxId (keep first)
  const byTaxId = new Map()
  for (const s of species) {
    if (!byTaxId.has(s.taxId)) {
      byTaxId.set(s.taxId, s)
    }
  }
  console.log(`${byTaxId.size} unique species by taxId`)

  // Update image cache with Wikidata images
  const cache = loadImageCache()
  const existingSize = cache.size
  let added = 0

  for (const [taxId, s] of byTaxId) {
    const existing = cache.get(s.scientificName)
    if (existing && existing.url) continue

    const thumbUrl = commonsUrlToThumb(s.imageUrl)
    cache.set(s.scientificName, { url: thumbUrl, ts: Date.now() })
    added++
  }

  console.log(
    `Image cache: ${existingSize} existing, ${added} added from Wikidata`,
  )
  saveImageCache(cache)

  // Write supplemental species list for build-taxonomy to pick up
  const supplementPath = join(BUILD_DIR, 'wikidata-supplement.json')
  const supplement = []
  for (const [taxId, s] of byTaxId) {
    const name = s.commonName || s.scientificName
    const thumbUrl = commonsUrlToThumb(s.imageUrl)
    supplement.push([taxId, name, s.scientificName, thumbUrl])
  }
  writeJsonAtomic(supplementPath, supplement)
  console.log(`Wrote ${supplement.length} species to ${supplementPath}`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
