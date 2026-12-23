import { useCallback, useEffect, useState } from 'react'

import { loadSurprisingScenarios } from '../data/surprisingFacts.ts'
import { DISPLAY_TREE } from '../utils/cladePresets.ts'
import { capitalize, shuffled } from '../utils/format.ts'
import { TOTAL_QUESTIONS } from '../utils/scoring.ts'
import { sessionStorageGetItem } from '../utils/storage.ts'
import {
  findClosestPairFromData,
  findTaxId,
  loadEasyTaxonomyData,
  loadSpeciesPool,
  loadTaxonomyData,
  pickThreeFromClade,
  pickThreeHardModeDistance,
  pickThreeMicrobialCrossKingdom,
  poolEntryToOrganism,
} from '../utils/taxonomy.ts'
import AdvancedTaxonSearch from './AdvancedTaxonSearch.tsx'
import Button from './Button.tsx'
import { useHints, useSeenCombos } from './gameHooks.ts'
import GameOverScreen from './GameOverScreen.tsx'
import { LoadingPanel, TimedOutPanel } from './GamePanels.tsx'
import {
  buildRetryUrl,
  buildShareUrl,
  comboKey,
  loadRunFor,
  markUrlTimedOut,
  parseSharedIds,
  resolveOrganism,
  saveRun,
  toggleSelect,
  updateUrlWithQuestion,
} from './gameUtils.ts'
import Header from './Header.tsx'
import QuestionPanel from './QuestionPanel.tsx'
import ResultScreen from './ResultScreen.tsx'
import { buildResult, toRoundResult } from './roundResult.ts'
import { TaxLink } from './TaxLink.tsx'

import type { Organism } from '../data/organisms.ts'
import type { SurprisingScenario } from '../data/surprisingFacts.ts'
import type { SpeciesPoolEntry, TaxonomyData } from '../utils/taxonomy.ts'
import type { RoundResult } from './GameOverScreen.tsx'
import type { LoadingAction } from './GamePanels.tsx'
import type { SavedRun } from './gameUtils.ts'
import type { ResultData } from './roundResult.ts'

type GameState =
  | 'customizing'
  | 'loading'
  | 'selecting'
  | 'timedOut'
  | 'result'
  | 'scenariosCompleted'
  | 'gameOver'
type GameMode = 'easy' | 'tricky' | 'random' | 'custom'

export default function Game({ mode }: { mode: GameMode }) {
  const isScenarioMode = mode === 'easy' || mode === 'tricky'
  const shownScenariosKey = `shownScenarios:${mode}`
  const runKey = `phyloRun:${mode}`
  const [state, setState] = useState<GameState>(
    mode === 'custom' ? 'customizing' : 'loading',
  )
  const [round, setRound] = useState<Organism[] | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [result, setResult] = useState<ResultData | null>(null)
  const [taxonomyData, setTaxonomyData] = useState<TaxonomyData | null>(null)
  const [speciesPool, setSpeciesPool] = useState<SpeciesPoolEntry[] | null>(
    null,
  )
  const [scenarios, setScenarios] = useState<SurprisingScenario[] | null>(null)
  const [loadingMessage, setLoadingMessage] = useState('')
  const [loadingAction, setLoadingAction] = useState<LoadingAction>(undefined)
  const [shownScenarioIndices, setShownScenarioIndices] = useState<Set<number>>(
    () => {
      const saved: unknown = JSON.parse(
        sessionStorageGetItem(shownScenariosKey) ?? '[]',
      )
      return new Set(
        Array.isArray(saved)
          ? saved.filter((i): i is number => typeof i === 'number')
          : [],
      )
    },
  )

  const [questionNumber, setQuestionNumber] = useState(1)
  const [totalScore, setTotalScore] = useState(0)
  const [roundResults, setRoundResults] = useState<RoundResult[]>([])
  const hintState = useHints()
  const { hintUsed, resetHints, loadHints } = hintState
  const [isSharedQuestion, setIsSharedQuestion] = useState(false)

  const [randomClade, setRandomClade] = useState<{
    taxId: number
    name: string
    rank: string
  } | null>(null)
  const [cladeFilter, setCladeFilter] = useState(() =>
    typeof window !== 'undefined'
      ? (new URLSearchParams(window.location.search).get('id') ?? '')
      : '',
  )

  const [isMulti, setIsMulti] = useState(false)
  const { seenCombos, recordCombo, clearSeenCombos } =
    useSeenCombos('phyloSeenCombos')

  const startRound = useCallback(
    async ({
      shown = shownScenarioIndices,
      seen = seenCombos,
      answeredCount = roundResults.length,
    }: {
      shown?: Set<number>
      seen?: Set<string>
      answeredCount?: number
    } = {}) => {
      setState('loading')
      setLoadingAction(undefined)
      setSelected([])
      setResult(null)
      resetHints()

      let data = taxonomyData
      if (!data) {
        setLoadingMessage('Downloading taxonomy data...')
        data = isScenarioMode
          ? await loadEasyTaxonomyData()
          : await loadTaxonomyData()
        setTaxonomyData(data)
      }

      if (isScenarioMode) {
        let loadedScenarios = scenarios
        if (!loadedScenarios) {
          setLoadingMessage('Loading scenarios...')
          loadedScenarios = await loadSurprisingScenarios()
          setScenarios(loadedScenarios)
        }
        setLoadingMessage('Loading organisms...')
        const unshown = loadedScenarios
          .map((s, i) => ({ s, i }))
          .filter(({ s, i }) => {
            if (
              s.difficulty !== mode ||
              shown.has(i) ||
              seen.has(comboKey(s.organisms))
            ) {
              return false
            }
            const taxIds: [number, number, number] = [
              s.organisms[0].ncbiTaxId,
              s.organisms[1].ncbiTaxId,
              s.organisms[2].ncbiTaxId,
            ]
            if (s.correctPair) {
              return true
            }
            const pair = findClosestPairFromData(taxIds, data)
            return !pair.isPolytomy
          })
        let orgs
        if (unshown.length > 0) {
          const pick = unshown[Math.floor(Math.random() * unshown.length)]
          const next = new Set(shown)
          next.add(pick.i)
          setShownScenarioIndices(next)
          sessionStorage.setItem(shownScenariosKey, JSON.stringify([...next]))
          orgs = [...pick.s.organisms]
        } else {
          if (answeredCount > 0) {
            setState('gameOver')
          } else {
            setState('scenariosCompleted')
          }
          return
        }
        const shuffledOrgs = shuffled(orgs)
        recordCombo(shuffledOrgs)
        setRound(shuffledOrgs)
        updateUrlWithQuestion(shuffledOrgs)
        setState('selecting')
      } else {
        let pool = speciesPool

        if (!pool) {
          setLoadingMessage('Downloading species pool...')
          pool = await loadSpeciesPool()
          setSpeciesPool(pool)
        }

        setLoadingMessage('Picking species...')
        setRandomClade(null)

        let isMicroMode = cladeFilter.trim() === 'micro'
        let cladeTaxId: number | undefined
        if (cladeFilter.trim() && !isMicroMode) {
          cladeTaxId = findTaxId(cladeFilter.trim(), data)
          if (cladeTaxId === undefined) {
            if (mode === 'custom') {
              setLoadingMessage(`"${cladeFilter.trim()}" not found in taxonomy`)
              return
            }
            setCladeFilter('')
          }
        }

        let finalOrgs: Organism[] = []
        let finalClade:
          | { taxId: number; name: string; rank: string }
          | undefined

        for (let attempt = 0; attempt < 20; attempt++) {
          let picks: SpeciesPoolEntry[]
          let attemptClade:
            | { taxId: number; name: string; rank: string }
            | undefined

          const microPicks = isMicroMode
            ? pickThreeMicrobialCrossKingdom(pool, data)
            : undefined
          if (isMicroMode && !microPicks) {
            if (mode === 'custom') {
              setLoadingMessage('Not enough microorganisms in the pool')
              return
            }
            setCladeFilter('')
            isMicroMode = false
          }

          if (microPicks) {
            picks = microPicks
            attemptClade = { taxId: 0, name: 'Microorganisms', rank: '' }
          } else if (cladeTaxId !== undefined) {
            const cladePicks = pickThreeFromClade(cladeTaxId, pool, data)
            if (!cladePicks) {
              const label = data.names[String(cladeTaxId)] ?? cladeFilter.trim()
              setLoadingMessage(
                `Not enough species in "${label}" — try a broader group`,
              )
              setLoadingAction('back')
              return
            }
            picks = cladePicks
            const name = data.names[String(cladeTaxId)] ?? cladeFilter.trim()
            const rank = data.ranks[String(cladeTaxId)] ?? ''
            attemptClade = { taxId: cladeTaxId, name, rank }
          } else {
            const hardPick = pickThreeHardModeDistance(pool, data)
            picks = hardPick.picks
            attemptClade = hardPick.clade
          }

          const orgs = picks.map(entry => poolEntryToOrganism(entry, mode))

          const taxIds: [number, number, number] = [
            orgs[0].ncbiTaxId,
            orgs[1].ncbiTaxId,
            orgs[2].ncbiTaxId,
          ]
          const pair = findClosestPairFromData(taxIds, data)
          if (pair.isPolytomy || seen.has(comboKey(orgs))) {
            continue
          }

          finalOrgs = orgs
          finalClade = attemptClade
          break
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
        setRound(finalOrgs)
        updateUrlWithQuestion(finalOrgs)
        setState('selecting')
      }
    },
    [
      mode,
      isScenarioMode,
      shownScenariosKey,
      taxonomyData,
      speciesPool,
      scenarios,
      cladeFilter,
      shownScenarioIndices,
      seenCombos,
      roundResults.length,
      resetHints,
      recordCombo,
    ],
  )

  const loadSharedQuestion = useCallback(
    async (
      taxIds: number[],
      opts: {
        isShared: boolean
        targetState: 'selecting' | 'timedOut'
        answer: SavedRun['answer']
      },
    ) => {
      setState('loading')
      setLoadingMessage('Loading shared question...')

      let loadedScenarios = scenarios
      if (isScenarioMode && !loadedScenarios) {
        setLoadingMessage('Loading scenarios...')
        loadedScenarios = await loadSurprisingScenarios()
        setScenarios(loadedScenarios)
      }
      const sharedKey = comboKey(taxIds.map(ncbiTaxId => ({ ncbiTaxId })))
      const scenario = loadedScenarios?.find(
        s => comboKey(s.organisms) === sharedKey,
      )

      let data = taxonomyData
      if (!data) {
        setLoadingMessage('Downloading taxonomy data...')
        data = scenario
          ? await loadEasyTaxonomyData()
          : await loadTaxonomyData()
        setTaxonomyData(data)
      }

      let pool = speciesPool
      if (!pool && !scenario) {
        setLoadingMessage('Downloading species pool...')
        pool = await loadSpeciesPool()
        setSpeciesPool(pool)
      }

      const orgs: Organism[] = []
      for (const id of taxIds) {
        const org =
          scenario?.organisms.find(o => o.ncbiTaxId === id) ??
          resolveOrganism(id, pool, data)
        if (!org) {
          setLoadingMessage('Could not find one of the shared species.')
          void startRound()
          return
        }
        orgs.push(org)
      }

      recordCombo(orgs)
      setRound(orgs)
      setIsSharedQuestion(opts.isShared)
      if (opts.answer) {
        setSelected(opts.answer.selected)
        setResult({
          ...buildResult(
            orgs,
            opts.answer.selected,
            data,
            loadedScenarios,
            false,
          ),
          score: opts.answer.score,
        })
        setState('result')
      } else {
        setState(opts.targetState)
      }
    },
    [
      isScenarioMode,
      taxonomyData,
      speciesPool,
      scenarios,
      startRound,
      recordCombo,
    ],
  )

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const isTimedOut = params.get('timedout') === '1'
    const isRetry = params.get('retry') === '1'
    const sharedIds = parseSharedIds()

    if (sharedIds) {
      const saved = loadRunFor(runKey, sharedIds)
      if (saved) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setQuestionNumber(saved.questionNumber)
        setTotalScore(saved.totalScore)
        setRoundResults(saved.roundResults)
      }
      void loadSharedQuestion(sharedIds, {
        isShared: saved ? saved.isSharedQuestion : !isTimedOut && !isRetry,
        targetState: isTimedOut ? 'timedOut' : 'selecting',
        answer: saved?.answer ?? null,
      })
    } else if (mode === 'custom') {
      void loadTaxonomyData().then(setTaxonomyData)
    } else {
      void startRound()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies

  useEffect(() => {
    if (round) {
      saveRun(runKey, {
        ids: round.map(o => o.ncbiTaxId),
        questionNumber,
        totalScore,
        roundResults,
        isSharedQuestion,
        answer: result ? { selected, score: result.score } : null,
      })
    }
  }, [
    runKey,
    round,
    questionNumber,
    totalScore,
    roundResults,
    isSharedQuestion,
    result,
    selected,
  ])

  const handleHint = useCallback(async () => {
    if (!round || hintUsed) return
    await loadHints(round)
  }, [round, hintUsed, loadHints])

  const handleSubmit = () => {
    if (round && taxonomyData && selected.length === 2) {
      const resultData = buildResult(
        round,
        selected,
        taxonomyData,
        scenarios,
        hintUsed,
      )
      setTotalScore(prev => prev + resultData.score)
      setRoundResults(prev => [...prev, toRoundResult(round, resultData)])
      setResult(resultData)
      setState('result')
    }
  }

  const isLastQuestion = questionNumber >= TOTAL_QUESTIONS

  const startNewRun = useCallback(() => {
    setQuestionNumber(1)
    setTotalScore(0)
    setRoundResults([])
    setIsSharedQuestion(false)
    void startRound({ answeredCount: 0 })
  }, [startRound])

  const handleNextQuestion = useCallback(() => {
    if (isSharedQuestion) {
      startNewRun()
    } else if (isLastQuestion) {
      setState('gameOver')
    } else {
      setQuestionNumber(prev => prev + 1)
      void startRound()
    }
  }, [isLastQuestion, isSharedQuestion, startNewRun, startRound])

  const handleSkip = () => {
    if (isSharedQuestion) {
      startNewRun()
    } else {
      void startRound()
    }
  }

  const handleRestartScenarios = () => {
    const shown = new Set<number>()
    const seen = new Set<string>()
    setShownScenarioIndices(shown)
    sessionStorage.removeItem(shownScenariosKey)
    clearSeenCombos()
    void startRound({ shown, seen })
  }

  const handleRetry = () => {
    history.replaceState(null, '', buildRetryUrl())
    setSelected([])
    setState('selecting')
  }

  return (
    <div className="game">
      <Header />

      {state === 'customizing' && (
        <div className="custom-screen">
          <h2>Choose Your Challenge</h2>

          <div className="custom-species-toggle">
            <button
              className={`species-toggle-btn ${!isMulti ? 'active' : ''}`}
              onClick={() => setIsMulti(false)}
            >
              3 species
            </button>
            <button
              className={`species-toggle-btn ${isMulti ? 'active' : ''}`}
              onClick={() => setIsMulti(true)}
            >
              6 species
            </button>
          </div>

          <div className="clade-tree-wrap">
            <div className="clade-tree">
              {DISPLAY_TREE.map((entry, i) => {
                if (entry.type === 'header') {
                  return (
                    <div key={`h${i}`} className="clade-tree-header">
                      {entry.label}
                    </div>
                  )
                }
                const href = isMulti
                  ? `/multi?id=${entry.id}`
                  : entry.id === 'micro'
                    ? '/random?id=micro'
                    : `/random?id=${entry.id}`
                return (
                  <a
                    key={entry.id}
                    className={`clade-tree-item clade-tree-link ${cladeFilter === entry.id ? 'active' : ''}`}
                    href={href}
                  >
                    <span className="clade-tree-prefix">{entry.prefix}</span>
                    <span className="clade-tree-node">
                      {entry.emoji !== undefined && (
                        <span className="clade-tree-emoji">{entry.emoji}</span>
                      )}
                      <span
                        className={`clade-tree-label${entry.emoji !== undefined ? '' : ' clade-tree-label-muted'}`}
                      >
                        {entry.label}
                      </span>
                    </span>
                  </a>
                )
              })}
            </div>
          </div>

          <AdvancedTaxonSearch taxonomyData={taxonomyData} />

          <div className="custom-actions">
            <Button variant="secondary" href="/">
              ⏮ Back
            </Button>
          </div>
        </div>
      )}

      {state === 'scenariosCompleted' && (
        <div className="easy-completed">
          <p>
            You&apos;ve completed all{' '}
            {scenarios?.filter(s => s.difficulty === mode).length ?? 0} curated
            scenarios!
          </p>
          <div className="selecting-actions">
            <Button onClick={handleRestartScenarios}>
              Restart {mode === 'easy' ? 'Easy' : 'Tricky'} Mode
            </Button>
            <Button variant="secondary" href="/">
              ⏮ Back
            </Button>
          </div>
        </div>
      )}

      {state === 'loading' && (
        <LoadingPanel
          message={loadingMessage}
          action={loadingAction}
          onRetry={() => {
            void startRound()
          }}
        />
      )}

      {state === 'selecting' && round && (
        <QuestionPanel
          round={round}
          selected={selected}
          onToggle={i => setSelected(prev => toggleSelect(prev, i))}
          hintState={hintState}
          onHint={() => {
            void handleHint()
          }}
          onSubmit={handleSubmit}
          onSkip={handleSkip}
          onExpire={() => {
            markUrlTimedOut()
            setState('timedOut')
          }}
        >
          {!isSharedQuestion && (
            <div className="game-progress">
              <span className="game-progress-question">
                Question {questionNumber}/{TOTAL_QUESTIONS}
              </span>
              <span className="game-progress-score">
                Score: <strong>{totalScore}</strong>
              </span>
            </div>
          )}
          {mode === 'tricky' && (
            <p className="mode-note">
              Tricky mode: obscure species and surprising relatives.
            </p>
          )}
          {randomClade && (
            <p className="clade-label">
              Group:{' '}
              <TaxLink name={randomClade.name} taxId={randomClade.taxId} />
              {randomClade.rank ? ` (${randomClade.rank})` : ''}
            </p>
          )}
        </QuestionPanel>
      )}

      {state === 'timedOut' && round && (
        <TimedOutPanel onRetry={handleRetry} onSkip={handleSkip} />
      )}

      {state === 'result' && result && taxonomyData && round && (
        <ResultScreen
          result={result}
          round={round}
          selected={selected}
          taxonomyData={taxonomyData}
          shareUrl={buildShareUrl(round)}
          onPlayAgain={handleNextQuestion}
          questionLabel={
            isSharedQuestion
              ? undefined
              : `Question ${questionNumber}/${TOTAL_QUESTIONS} · Score: ${totalScore}`
          }
        />
      )}

      {state === 'gameOver' && (
        <GameOverScreen
          modeLabel={capitalize(mode)}
          totalScore={totalScore}
          roundResults={roundResults}
          action={<Button onClick={startNewRun}>Play Again</Button>}
        />
      )}
    </div>
  )
}
