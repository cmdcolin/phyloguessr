#!/usr/bin/env node

// Runs the full data update pipeline in the correct order:
//
// 1. Build taxonomy (NCBI + OTL) — generates parents.json and raw species-pool.json
// 2. Import jb2hubs images (if ~/src/jb2hubs exists) — populates image cache
// 3. Validate pool images — filters pool to species with images, embeds URLs
// 3b. Enrich common names from Wikipedia
// 4. Embed organism images — adds image URLs to src/data/organisms/*.json
// 5. Build easy-scenarios.json from scenarios/*.json
// 5b. Graft curated/scenario taxIds missing from parents.json (needs step 5)
// 5c. Split taxonomy into parents-easy.json (needs steps 5 and 5b)
// 5d. Build tree-level hints (needs steps 5 and 5b)
// 6. Run tests
// 7. Build site
//
// Usage:
//   node scripts/update-all.mjs              # full pipeline
//   node scripts/update-all.mjs --skip-taxonomy   # skip slow taxonomy rebuild
//   node scripts/update-all.mjs --refresh    # re-check stale image URLs (90+ days)

import { spawnSync } from 'child_process'
import { existsSync } from 'fs'
import { join } from 'path'

import { ROOT } from './lib/paths.mjs'

const JB2HUBS = join(process.env.HOME, 'src', 'jb2hubs')

const args = process.argv.slice(2)
const skipTaxonomy = args.includes('--skip-taxonomy')
const refresh = args.includes('--refresh')

function run(label, command, commandArgs) {
  console.log(`\n${'='.repeat(60)}`)
  console.log(`  ${label}`)
  console.log(`${'='.repeat(60)}\n`)

  const result = spawnSync(command, commandArgs, {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  })

  if (result.status !== 0) {
    console.error(`\nFailed: ${label} (exit code ${result.status})`)
    process.exit(result.status || 1)
  }
}

function runScript(label, script, scriptArgs = []) {
  run(label, 'node', [join('scripts', script), ...scriptArgs])
}

// Step 1: Build taxonomy
if (skipTaxonomy) {
  console.log('\nSkipping taxonomy build (--skip-taxonomy)')
} else {
  runScript('Step 1: Build taxonomy (NCBI + OTL)', 'build-taxonomy.mjs')
}

// Step 2a: Import jb2hubs images (optional)
if (existsSync(JB2HUBS)) {
  runScript('Step 2a: Import jb2hubs images', 'import-jb2hubs-images.mjs')
} else {
  console.log('\nSkipping jb2hubs import (~/src/jb2hubs not found)')
}

// Step 2b: Import Wikidata images (optional, uses cached data)
const wikidataSupp = join(ROOT, '.taxonomy-build', 'wikidata-supplement.json')
if (!existsSync(wikidataSupp)) {
  console.log(
    '\nNo Wikidata supplement found. Run: pnpm import-wikidata-images',
  )
}

// Step 3: Validate pool images
runScript(
  'Step 3: Validate pool images & embed URLs',
  'validate-pool-images.mjs',
  refresh ? ['--refresh'] : [],
)

// Step 3b: Enrich common names from Wikipedia
runScript(
  'Step 3b: Enrich common names from Wikipedia',
  'enrich-wikipedia-names.mjs',
  refresh ? ['--refresh'] : [],
)

// Step 4: Embed organism images for easy mode
runScript(
  'Step 4: Embed easy-mode organism images',
  'embed-organism-images.mjs',
)

// Step 5: Build easy-scenarios.json from scenarios/ source files
runScript('Step 5: Build easy-scenarios bundle', 'build-easy-scenarios.mjs')

// Step 5b: Graft curated and scenario taxIds missing from parents.json
runScript('Step 5b: Patch curated taxonomy', 'patch-curated-taxonomy.mjs')

// Step 5c: Split taxonomy for easy mode (reads the bundle and patched tree)
runScript('Step 5c: Split taxonomy for easy mode', 'split-taxonomy.mjs')

// Step 5d: Build tree-level hints from the taxonomy, scenarios and Wikidata
runScript(
  'Step 5d: Build clade hints',
  'build-clade-hints.mjs',
  refresh ? ['--refresh'] : [],
)

// Step 6: Run tests
run('Step 6: Run tests', 'pnpm', ['test'])

// Step 7: Build site
run('Step 7: Build site', 'pnpm', ['astro', 'build'])

console.log(`\n${'='.repeat(60)}`)
console.log('  All steps completed successfully!')
console.log(`${'='.repeat(60)}\n`)
