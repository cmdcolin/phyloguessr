import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const TAXONOMY_DIR = join(ROOT, 'public', 'taxonomy')
export const BUILD_DIR = join(ROOT, '.taxonomy-build')
