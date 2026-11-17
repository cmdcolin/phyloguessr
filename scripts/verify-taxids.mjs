#!/usr/bin/env node

// Verifies that each curated organism's and microorganism's NCBI tax ID
// matches its scientific name by checking the NCBI taxonomy API.
//
// Usage:
//   node scripts/verify-taxids.mjs

import { CURATED_MICROORGANISMS } from './curated-microorganisms.mjs'
import { sleep } from './lib/http.mjs'
import { checkTaxId, NCBI_DELAY_MS } from './lib/ncbi.mjs'
import { loadCuratedOrganisms } from './lib/organisms.mjs'

const entries = [
  ...loadCuratedOrganisms().map(o => ({
    commonName: o.commonName,
    scientificName: o.scientificName,
    taxId: o.ncbiTaxId,
  })),
  ...CURATED_MICROORGANISMS.map(([taxId, commonName, scientificName]) => ({
    commonName,
    scientificName,
    taxId,
  })),
]

async function main() {
  console.log(`Verifying ${entries.length} organisms...`)
  let ok = 0
  let bad = 0

  for (const { commonName, scientificName, taxId } of entries) {
    const result = await checkTaxId(taxId, scientificName)
    if (result.status === 'OK') {
      ok++
    } else {
      console.log(
        `  ${result.status}: ${commonName} (taxId ${taxId}) — ${result.detail}`,
      )
      bad++
    }
    await sleep(NCBI_DELAY_MS)
  }

  console.log(`\n${ok} OK, ${bad} problems`)
  if (bad > 0) {
    process.exit(1)
  }
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
