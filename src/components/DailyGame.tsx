import { useEffect, useState } from 'react'

import { loadSurprisingScenarios } from '../data/surprisingFacts.ts'
import { loadEasyTaxonomyData } from '../utils/taxonomy.ts'
import Button from './Button.tsx'
import {
  DAILY_EASY,
  DAILY_TRICKY,
  dailyOrder,
  localDateKey,
  pickDaily,
} from './dailyQuestions.ts'
import { loadDailyRun, saveDailyRun } from './dailyRun.ts'
import { useHints } from './gameHooks.ts'
import GameOverScreen from './GameOverScreen.tsx'
import { comboKey, toggleSelect } from './gameUtils.ts'
import Header from './Header.tsx'
import QuestionPanel from './QuestionPanel.tsx'
import ResultScreen from './ResultScreen.tsx'
import { buildResult, toRoundResult } from './roundResult.ts'

import type { Organism } from '../data/organisms.ts'
import type { SurprisingScenario } from '../data/surprisingFacts.ts'
import type { TaxonomyData } from '../utils/taxonomy.ts'
import type { DailyRun } from './dailyRun.ts'

const QUESTION_COUNT = DAILY_EASY + DAILY_TRICKY

function questionUrl(scenario: SurprisingScenario, round: Organism[]) {
  const url = new URL(`/${scenario.difficulty}`, window.location.href)
  url.searchParams.set('ids', round.map(o => o.ncbiTaxId).join(','))
  return url.toString()
}

export default function DailyGame() {
  const [date] = useState(() => localDateKey(new Date()))
  const [loaded, setLoaded] = useState<{
    scenarios: SurprisingScenario[]
    taxonomyData: TaxonomyData
  } | null>(null)
  const [failed, setFailed] = useState(false)
  const [run, setRun] = useState<DailyRun | null>(() => loadDailyRun(date))
  const [selected, setSelected] = useState<number[]>([])
  const hintState = useHints()

  useEffect(() => {
    Promise.all([loadSurprisingScenarios(), loadEasyTaxonomyData()])
      .then(([scenarios, taxonomyData]) => {
        setLoaded({ scenarios, taxonomyData })
      })
      .catch((error: unknown) => {
        console.error(error)
        setFailed(true)
      })
  }, [])

  if (!loaded) {
    return (
      <div className="game">
        <Header />
        <div className="loading">
          {failed
            ? "Couldn't load today's questions. Please refresh to try again."
            : "Loading today's questions..."}
        </div>
      </div>
    )
  }

  const { scenarios, taxonomyData } = loaded
  const updateRun = (next: DailyRun) => {
    saveDailyRun(next)
    setRun(next)
  }

  const questions = (run?.questions ?? []).flatMap(key => {
    const scenario = scenarios.find(s => comboKey(s.organisms) === key)
    return scenario ? [{ scenario, round: dailyOrder(scenario, date) }] : []
  })

  // No run yet, or one whose questions no longer exist
  if (!run || questions.length !== run.questions.length) {
    return (
      <div className="game">
        <Header />
        <div className="daily-intro">
          <h2>Daily challenge</h2>
          <p className="daily-date">{date}</p>
          <p>
            {QUESTION_COUNT} questions, the same for everyone today. You have 30
            seconds for each and one try, and the last one is tricky.
          </p>
          <Button
            onClick={() => {
              updateRun({
                date,
                questions: pickDaily(scenarios, date).map(s =>
                  comboKey(s.organisms),
                ),
                answers: [],
                hintUsed: false,
                phase: 'question',
              })
            }}
          >
            Start
          </Button>
        </div>
      </div>
    )
  }

  const answered = run.answers.map(({ picked, hintUsed }, i) => {
    const { scenario, round } = questions[i]
    const picks = round.flatMap((o, j) =>
      picked.includes(o.ncbiTaxId) ? [j] : [],
    )
    const result = buildResult(round, picks, taxonomyData, scenarios, hintUsed)
    return { scenario, round, picks, result }
  })
  const totalScore = answered.reduce((sum, a) => sum + a.result.score, 0)

  const recordAnswer = (picked: number[]) => {
    updateRun({
      ...run,
      answers: [...run.answers, { picked, hintUsed: run.hintUsed }],
      phase: 'result',
    })
  }

  const handleNext = () => {
    setSelected([])
    hintState.resetHints()
    updateRun({
      ...run,
      hintUsed: false,
      phase: run.answers.length < questions.length ? 'question' : 'done',
    })
  }

  const current = questions.at(run.answers.length)
  const last = answered.at(-1)

  return (
    <div className="game">
      <Header />

      {run.phase === 'question' && current && (
        <QuestionPanel
          round={current.round}
          selected={selected}
          onToggle={i => setSelected(prev => toggleSelect(prev, i))}
          hintState={hintState}
          onHint={() => {
            updateRun({ ...run, hintUsed: true })
            void hintState.loadHints(current.round)
          }}
          onSubmit={() => {
            recordAnswer(selected.map(i => current.round[i].ncbiTaxId))
          }}
          onExpire={() => {
            recordAnswer([])
          }}
        >
          <div className="game-progress">
            <span className="game-progress-question">
              Daily {run.answers.length + 1}/{questions.length}
            </span>
            <span className="game-progress-score">
              Score: <strong>{totalScore}</strong>
            </span>
          </div>
        </QuestionPanel>
      )}

      {run.phase === 'result' && last && (
        <ResultScreen
          result={last.result}
          round={last.round}
          selected={last.picks}
          taxonomyData={taxonomyData}
          shareUrl={questionUrl(last.scenario, last.round)}
          onPlayAgain={handleNext}
          questionLabel={`Daily ${run.answers.length}/${questions.length} · Score: ${totalScore}`}
        />
      )}

      {run.phase === 'done' && (
        <GameOverScreen
          modeLabel={`Daily ${date}`}
          totalScore={totalScore}
          roundResults={answered.map(a => toRoundResult(a.round, a.result))}
          action={<Button href="/easy">Play Easy</Button>}
          note="That's today's challenge. New questions tomorrow."
        />
      )}
    </div>
  )
}
