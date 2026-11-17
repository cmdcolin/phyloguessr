import { organisms as allOrganisms } from '../data/organisms.ts'
import { MAX_POINTS } from '../utils/scoring.ts'
import { sessionStorageGetItem } from '../utils/storage.ts'
import { resolveOrganism as resolveOrganismUtil } from '../utils/taxonomy.ts'

import type { Organism } from '../data/organisms.ts'
import type { SpeciesPoolEntry, TaxonomyData } from '../utils/taxonomy.ts'
import type { RoundResult } from './GameOverScreen.tsx'

export type { Difficulty } from '../utils/storage.ts'

export function comboKey(orgs: { ncbiTaxId: number }[]) {
  return orgs
    .map(o => o.ncbiTaxId)
    .toSorted((a, b) => a - b)
    .join(',')
}

export function parseSharedIds() {
  const params = new URLSearchParams(window.location.search)

  const idsParam = params.get('ids')
  if (idsParam !== null) {
    const ids = idsParam.split(',').map(Number)
    if (ids.length >= 3 && ids.every(n => Number.isFinite(n) && n > 0)) {
      return ids
    }
  }

  const a = params.get('a')
  const b = params.get('b')
  const c = params.get('c')
  if (a !== null && b !== null && c !== null) {
    const ids = [Number(a), Number(b), Number(c)]
    if (ids.every(n => Number.isFinite(n) && n > 0)) {
      return ids
    }
  }

  return null
}

export function buildModeUrl() {
  const url = new URL(window.location.href)
  const id = url.searchParams.get('id')
  url.search = ''
  if (id !== null) {
    url.searchParams.set('id', id)
  }
  return url.toString()
}

export function buildShareUrl(orgs: Organism[]) {
  const url = new URL(buildModeUrl())
  url.searchParams.set('ids', orgs.map(o => o.ncbiTaxId).join(','))
  return url.toString()
}

export function buildResultText(
  modeLabel: string,
  rounds: RoundResult[],
  url: string,
) {
  const total = rounds.reduce((sum, r) => sum + r.score, 0)
  const squares = rounds
    .map(r => (r.score === MAX_POINTS ? '🟩' : r.score > 0 ? '🟨' : '🟥'))
    .join('')
  return `PhyloGuessr ${modeLabel} ${total}/${rounds.length * MAX_POINTS}\n${squares}\n${url}`
}

export function updateUrlWithQuestion(orgs: Organism[]) {
  history.replaceState(null, '', buildShareUrl(orgs))
}

export function markUrlTimedOut() {
  const url = new URL(window.location.href)
  url.searchParams.set('timedout', '1')
  history.replaceState(null, '', url.toString())
}

export function buildRetryUrl() {
  const url = new URL(window.location.href)
  url.searchParams.delete('timedout')
  url.searchParams.set('retry', '1')
  return url.toString()
}

export function resolveOrganism(
  taxId: number,
  pool: SpeciesPoolEntry[] | null,
  data: TaxonomyData | null,
) {
  return resolveOrganismUtil(taxId, allOrganisms, pool, data)
}

export function poolEntryToOrganism(
  [taxId, commonName, scientificName, imageUrl]: SpeciesPoolEntry,
  group: string,
) {
  return {
    commonName,
    scientificName,
    ncbiTaxId: taxId,
    wikiTitle: scientificName.replace(/ /g, '_'),
    group,
    imageUrl,
  }
}

export function toggleSelect(prev: number[], idx: number) {
  if (prev.includes(idx)) {
    return prev.filter(i => i !== idx)
  }
  if (prev.length < 2) {
    return [...prev, idx]
  }
  return [prev[1], idx]
}

export interface SavedRun {
  ids: number[]
  questionNumber: number
  totalScore: number
  roundResults: RoundResult[]
  isSharedQuestion: boolean
  answer: { selected: number[]; score: number } | null
}

function isNumberArray(value: unknown): value is number[] {
  return Array.isArray(value) && value.every(n => typeof n === 'number')
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(s => typeof s === 'string')
}

function isRoundResult(value: unknown): value is RoundResult {
  return (
    typeof value === 'object' &&
    value !== null &&
    'correct' in value &&
    typeof value.correct === 'boolean' &&
    'score' in value &&
    typeof value.score === 'number' &&
    'organisms' in value &&
    isStringArray(value.organisms) &&
    'answer' in value &&
    isStringArray(value.answer)
  )
}

function parseAnswer(value: unknown) {
  return typeof value === 'object' &&
    value !== null &&
    'selected' in value &&
    isNumberArray(value.selected) &&
    value.selected.length === 2 &&
    'score' in value &&
    typeof value.score === 'number'
    ? { selected: value.selected, score: value.score }
    : null
}

export function saveRun(key: string, run: SavedRun) {
  sessionStorage.setItem(key, JSON.stringify(run))
}

export function loadRunFor(key: string, ids: number[]) {
  const saved: unknown = JSON.parse(sessionStorageGetItem(key) ?? 'null')
  return typeof saved === 'object' &&
    saved !== null &&
    'ids' in saved &&
    isNumberArray(saved.ids) &&
    saved.ids.join(',') === ids.join(',') &&
    'questionNumber' in saved &&
    typeof saved.questionNumber === 'number' &&
    'totalScore' in saved &&
    typeof saved.totalScore === 'number' &&
    'roundResults' in saved &&
    Array.isArray(saved.roundResults) &&
    saved.roundResults.every(isRoundResult) &&
    'isSharedQuestion' in saved &&
    typeof saved.isSharedQuestion === 'boolean'
    ? {
        ids: saved.ids,
        questionNumber: saved.questionNumber,
        totalScore: saved.totalScore,
        roundResults: saved.roundResults,
        isSharedQuestion: saved.isSharedQuestion,
        answer: 'answer' in saved ? parseAnswer(saved.answer) : null,
      }
    : null
}
