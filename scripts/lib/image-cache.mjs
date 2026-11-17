// Persistent image lookup cache: { [scientificName]: { url: string | null, ts } }.
// A null url means Wikipedia definitively has no image; failed lookups are
// never stored.

import { existsSync, readFileSync } from 'fs'
import { join } from 'path'

import { writeJsonAtomic } from './json.mjs'
import { BUILD_DIR } from './paths.mjs'

export const IMAGE_CACHE_PATH = join(BUILD_DIR, 'image-cache.json')

export function loadImageCache() {
  return existsSync(IMAGE_CACHE_PATH)
    ? new Map(
        Object.entries(JSON.parse(readFileSync(IMAGE_CACHE_PATH, 'utf8'))).map(
          ([key, value]) => [
            key,
            typeof value === 'object' && value !== null && 'ts' in value
              ? value
              : { url: value === 'NONE' ? null : value, ts: 0 },
          ],
        ),
      )
    : new Map()
}

export function saveImageCache(cache) {
  writeJsonAtomic(IMAGE_CACHE_PATH, Object.fromEntries(cache), { space: 2 })
}
