import { useState } from 'react'

import { capitalize, formatRank } from '../utils/format.ts'
import { expandDiagramUp } from '../utils/taxonomy.ts'
import { LineageBreadcrumbs } from './Breadcrumbs.tsx'
import Button from './Button.tsx'
import DiagramTree from './DiagramTree.tsx'
import { MapToggle } from './MapToggle.tsx'
import PhyloTree from './PhyloTree.tsx'
import { ReportIssueLink } from './ReportIssueLink.tsx'
import { ShareButton } from './ShareButton.tsx'
import { MAP_COLORS } from './SpeciesMap.tsx'
import { TaxLink } from './TaxLink.tsx'

import type { Organism } from '../data/organisms.ts'
import type { DiagramNode, LcaResult, TaxonomyData } from '../utils/taxonomy.ts'
import type { ResultData } from './roundResult.ts'

interface ResultScreenProps {
  result: ResultData
  round: Organism[]
  // Indices into round, empty when time ran out
  selected: number[]
  taxonomyData: TaxonomyData
  shareUrl: string
  onPlayAgain: () => void
  questionLabel?: string
}

function FunFactSources({
  funFact,
  sources,
}: {
  funFact?: string
  sources?: { url: string; label: string }[]
}) {
  return (
    <>
      {funFact !== undefined && (
        <p className="fun-fact-blurb">
          <span className="fun-fact-label">Fun fact:</span>
          {funFact}
        </p>
      )}
      {sources && sources.length > 0 && (
        <p className="fun-fact-source">
          {sources.length === 1 ? 'Source: ' : 'Sources: '}
          {sources.map((s, i) => (
            <span key={s.url}>
              {i > 0 && ' · '}
              <a href={s.url} target="_blank" rel="noopener noreferrer">
                {s.label}
              </a>
            </span>
          ))}
        </p>
      )}
    </>
  )
}

function OrganismLink({ organism }: { organism: Organism }) {
  return (
    <a
      className="breadcrumb-link"
      href={`https://en.wikipedia.org/wiki/${encodeURIComponent(organism.scientificName)}`}
      target="_blank"
      rel="noopener noreferrer"
    >
      {capitalize(organism.commonName)}
    </a>
  )
}

function Explanation({
  sister1,
  sister2,
  outgroup,
  sisterMrca,
  overallMrca,
  isPolytomy,
  funFact,
  sources,
}: {
  sister1: Organism
  sister2: Organism
  outgroup: Organism
  sisterMrca: LcaResult
  overallMrca: LcaResult
  isPolytomy: boolean
  funFact?: string
  sources?: { url: string; label: string }[]
}) {
  if (isPolytomy) {
    return (
      <div className="result-explanation">
        <p>
          All three share a most recent common ancestor in{' '}
          <TaxLink name={sisterMrca.name} taxId={sisterMrca.taxId} /> (
          {formatRank(sisterMrca.rank)}). None of the three is more closely
          related to another — any pair is equally correct!
        </p>
        <FunFactSources funFact={funFact} sources={sources} />
      </div>
    )
  }
  return (
    <div className="result-explanation">
      <p>
        <OrganismLink organism={sister1} /> and{' '}
        <OrganismLink organism={sister2} /> share a most recent common ancestor
        in <TaxLink name={sisterMrca.name} taxId={sisterMrca.taxId} /> (
        {formatRank(sisterMrca.rank)}).
        {overallMrca.name !== sisterMrca.name && (
          <>
            {' '}
            To include <OrganismLink organism={outgroup} />, you have to go back
            further to{' '}
            <TaxLink name={overallMrca.name} taxId={overallMrca.taxId} /> (
            {formatRank(overallMrca.rank)}).
          </>
        )}
      </p>
      <FunFactSources funFact={funFact} sources={sources} />
    </div>
  )
}

function ZoomableDiagram({
  diagram,
  rootTaxId,
  taxonomyData,
  correct,
  userSelectedTaxIds,
  organismColors,
}: {
  diagram: DiagramNode
  rootTaxId: number
  taxonomyData: TaxonomyData
  correct?: boolean
  userSelectedTaxIds?: Set<number>
  organismColors?: Record<number, string>
}) {
  const [zoom, setZoom] = useState({ diagram, rootTaxId, canZoom: true })

  const handleZoomOut = () => {
    const expanded = expandDiagramUp(zoom.diagram, zoom.rootTaxId, taxonomyData)
    if (expanded) {
      setZoom({
        diagram: expanded.diagram,
        rootTaxId: expanded.rootTaxId,
        canZoom: true,
      })
    } else {
      setZoom(prev => ({ ...prev, canZoom: false }))
    }
  }

  return (
    <DiagramTree
      root={zoom.diagram}
      onZoomOut={zoom.canZoom ? handleZoomOut : undefined}
      correct={correct}
      userSelectedTaxIds={userSelectedTaxIds}
      organismColors={organismColors}
    />
  )
}

export default function ResultScreen({
  result,
  round,
  selected,
  taxonomyData,
  shareUrl,
  onPlayAgain,
  questionLabel,
}: ResultScreenProps) {
  const {
    correct,
    sister1,
    sister2,
    outgroup,
    cladeLabel,
    sisterMrca,
    overallMrca,
    isPolytomy,
    score,
    funFact,
    diagram,
    sources,
    activelyDebated = false,
  } = result
  const images = Object.fromEntries(
    round.map(o => [o.ncbiTaxId, o.imageUrl ?? null]),
  )
  const userSelectedTaxIds = new Set(selected.map(i => round[i].ncbiTaxId))
  const organismColors = Object.fromEntries(
    round.map((o, i) => [o.ncbiTaxId, MAP_COLORS[i % MAP_COLORS.length]]),
  )
  return (
    <div className="result-screen">
      {questionLabel !== undefined && (
        <div className="result-question-label">{questionLabel}</div>
      )}
      <div
        className={`result-banner ${activelyDebated ? 'debated' : correct ? 'correct' : 'wrong'}`}
      >
        {activelyDebated
          ? 'Actively Debated!'
          : correct
            ? 'Correct!'
            : selected.length === 0
              ? "Time's up!"
              : 'Not quite!'}
        <span className="result-score">+{score} pts</span>
        <ShareButton url={shareUrl} />
      </div>

      <Explanation
        sister1={sister1}
        sister2={sister2}
        outgroup={outgroup}
        sisterMrca={sisterMrca}
        overallMrca={overallMrca}
        isPolytomy={isPolytomy}
        funFact={funFact}
        sources={sources}
      />
      <div className="result-actions">
        <Button onClick={onPlayAgain}>Next</Button>
      </div>

      {activelyDebated ? (
        <div className="debated-placeholder">
          <span className="debated-question-mark">?</span>
          <p>The true branching order is still being debated by scientists.</p>
        </div>
      ) : (
        <PhyloTree
          sister1={sister1}
          sister2={sister2}
          outgroup={outgroup}
          cladeLabel={cladeLabel}
          rootLabel={
            overallMrca.name !== sisterMrca.name ? overallMrca.name : undefined
          }
          images={images}
          userSelectedTaxIds={userSelectedTaxIds}
          organismColors={organismColors}
          correct={correct}
        />
      )}
      {diagram && (
        <ZoomableDiagram
          diagram={diagram}
          rootTaxId={overallMrca.taxId}
          taxonomyData={taxonomyData}
          correct={correct}
          userSelectedTaxIds={userSelectedTaxIds}
          organismColors={organismColors}
        />
      )}
      <MapToggle
        organisms={[sister1, sister2, outgroup]}
        organismColors={organismColors}
      />
      <LineageBreadcrumbs
        organisms={[sister1, sister2, outgroup]}
        taxonomyData={taxonomyData}
        organismColors={organismColors}
        userSelectedTaxIds={userSelectedTaxIds}
        correct={correct}
      />
      <div className="result-actions">
        <Button onClick={onPlayAgain}>Next</Button>
      </div>
      <ReportIssueLink
        organisms={[sister1, sister2, outgroup]}
        titlePrefix="Issue with"
      />
    </div>
  )
}
