export const MAX_POINTS = 100
export const TOTAL_QUESTIONS = 10

function applyHintPenalty(basePoints: number, hintCount: number) {
  return Math.round(basePoints / Math.pow(2, hintCount))
}

export function calculateMultiScore(
  rank: number,
  totalPairs: number,
  hintUsed: boolean,
) {
  const t = totalPairs <= 1 ? 1 : (totalPairs - rank) / (totalPairs - 1)
  return applyHintPenalty(t * t * MAX_POINTS, hintUsed ? 1 : 0)
}

export function calculateScore(correct: boolean, hintCount: number) {
  return correct ? applyHintPenalty(MAX_POINTS, hintCount) : 0
}
