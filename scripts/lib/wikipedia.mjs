// Shared helpers for fetching Wikipedia thumbnail images and rate-limited
// batched processing. Used by embed-organism-images, fix-scenario-images,
// and (for the URL check) validate-pool-images.

import { fetchJson, sleep } from './http.mjs'

export function isWikipediaUrl(url) {
  return typeof url === 'string' && url.includes('upload.wikimedia.org')
}

// Resolves null when the article or its thumbnail does not exist, or the title
// is one Wikipedia rejects (400, e.g. "[Haemophilus] ducreyi"); throws when the
// lookup itself failed.
export async function fetchWikipediaThumbnail(wikiTitle) {
  const data = await fetchJson(
    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wikiTitle)}`,
    { missStatuses: [400, 404] },
  )
  return data?.thumbnail?.source ?? null
}

// Runs `fn` over `items` in batches of `concurrency`, waiting `delayMs`
// between batches. Returns a Map keyed by `keyOf(item)`.
export async function mapWithConcurrency(
  items,
  fn,
  { concurrency, delayMs, keyOf },
) {
  const results = new Map()
  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency)
    const values = await Promise.all(batch.map(item => fn(item)))
    batch.forEach((item, j) => results.set(keyOf(item), values[j]))
    if (i + concurrency < items.length) {
      await sleep(delayMs)
    }
  }
  return results
}
