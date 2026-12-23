export interface DailyAnswer {
  // Tax IDs of the chosen pair, empty when time ran out
  picked: number[]
  hintUsed: boolean
}

export interface DailyRun {
  date: string
  // comboKey of each question, so a scenario update mid-day cannot swap the
  // questions under a run already started
  questions: string[]
  answers: DailyAnswer[]
  // Whether a hint was opened on the current question
  hintUsed: boolean
  phase: 'question' | 'result' | 'done'
}

const STORAGE_KEY = 'phyloDaily'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isDailyAnswer(value: unknown): value is DailyAnswer {
  return (
    isRecord(value) &&
    Array.isArray(value.picked) &&
    value.picked.every(id => typeof id === 'number') &&
    typeof value.hintUsed === 'boolean'
  )
}

function isDailyRun(value: unknown): value is DailyRun {
  return (
    isRecord(value) &&
    typeof value.date === 'string' &&
    Array.isArray(value.questions) &&
    value.questions.every(q => typeof q === 'string') &&
    Array.isArray(value.answers) &&
    value.answers.every(isDailyAnswer) &&
    typeof value.hintUsed === 'boolean' &&
    (value.phase === 'question'
      ? value.answers.length < value.questions.length
      : (value.phase === 'result' || value.phase === 'done') &&
        value.answers.length > 0 &&
        value.answers.length <= value.questions.length)
  )
}

export function loadDailyRun(date: string) {
  const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
  return isDailyRun(saved) && saved.date === date ? saved : null
}

export function saveDailyRun(run: DailyRun) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(run))
}
