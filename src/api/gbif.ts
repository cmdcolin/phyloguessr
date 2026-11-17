const gbifKeyCache = new Map<string, Promise<number | null>>()

async function fetchGbifTaxonKey(scientificName: string) {
  const res = await fetch(
    `https://api.gbif.org/v1/species/match?name=${encodeURIComponent(scientificName)}`,
  )
  if (!res.ok) {
    throw new Error(`GBIF species match failed: ${res.status}`)
  }
  const data: unknown = await res.json()
  return typeof data === 'object' &&
    data !== null &&
    'usageKey' in data &&
    typeof data.usageKey === 'number'
    ? data.usageKey
    : null
}

export function getGbifTaxonKey(scientificName: string) {
  const promise =
    gbifKeyCache.get(scientificName) ??
    fetchGbifTaxonKey(scientificName).catch(() => {
      gbifKeyCache.delete(scientificName)
      return null
    })
  gbifKeyCache.set(scientificName, promise)
  return promise
}
