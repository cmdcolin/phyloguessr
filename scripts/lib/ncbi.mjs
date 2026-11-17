import { fetchText } from './http.mjs'

export const NCBI_DELAY_MS = 400

export function efetchTaxonomyUrl(taxId) {
  return `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=taxonomy&id=${taxId}&retmode=xml`
}

export async function checkTaxId(taxId, expectedName) {
  const xml = await fetchText(efetchTaxonomyUrl(taxId)).catch(error => ({
    error,
  }))
  const actualName =
    typeof xml === 'string'
      ? xml.match(/<ScientificName>([^<]+)<\/ScientificName>/)?.[1]
      : undefined
  return xml?.error
    ? { status: 'ERROR', detail: xml.error.message }
    : actualName === undefined
      ? { status: 'NOT_FOUND', detail: 'no scientific name in response' }
      : actualName.toLowerCase() === expectedName.toLowerCase()
        ? { status: 'OK', detail: actualName }
        : {
            status: 'MISMATCH',
            detail: `expected "${expectedName}", got "${actualName}"`,
          }
}
