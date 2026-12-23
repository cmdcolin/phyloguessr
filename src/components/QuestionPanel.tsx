import { getDifficulty } from '../utils/storage.ts'
import Button from './Button.tsx'
import { comboKey } from './gameUtils.ts'
import { MapToggle } from './MapToggle.tsx'
import OrganismCard from './OrganismCard.tsx'
import SkipButton from './SkipButton.tsx'
import { MAP_COLORS } from './SpeciesMap.tsx'
import Timer from './Timer.tsx'

import type { Organism } from '../data/organisms.ts'
import type { useHints } from './gameHooks.ts'
import type { ReactNode } from 'react'

export default function QuestionPanel({
  round,
  selected,
  onToggle,
  hintState,
  onHint,
  onSubmit,
  onSkip,
  onExpire,
  children,
}: {
  round: Organism[]
  selected: number[]
  onToggle: (index: number) => void
  hintState: Pick<
    ReturnType<typeof useHints>,
    'hints' | 'hintLoading' | 'hintUsed' | 'showHintPenalty'
  >
  onHint: () => void
  onSubmit: () => void
  onSkip?: () => void
  onExpire: () => void
  children: ReactNode
}) {
  const difficulty = getDifficulty()
  const { hints, hintLoading, hintUsed, showHintPenalty } = hintState
  return (
    <div className="selecting">
      <div className="game-meta">{children}</div>
      <Timer key={comboKey(round)} onExpire={onExpire} />
      <p className="selecting-prompt">
        Choose the two organisms you think are most closely related
      </p>
      <div className="cards">
        {round.map((org, i) => (
          <OrganismCard
            key={org.ncbiTaxId}
            commonName={org.commonName}
            scientificName={org.scientificName}
            imageUrl={org.imageUrl ?? null}
            selected={selected.includes(i)}
            onClick={() => {
              onToggle(i)
            }}
            mapColor={MAP_COLORS[i % MAP_COLORS.length]}
            difficulty={difficulty}
            hint={
              hintUsed ? (hintLoading ? 'Loading...' : hints[i]) : undefined
            }
          />
        ))}
      </div>
      <div className="selecting-actions">
        <div className="hint-btn-wrap">
          {!hintUsed && (
            <button
              className="hint-btn"
              onClick={onHint}
              title="Show hints for all organisms (-50% pts)"
            >
              💡
            </button>
          )}
          {showHintPenalty && (
            <span className="hint-penalty-toast">−50% pts</span>
          )}
        </div>

        <Button onClick={onSubmit} disabled={selected.length !== 2}>
          Submit
        </Button>
        {onSkip && <SkipButton onClick={onSkip} />}
      </div>
      <MapToggle organisms={round} difficulty={difficulty} />
    </div>
  )
}
