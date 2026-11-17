export function sessionStorageGetItem(key: string) {
  if (typeof sessionStorage !== 'undefined') {
    return sessionStorage.getItem(key)
  }
  return null
}

export type Difficulty = ReturnType<typeof getDifficulty>

export function getDifficulty() {
  const saved =
    typeof localStorage === 'undefined'
      ? null
      : localStorage.getItem('phyloDifficulty')
  return saved === 'nolabels' || saved === 'hard' || saved === 'expert'
    ? 'nolabels'
    : 'normal'
}
