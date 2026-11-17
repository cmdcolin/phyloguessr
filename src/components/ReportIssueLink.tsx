import type { Organism } from '../data/organisms.ts'

export function ReportIssueLink({
  organisms,
  titlePrefix,
}: {
  organisms: Organism[]
  titlePrefix: string
}) {
  const title = `${titlePrefix}: ${organisms.map(o => o.commonName).join(', ')}`
  const body = `Organisms: ${organisms.map(o => `${o.commonName} (${o.scientificName})`).join(', ')}\n\nDescribe the issue:\n`
  return (
    <a
      className="report-issue-link"
      href={`https://github.com/cmdcolin/phyloguessr/issues/new?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      Report issue with this answer
    </a>
  )
}
