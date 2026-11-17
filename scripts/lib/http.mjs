// Fetch helpers that keep "the resource does not exist" apart from "we could
// not find out". A 404, or any status in `missStatuses`, resolves to null (a
// definite miss). Rate limiting (429), server errors (5xx) and network failures
// are retried with exponential backoff, honouring Retry-After, and then throw.
// Any other status throws straight away. Callers must never record a thrown
// error as a miss.

export const USER_AGENT = 'PhyloGuessr/1.0 (https://phyloguessr.com)'

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504])

export class HttpError extends Error {
  constructor(url, detail) {
    super(`${url}: ${detail}`)
    this.name = 'HttpError'
  }
}

export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function retryAfterMs(res) {
  const header = res.headers.get('retry-after')
  const seconds = Number(header)
  const dateMs = Date.parse(header ?? '')
  return header === null
    ? 0
    : Number.isFinite(seconds)
      ? seconds * 1000
      : Number.isNaN(dateMs)
        ? 0
        : Math.max(0, dateMs - Date.now())
}

export async function fetchWithRetry(
  url,
  { retries = 4, baseDelayMs = 1000, init = {}, missStatuses = [404] } = {},
) {
  const options = {
    ...init,
    headers: { 'User-Agent': USER_AGENT, ...init.headers },
  }
  let lastDetail = 'no attempts made'
  for (let attempt = 0; attempt <= retries; attempt++) {
    const backoff = baseDelayMs * 2 ** attempt
    const outcome = await fetch(url, options).then(
      res => ({ res }),
      error => ({ error }),
    )
    if (outcome.error) {
      lastDetail = `network error: ${outcome.error.message}`
    } else if (outcome.res.ok) {
      return outcome.res
    } else if (missStatuses.includes(outcome.res.status)) {
      return null
    } else if (RETRYABLE_STATUSES.has(outcome.res.status)) {
      lastDetail = `HTTP ${outcome.res.status}`
      await outcome.res.body?.cancel()
    } else {
      throw new HttpError(url, `HTTP ${outcome.res.status}`)
    }
    if (attempt < retries) {
      await sleep(
        Math.max(backoff, outcome.res ? retryAfterMs(outcome.res) : 0),
      )
    }
  }
  throw new HttpError(url, `${lastDetail} after ${retries + 1} attempts`)
}

export async function fetchJson(url, options) {
  const res = await fetchWithRetry(url, options)
  return res === null
    ? null
    : await res.json().catch(error => {
        throw new HttpError(url, `invalid JSON: ${error.message}`)
      })
}

export async function fetchText(url, options) {
  const res = await fetchWithRetry(url, options)
  return res === null ? null : await res.text()
}
