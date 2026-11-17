#!/usr/bin/env node

// Concatenates scenarios/*.json (source of truth) into the single bundle at
// public/taxonomy/easy-scenarios.json that the app fetches at runtime.
// Files are emitted in alphabetical filename order for deterministic output.

import { readFileSync, readdirSync } from 'fs'
import { join } from 'path'

import { writeJsonAtomic } from './lib/json.mjs'
import { ROOT } from './lib/paths.mjs'

const SRC_DIR = join(ROOT, 'scenarios')
const OUT = join(ROOT, 'public', 'taxonomy', 'easy-scenarios.json')

const files = readdirSync(SRC_DIR)
  .filter(f => f.endsWith('.json'))
  .sort()
const scenarios = files.map(f =>
  JSON.parse(readFileSync(join(SRC_DIR, f), 'utf8')),
)

writeJsonAtomic(OUT, scenarios, { space: 2, trailingNewline: true })
console.log(`Built ${OUT} from ${files.length} scenario files`)
