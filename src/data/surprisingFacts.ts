import type { Organism } from './organisms.ts'

export interface Source {
  url: string
  label: string
}

export interface SurprisingScenario {
  difficulty: 'easy' | 'tricky'
  organisms: [Organism, Organism, Organism]
  funFact: string
  sources: Source[]
  correctPair?: [string, string]
  activelyDebated?: boolean
}

let scenariosPromise: Promise<SurprisingScenario[]> | undefined

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(v => typeof v === 'string')
}

function isScenarioOrganism(value: unknown): value is Organism {
  return (
    isRecord(value) &&
    typeof value.ncbiTaxId === 'number' &&
    typeof value.commonName === 'string' &&
    typeof value.scientificName === 'string' &&
    typeof value.wikiTitle === 'string' &&
    typeof value.group === 'string' &&
    (value.imageUrl === undefined || typeof value.imageUrl === 'string')
  )
}

function isSource(value: unknown): value is Source {
  return (
    isRecord(value) &&
    typeof value.url === 'string' &&
    typeof value.label === 'string'
  )
}

export function isScenario(value: unknown): value is SurprisingScenario {
  return (
    isRecord(value) &&
    (value.difficulty === 'easy' || value.difficulty === 'tricky') &&
    Array.isArray(value.organisms) &&
    value.organisms.length === 3 &&
    value.organisms.every(isScenarioOrganism) &&
    typeof value.funFact === 'string' &&
    Array.isArray(value.sources) &&
    value.sources.every(isSource) &&
    (value.correctPair === undefined ||
      (isStringArray(value.correctPair) && value.correctPair.length === 2)) &&
    (value.activelyDebated === undefined ||
      typeof value.activelyDebated === 'boolean')
  )
}

async function fetchScenarios() {
  const r = await fetch('/taxonomy/easy-scenarios.json')
  if (!r.ok) {
    throw new Error(`Failed to load easy scenarios: ${r.status}`)
  }
  const data: unknown = await r.json()
  return Array.isArray(data) ? data.filter(isScenario) : []
}

export function loadSurprisingScenarios() {
  scenariosPromise ??= fetchScenarios()
  return scenariosPromise
}
