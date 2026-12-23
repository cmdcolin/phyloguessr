import { calculateScore } from '../utils/scoring.ts'
import {
  buildContextDiagram,
  findClosestPairFromData,
} from '../utils/taxonomy.ts'
import { comboKey } from './gameUtils.ts'

import type { Organism } from '../data/organisms.ts'
import type { SurprisingScenario } from '../data/surprisingFacts.ts'
import type { DiagramNode, LcaResult, TaxonomyData } from '../utils/taxonomy.ts'
import type { RoundResult } from './GameOverScreen.tsx'

export interface ResultData {
  correct: boolean
  sister1: Organism
  sister2: Organism
  outgroup: Organism
  cladeLabel: string
  sisterMrca: LcaResult
  overallMrca: LcaResult
  isPolytomy: boolean
  score: number
  funFact?: string
  diagram?: DiagramNode
  sources?: { url: string; label: string }[]
  activelyDebated?: boolean
}

function computeResult(orgs: Organism[], data: TaxonomyData) {
  const taxIds: [number, number, number] = [
    orgs[0].ncbiTaxId,
    orgs[1].ncbiTaxId,
    orgs[2].ncbiTaxId,
  ]
  const pair = findClosestPairFromData(taxIds, data)
  const byTaxId = (taxId: number) => orgs[taxIds.indexOf(taxId)]
  return {
    sister1: byTaxId(pair.sister1TaxId),
    sister2: byTaxId(pair.sister2TaxId),
    outgroup: byTaxId(pair.outgroupTaxId),
    cladeLabel: pair.sisterLca.name,
    sisterMrca: pair.sisterLca,
    overallMrca: pair.overallLca,
    isPolytomy: pair.isPolytomy,
  }
}

export function buildResult(
  round: Organism[],
  selected: number[],
  data: TaxonomyData,
  scenarios: SurprisingScenario[] | null,
  hintUsed: boolean,
) {
  const scenario = scenarios?.find(
    s => comboKey(s.organisms) === comboKey(round),
  )

  const pairResult = computeResult(round, data)

  let correct: boolean
  if (scenario?.correctPair) {
    const userPicked = new Set(selected.map(i => round[i].commonName))
    correct = scenario.correctPair.every(name => userPicked.has(name))
  } else {
    const userPickedTaxIds = new Set(selected.map(i => round[i].ncbiTaxId))
    correct =
      pairResult.isPolytomy ||
      (userPickedTaxIds.has(pairResult.sister1.ncbiTaxId) &&
        userPickedTaxIds.has(pairResult.sister2.ncbiTaxId))
  }

  const resultData: ResultData = {
    ...pairResult,
    correct,
    score: 0,
  }

  if (scenario) {
    resultData.funFact = scenario.funFact
    resultData.sources = scenario.sources
    if (scenario.activelyDebated === true) {
      resultData.activelyDebated = true
      resultData.correct = true
    }
    if (scenario.correctPair) {
      const cp = scenario.correctPair
      const sister1 = round.find(o => o.commonName === cp[0])
      const sister2 = round.find(o => o.commonName === cp[1])
      const outgroup = round.find(
        o => o.commonName !== cp[0] && o.commonName !== cp[1],
      )
      if (sister1 && sister2 && outgroup) {
        resultData.sister1 = sister1
        resultData.sister2 = sister2
        resultData.outgroup = outgroup
        resultData.isPolytomy = false
      } else {
        console.error(
          'correctPair names not found in round',
          cp,
          round.map(o => o.commonName),
        )
      }
    }
  }

  if (!resultData.isPolytomy) {
    resultData.diagram = buildContextDiagram(
      resultData.sister1,
      resultData.sister2,
      resultData.outgroup,
      resultData.sisterMrca.taxId,
      resultData.overallMrca.taxId,
      data,
    )
  }

  resultData.score = calculateScore(resultData.correct, hintUsed ? 1 : 0)
  return resultData
}

export function toRoundResult(
  round: Organism[],
  result: ResultData,
): RoundResult {
  return {
    correct: result.correct,
    score: result.score,
    organisms: round.map(o => o.commonName),
    answer:
      result.isPolytomy || result.activelyDebated === true
        ? []
        : [result.sister1.commonName, result.sister2.commonName],
  }
}
