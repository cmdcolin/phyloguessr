import { renameSync, writeFileSync } from 'fs'

export function writeFileAtomic(path, text) {
  const tmpPath = `${path}.${process.pid}.tmp`
  writeFileSync(tmpPath, text)
  renameSync(tmpPath, path)
}

export function writeJsonAtomic(
  path,
  value,
  { space, trailingNewline = false } = {},
) {
  writeFileAtomic(
    path,
    JSON.stringify(value, null, space) + (trailingNewline ? '\n' : ''),
  )
}
