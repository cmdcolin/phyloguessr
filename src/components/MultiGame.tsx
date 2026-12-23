import { useCallback, useEffect, useState } from 'react'

import { shuffled } from '../utils/format.ts'
import { TOTAL_QUESTIONS, calculateMultiScore } from '../utils/scoring.ts'
import {
  findTaxId,
  getAllPairLcas,
  lcaClosenessScore,
  loadSpeciesPool,
  loadTaxonomyData,
  pickNFromClade,
  pickNHardModeDistance,
} from '../utils/taxonomy.ts'
import Button from './Button.tsx'
import { useHints, useSeenCombos } from './gameHooks.ts'
import GameOverScreen from './GameOverScreen.tsx'
import {
  buildRetryUrl,
  buildShareUrl,
  comboKey,
  getDifficulty,
  loadRunFor,
  markUrlTimedOut,
  parseSharedIds,
  resolveOrganism,
  saveRun,
  toggleSelect,
  updateUrlWithQuestion,
} from './gameUtils.ts'
import Header from './Header.tsx'
import MultiResultScreen from './MultiResultScreen.tsx'
import OrganismCard from './OrganismCard.tsx'
import SkipButton from './SkipButton.tsx'
import { TaxLink } from './TaxLink.tsx'
import Timer from './Timer.tsx'

import type { Organism } from '../data/organisms.ts'
import type { SpeciesPoolEntry, TaxonomyData } from '../utils/taxonomy.ts'
import type { RoundResult } from './GameOverScreen.tsx'
import type { SavedRun } from './gameUtils.ts'
import type { MultiResultData } from './MultiResultScreen.tsx'

type GameState = 'loading' | 'selecting' | 'timedOut' | 'result' | 'gameOver'

const SPECIES_COUNT = 6
const RUN_KEY = 'phyloRun:multi'

function buildMultiResult(
  organisms: Organism[],
  selected: number[],
  data: TaxonomyData,
  hintUsed: boolean,
) {
  const taxIds = organisms.map(o => o.ncbiTaxId)
  const allPairs = getAllPairLcas(taxIds, data)
  const bestPair = allPairs[0]

  const userTaxA = organisms[selected[0]].ncbiTaxId
  const userTaxB = organisms[selected[1]].ncbiTaxId
  const userPair = allPairs.find(
    p =>
      (p.taxIdA === userTaxA && p.taxIdB === userTaxB) ||
      (p.taxIdA === userTaxB && p.taxIdB === userTaxA),
  )
  if (userPair) {
    const userScore = lcaClosenessScore(userPair.lca, data)
    const betterCount = allPairs.filter(
      p => lcaClosenessScore(p.lca, data) > userScore,
    ).length
    const rank = betterCount + 1
    const score = calculateMultiScore(rank, allPairs.length, hintUsed)

    const resultData: MultiResultData = {
      score,
      rank,
      totalPairs: allPairs.length,
      userPair,
      bestPair,
      allPairs,
      organisms,
    }
    return resultData
  }
  return null
}

export default function MultiGame() {
  const difficulty = getDifficulty()
  const cladeFilter =
    typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('id') ?? '')
      : ''
  const [state, setState] = useState<GameState>('loading')
  const [organisms, setOrganisms] = useState<Organism[]>([])
  const [selected, setSelected] = useState<number[]>([])
  const [result, setResult] = useState<MultiResultData | null>(null)
  const [taxonomyData, setTaxonomyData] = useState<TaxonomyData | null>(null)
  const [speciesPool, setSpeciesPool] = useState<SpeciesPoolEntry[] | null>(
    null,
  )
  const [loadingMessage, setLoadingMessage] = useState('')
  const [loadingAction, setLoadingAction] = useState<
    'retry' | 'back' | undefined
  >(undefined)
  const {
    hints,
    hintLoading,
    hintUsed,
    showHintPenalty,
    resetHints,
    loadHints,
  } = useHints()
  const [hintsVisible, setHintsVisible] = useState(false)
  const [questionNumber, setQuestionNumber] = useState(1)
  const [totalScore, setTotalScore] = useState(0)
  const [roundResults, setRoundResults] = useState<RoundResult[]>([])

  const [randomClade, setRandomClade] = useState<{
    taxId: number
    name: string
    rank: string
  } | null>(null)
  const { seenCombos, recordCombo } = useSeenCombos('phyloMultiSeenCombos')

  const startRound = useCallback(async () => {
    setState('loading')
    setLoadingAction(undefined)
    setSelected([])
    setResult(null)
    resetHints()
    setHintsVisible(false)

    let data = taxonomyData
    if (!data) {
      setLoadingMessage('Downloading taxonomy data...')
      data = await loadTaxonomyData()
      setTaxonomyData(data)
    }

    let pool = speciesPool
    if (!pool) {
      setLoadingMessage('Downloading species pool...')
      pool = await loadSpeciesPool()
      setSpeciesPool(pool)
    }

    setLoadingMessage('Picking species...')
    setRandomClade(null)

    const cladeQuery = cladeFilter.trim()
    const cladeTaxId = cladeQuery ? findTaxId(cladeQuery, data) : undefined

    let finalOrgs: Organism[] = []
    let finalClade: { taxId: number; name: string; rank: string } | undefined

    for (let attempt = 0; attempt < 20; attempt++) {
      let picks: SpeciesPoolEntry[]
      if (cladeTaxId !== undefined) {
        const cladePicks = pickNFromClade(SPECIES_COUNT, cladeTaxId, pool, data)
        if (!cladePicks) {
          const label = data.names[String(cladeTaxId)] ?? cladeQuery
          setLoadingMessage(
            `Not enough species in "${label}" — try a broader group`,
          )
          setLoadingAction('back')
          return
        }
        picks = cladePicks
        const name = data.names[String(cladeTaxId)] ?? cladeQuery
        const rank = data.ranks[String(cladeTaxId)] ?? ''
        finalClade = { taxId: cladeTaxId, name, rank }
      } else {
        const hardResult = pickNHardModeDistance(
          SPECIES_COUNT,
          pool,
          data,
          'order',
        )
        picks = hardResult.picks
        finalClade = hardResult.clade
      }

      const orgs: Organism[] = picks.map(
        ([taxId, commonName, scientificName, imageUrl]) => ({
          commonName,
          scientificName,
          ncbiTaxId: taxId,
          wikiTitle: scientificName.replace(/ /g, '_'),
          group: 'multi',
          imageUrl,
        }),
      )

      if (seenCombos.has(comboKey(orgs))) {
        continue
      }

      const taxIds = orgs.map(o => o.ncbiTaxId)
      const pairs = getAllPairLcas(taxIds, data)
      if (
        pairs.length >= 2 &&
        lcaClosenessScore(pairs[0].lca, data) >
          lcaClosenessScore(pairs[1].lca, data)
      ) {
        finalOrgs = orgs
        break
      }
    }

    if (finalOrgs.length === 0) {
      setLoadingMessage(
        "Couldn't find a valid set of species — please try again",
      )
      setLoadingAction('retry')
      return
    }
    if (finalClade) {
      setRandomClade(finalClade)
    }
    recordCombo(finalOrgs)
    const shuffledOrgs = shuffled(finalOrgs)
    setOrganisms(shuffledOrgs)
    updateUrlWithQuestion(shuffledOrgs)
    setState('selecting')
  }, [
    taxonomyData,
    speciesPool,
    seenCombos,
    cladeFilter,
    resetHints,
    recordCombo,
  ])

  const loadSharedQuestion = useCallback(
    async (
      taxIds: number[],
      targetState: 'selecting' | 'timedOut',
      answer: SavedRun['answer'],
    ) => {
      setState('loading')
      setLoadingMessage('Loading shared question...')

      let data = taxonomyData
      if (!data) {
        setLoadingMessage('Downloading taxonomy data...')
        data = await loadTaxonomyData()
        setTaxonomyData(data)
      }

      let pool = speciesPool
      if (!pool) {
        setLoadingMessage('Downloading species pool...')
        pool = await loadSpeciesPool()
        setSpeciesPool(pool)
      }

      const orgs: Organism[] = []
      for (const id of taxIds) {
        const org = resolveOrganism(id, pool, data)
        if (!org) {
          setLoadingMessage('Could not find one of the shared species.')
          void startRound()
          return
        }
        orgs.push(org)
      }

      recordCombo(orgs)
      setOrganisms(orgs)
      const restored = answer
        ? buildMultiResult(orgs, answer.selected, data, false)
        : null
      if (answer && restored) {
        setSelected(answer.selected)
        setResult({ ...restored, score: answer.score })
        setState('result')
      } else {
        setState(targetState)
      }
    },
    [taxonomyData, speciesPool, startRound, recordCombo],
  )

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const isTimedOut = params.get('timedout') === '1'
    const sharedIds = parseSharedIds()

    if (sharedIds) {
      const saved = loadRunFor(RUN_KEY, sharedIds)
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setQuestionNumber(saved.questionNumber)
        setTotalScore(saved.totalScore)
        setRoundResults(saved.roundResults)
      }
      void loadSharedQuestion(
        sharedIds,
        isTimedOut ? 'timedOut' : 'selecting',
        saved?.answer ?? null,
      )
    } else {
      void startRound()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies

  useEffect(() => {
    if (organisms.length > 0) {
      saveRun(RUN_KEY, {
        ids: organisms.map(o => o.ncbiTaxId),
        questionNumber,
        totalScore,
        roundResults,
        isSharedQuestion: false,
        answer: result ? { selected, score: result.score } : null,
      })
    }
  }, [organisms, questionNumber, totalScore, roundResults, result, selected])

  const handleHint = useCallback(async () => {
    if (hintUsed) {
      setHintsVisible(prev => !prev)
      return
    }
    setHintsVisible(true)
    await loadHints(organisms)
  }, [hintUsed, loadHints, organisms])

  const handleSubmit = () => {
    if (taxonomyData && organisms.length > 0 && selected.length === 2) {
      const resultData = buildMultiResult(
        organisms,
        selected,
        taxonomyData,
        hintUsed,
      )
      if (resultData) {
        // Pairs can tie for closest, so a rank-1 pick is itself an answer
        const answerPair =
          resultData.rank === 1 ? resultData.userPair : resultData.bestPair
        setTotalScore(prev => prev + resultData.score)
        setRoundResults(prev => [
          ...prev,
          {
            correct: resultData.rank === 1,
            score: resultData.score,
            organisms: organisms.map(o => o.commonName),
            answer: [
              organisms[answerPair.i].commonName,
              organisms[answerPair.j].commonName,
            ],
          },
        ])
        setResult(resultData)
        setState('result')
      }
    }
  }

  const isLastQuestion = questionNumber >= TOTAL_QUESTIONS

  const handleNextQuestion = useCallback(() => {
    if (isLastQuestion) {
      setState('gameOver')
    } else {
      setQuestionNumber(prev => prev + 1)
      void startRound()
    }
  }, [isLastQuestion, startRound])

  const handlePlayAgain = useCallback(() => {
    setQuestionNumber(1)
    setTotalScore(0)
    setRoundResults([])
    void startRound()
  }, [startRound])

  const handleRetry = () => {
    history.replaceState(null, '', buildRetryUrl())
    setSelected([])
    setState('selecting')
  }

  return (
    <div className="game">
      <Header />

      {state === 'loading' && (
        <div className="loading">
          {loadingMessage}
          {loadingAction === 'retry' && (
            <Button
              onClick={() => {
                void startRound()
              }}
            >
              Retry
            </Button>
          )}
          {loadingAction === 'back' && (
            <Button variant="secondary" href="/custom">
              ⏮ Back
            </Button>
          )}
        </div>
      )}

      {state === 'selecting' && organisms.length > 0 && (
        <div className="selecting">
          <div className="game-progress">
            <span className="game-progress-question">
              Question {questionNumber}/{TOTAL_QUESTIONS}
            </span>
            <span className="game-progress-score">
              Score: <strong>{totalScore}</strong>
            </span>
          </div>
          {randomClade && (
            <p className="clade-label">
              Group:{' '}
              <TaxLink name={randomClade.name} taxId={randomClade.taxId} />
              {randomClade.rank ? ` (${randomClade.rank})` : ''}
            </p>
          )}
          <Timer
            key={comboKey(organisms)}
            duration={60000}
            onExpire={() => {
              markUrlTimedOut()
              setState('timedOut')
            }}
          />
          <p className="selecting-prompt">
            Pick the two species you think are most closely related
          </p>
          <div className="cards multi-cards">
            {organisms.map((org, i) => (
              <OrganismCard
                key={org.ncbiTaxId}
                commonName={org.commonName}
                scientificName={org.scientificName}
                imageUrl={org.imageUrl ?? null}
                selected={selected.includes(i)}
                onClick={() => setSelected(prev => toggleSelect(prev, i))}
                difficulty={difficulty}
                hint={
                  hintsVisible
                    ? hintLoading
                      ? 'Loading...'
                      : hints[i]
                    : undefined
                }
              />
            ))}
          </div>
          <div className="selecting-actions">
            <div className="hint-btn-wrap">
              <button
                className="hint-btn"
                onClick={() => {
                  void handleHint()
                }}
                title={
                  hintUsed
                    ? 'Toggle hints'
                    : 'Show hints for all organisms (-50% pts)'
                }
                style={{ opacity: hintUsed && !hintsVisible ? 0.4 : 1 }}
              >
                💡
              </button>
              {showHintPenalty && (
                <span className="hint-penalty-toast">−50% pts</span>
              )}
            </div>
            <Button
              onClick={() => {
                handleSubmit()
              }}
              disabled={selected.length !== 2}
            >
              Submit
            </Button>
            <SkipButton
              onClick={() => {
                void startRound()
              }}
            />
          </div>
        </div>
      )}

      {state === 'timedOut' && (
        <div className="timed-out">
          <div className="result-banner wrong">Time's up!</div>
          <div className="selecting-actions">
            <Button onClick={handleRetry}>Try Again</Button>
            <SkipButton
              onClick={() => {
                void startRound()
              }}
            />
          </div>
        </div>
      )}

      {state === 'result' && result && taxonomyData && (
        <MultiResultScreen
          result={result}
          taxonomyData={taxonomyData}
          shareUrl={buildShareUrl(result.organisms)}
          onPlayAgain={handleNextQuestion}
          questionLabel={`Question ${questionNumber}/${TOTAL_QUESTIONS} · Score: ${totalScore}`}
        />
      )}
      {state === 'gameOver' && (
        <GameOverScreen
          modeLabel="6 species"
          totalScore={totalScore}
          roundResults={roundResults}
          onPlayAgain={handlePlayAgain}
        />
      )}
    </div>
  )
}
