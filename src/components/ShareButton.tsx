import { useCopy } from './gameHooks.ts'

export function ShareButton({ url }: { url: string }) {
  const { copied, copy } = useCopy()
  return (
    <button
      className="share-icon-btn"
      title={copied ? 'Copied!' : 'Share link'}
      onClick={() => {
        copy(url)
      }}
    >
      {copied ? '✓' : '🔗'}
    </button>
  )
}
