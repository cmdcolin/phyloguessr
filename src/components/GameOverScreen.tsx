import { capitalize } from '../utils/format.ts'
import { MAX_POINTS } from '../utils/scoring.ts'
import Button from './Button.tsx'
import { useCopy } from './gameHooks.ts'
import { buildModeUrl, buildResultText } from './gameUtils.ts'

import type { ReactNode } from 'react'

export interface RoundResult {
  correct: boolean
  score: number
  organisms: string[]
  // Common names of the closest pair, empty when there is no settled answer
  answer: string[]
}

export default function GameOverScreen({
  modeLabel,
  totalScore,
  roundResults,
  action,
  note,
}: {
  modeLabel: string
  totalScore: number
  roundResults: RoundResult[]
  action: ReactNode
  note?: string
}) {
  const { copied, copy } = useCopy()
  const maxPossible = roundResults.length * MAX_POINTS
  const percentage =
    maxPossible > 0 ? Math.round((totalScore / maxPossible) * 100) : 0

  return (
    <div className="game-over">
      <h2 className="game-over-title">Game Over</h2>
      <div className="game-over-score">
        <span className="game-over-points">{totalScore.toLocaleString()}</span>
        <span className="game-over-max"> / {maxPossible.toLocaleString()}</span>
      </div>
      <div className="game-over-percentage">{percentage}%</div>
      <div className="game-over-actions">
        {action}
        <Button
          variant="secondary"
          onClick={() => {
            copy(buildResultText(modeLabel, roundResults, buildModeUrl()))
          }}
        >
          {copied ? 'Copied!' : 'Copy result'}
        </Button>
      </div>
      {note !== undefined && <p className="game-over-note">{note}</p>}
      <p className="game-over-legend">
        The closest relatives in each question are in <strong>bold</strong>
      </p>
      <div className="game-over-rounds">
        {roundResults.map((r, i) => (
          <div
            key={i}
            className={`game-over-round ${r.correct ? 'correct' : r.score > 0 ? 'medium' : 'wrong'}`}
          >
            <span className="game-over-round-num">Q{i + 1}</span>
            <span className="game-over-round-organisms">
              {r.organisms.map((name, j) => (
                <span key={name}>
                  {j > 0 && ' · '}
                  {r.answer.includes(name) ? (
                    <strong>{capitalize(name)}</strong>
                  ) : (
                    capitalize(name)
                  )}
                </span>
              ))}
              {r.answer.length === 0 && ' (no settled answer)'}
            </span>
            <span
              className={`game-over-round-result ${r.correct ? 'correct' : r.score > 0 ? 'medium' : 'wrong'}`}
            >
              {r.correct ? '✓' : r.score > 0 ? '~' : '✗'}
            </span>
            <span className="game-over-round-score">
              {r.score > 0 ? `+${r.score}` : '0'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
