import { useMemo, useState } from 'react'

import { DISPLAY_TREE } from '../utils/cladePresets.ts'
import { findTaxId, searchTaxonNames } from '../utils/taxonomy.ts'
import Button from './Button.tsx'

import type { TaxonomyData } from '../utils/taxonomy.ts'

function ResolvedStatus({
  trimmed,
  taxonomyData,
  resolvedTaxId,
}: {
  trimmed: string
  taxonomyData: TaxonomyData
  resolvedTaxId: number | undefined
}) {
  const rank =
    resolvedTaxId === undefined
      ? undefined
      : taxonomyData.ranks[String(resolvedTaxId)]
  return trimmed === 'micro' ? (
    <p className="clade-resolved">
      <span className="clade-check">✓</span> Microorganisms (cross-kingdom)
    </p>
  ) : resolvedTaxId !== undefined ? (
    <p className="clade-resolved">
      <span className="clade-check">✓</span>{' '}
      {taxonomyData.names[String(resolvedTaxId)] ?? `Taxon ${resolvedTaxId}`}
      {rank !== undefined ? ` (${rank})` : ''}
    </p>
  ) : (
    <p className="clade-error">
      <span className="clade-x">✕</span>{' '}
      {isNumericId(trimmed)
        ? `No taxon found for ID ${trimmed}`
        : `No taxon found for "${trimmed}"`}
    </p>
  )
}

function isNumericId(s: string) {
  return /^\d+$/.test(s)
}

function buildPlayUrl(trimmed: string, resolvedTaxId: number | undefined) {
  const id =
    trimmed === 'micro'
      ? 'micro'
      : resolvedTaxId !== undefined
        ? String(resolvedTaxId)
        : isNumericId(trimmed)
          ? trimmed
          : undefined
  return id === undefined
    ? '/random'
    : `/random?${new URLSearchParams({ id }).toString()}`
}

export default function AdvancedTaxonSearch({
  taxonomyData,
}: {
  taxonomyData: TaxonomyData | null
}) {
  const [cladeFilter, setCladeFilter] = useState('')
  const [showSuggestions, setShowSuggestions] = useState(false)

  const trimmed = cladeFilter.trim()

  const resolvedTaxId =
    taxonomyData &&
    trimmed !== 'micro' &&
    (trimmed.length >= 2 || isNumericId(trimmed))
      ? findTaxId(trimmed, taxonomyData)
      : undefined

  const isValid =
    !taxonomyData || trimmed === 'micro' || resolvedTaxId !== undefined

  const suggestions = useMemo(
    () =>
      showSuggestions && taxonomyData
        ? searchTaxonNames(cladeFilter, taxonomyData)
        : [],
    [showSuggestions, cladeFilter, taxonomyData],
  )

  return (
    <details className="advanced-tree-details">
      <summary className="advanced-tree-summary">
        Browse full taxonomy tree or search
      </summary>
      <div className="advanced-tree-content">
        <ul className="clade-presets-list">
          {DISPLAY_TREE.map(entry =>
            entry.type === 'header' ? (
              <li key={entry.label} className="clade-tree-header">
                {entry.label}
              </li>
            ) : (
              <li
                key={entry.id}
                className={`clade-preset-item ${cladeFilter === entry.id ? 'active' : ''}`}
                onClick={() => {
                  setCladeFilter(prev => (prev === entry.id ? '' : entry.id))
                  setShowSuggestions(false)
                }}
              >
                <span className="clade-tree-prefix">{entry.prefix}</span>
                {entry.label}{' '}
                <span className="clade-preset-scientific">({entry.name})</span>
              </li>
            ),
          )}
        </ul>

        <div className="clade-search-row">
          <span className="clade-search-label">Search:</span>
          <div className="clade-autocomplete-inline">
            <input
              type="text"
              className="clade-input-inline"
              placeholder="taxon name or ID..."
              value={cladeFilter}
              onChange={e => {
                setCladeFilter(e.target.value)
              }}
              onBlur={() => setShowSuggestions(false)}
              onFocus={() => setShowSuggestions(true)}
            />
            {suggestions.length > 0 && (
              <ul className="clade-suggestions">
                {suggestions.map(s => (
                  <li key={s.id}>
                    <button
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => {
                        setCladeFilter(s.name)
                        setShowSuggestions(false)
                      }}
                    >
                      <span className="suggestion-name">{s.name}</span>
                      {s.rank && (
                        <span className="suggestion-rank">{s.rank}</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {taxonomyData && trimmed.length >= 2 && (
          <ResolvedStatus
            trimmed={trimmed}
            taxonomyData={taxonomyData}
            resolvedTaxId={resolvedTaxId}
          />
        )}

        <div className="custom-actions">
          <Button
            disabled={!trimmed || !isValid}
            href={buildPlayUrl(trimmed, resolvedTaxId)}
          >
            Play
          </Button>
        </div>
      </div>
    </details>
  )
}
