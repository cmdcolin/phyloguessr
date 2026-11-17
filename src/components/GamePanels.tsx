import Button from './Button.tsx'
import SkipButton from './SkipButton.tsx'

export type LoadingAction = 'retry' | 'back' | undefined

export function LoadingPanel({
  message,
  action,
  onRetry,
}: {
  message: string
  action: LoadingAction
  onRetry: () => void
}) {
  return (
    <div className="loading">
      {message}
      {action === 'retry' && <Button onClick={onRetry}>Retry</Button>}
      {action === 'back' && (
        <Button variant="secondary" href="/custom">
          ⏮ Back
        </Button>
      )}
    </div>
  )
}

export function TimedOutPanel({
  onRetry,
  onSkip,
}: {
  onRetry: () => void
  onSkip: () => void
}) {
  return (
    <div className="timed-out">
      <div className="result-banner wrong">Time's up!</div>
      <div className="selecting-actions">
        <Button onClick={onRetry}>Try Again</Button>
        <SkipButton onClick={onSkip} />
      </div>
    </div>
  )
}
