import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  getLineageFromParents,
  loadSpeciesPool,
  loadTaxonomyData,
} from '../utils/taxonomy.ts'

import type { SpeciesPoolEntry, TaxonomyData } from '../utils/taxonomy.ts'

const STORAGE_KEY = 'phylo-flagged-species'
const SORT_KEYS = ['name', 'kingdom', 'phylum'] as const
const FILTER_MODES = ['all', 'flagged', 'unflagged', 'broken-img'] as const
const PAGE_SIZE = 60

type FilterMode = (typeof FILTER_MODES)[number]
type WikipediaNames = Partial<
  Record<string, { wpTitle: string; wdLabel: string }>
>
type NameSource = 'wikipedia' | 'ncbi' | 'scientific-only'

function flaggedTaxId(entry: unknown) {
  return typeof entry === 'number'
    ? entry
    : typeof entry === 'object' &&
        entry !== null &&
        'taxId' in entry &&
        typeof entry.taxId === 'number'
      ? entry.taxId
      : undefined
}

function parseWikipediaNames(json: unknown) {
  const names: WikipediaNames = {}
  if (typeof json === 'object' && json !== null) {
    const entries: [string, unknown][] = Object.entries(json)
    for (const [taxId, value] of entries) {
      if (
        typeof value === 'object' &&
        value !== null &&
        'wpTitle' in value &&
        typeof value.wpTitle === 'string' &&
        'wdLabel' in value &&
        typeof value.wdLabel === 'string'
      ) {
        names[taxId] = { wpTitle: value.wpTitle, wdLabel: value.wdLabel }
      }
    }
  }
  return names
}

function loadFlagged() {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (Array.isArray(saved)) {
      return new Set(saved.filter((id): id is number => typeof id === 'number'))
    }
  } catch {
    // ignore
  }
  return new Set<number>()
}

function saveFlagged(flagged: Set<number>) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...flagged]))
}

function getRankFromLineage(
  taxId: number,
  targetRank: string,
  data: TaxonomyData,
) {
  const lineage = getLineageFromParents(taxId, data.parents)
  for (const id of lineage) {
    if (data.ranks[String(id)] === targetRank) {
      return { taxId: id, name: data.names[String(id)] ?? `${id}` }
    }
  }
  return undefined
}

const SOURCE_LABELS: Record<NameSource, string> = {
  wikipedia: 'WP',
  ncbi: 'NCBI',
  'scientific-only': 'sci',
}

const SOURCE_COLORS: Record<NameSource, string> = {
  wikipedia: '#1565c0',
  ncbi: '#2e7d32',
  'scientific-only': '#777',
}

function SpeciesCard({
  entry,
  isFlagged,
  onToggle,
  onBrokenImg,
  taxonomy,
  nameSource,
}: {
  entry: SpeciesPoolEntry
  isFlagged: boolean
  onToggle: () => void
  onBrokenImg?: (taxId: number) => void
  taxonomy: { kingdom: string; phylum: string; family: string }
  nameSource: NameSource
}) {
  const [taxId, commonName, scientificName, imageUrl] = entry
  const [imgError, setImgError] = useState(false)
  const onImgError = useCallback(() => {
    setImgError(true)
    onBrokenImg?.(taxId)
  }, [taxId, onBrokenImg])

  return (
    <div
      className={`qc-card ${isFlagged ? 'qc-card-flagged' : ''}`}
      onClick={onToggle}
    >
      <div className="qc-card-img">
        {imageUrl !== undefined && !imgError ? (
          <img
            src={imageUrl}
            alt={scientificName}
            loading="lazy"
            onError={onImgError}
          />
        ) : (
          <div className="qc-card-noimg">No image</div>
        )}
      </div>
      <div className="qc-card-info">
        <div className="qc-card-common">{commonName || scientificName}</div>
        <div className="qc-card-sci">
          <em>{scientificName}</em>
        </div>
        <div className="qc-card-tax">
          {taxonomy.kingdom} &gt; {taxonomy.phylum} &gt; {taxonomy.family}
        </div>
        <div className="qc-card-meta">
          <span className="qc-card-id">NCBI: {taxId}</span>
          <span
            className="qc-card-source"
            style={{ background: SOURCE_COLORS[nameSource] }}
          >
            {SOURCE_LABELS[nameSource]}
          </span>
        </div>
      </div>
      {isFlagged && <div className="qc-card-flag-badge">FLAGGED</div>}
    </div>
  )
}

export default function QualityControl() {
  const [pool, setPool] = useState<SpeciesPoolEntry[]>([])
  const [data, setData] = useState<TaxonomyData | null>(null)
  const [flagged, setFlagged] = useState<Set<number>>(loadFlagged)
  const [search, setSearch] = useState('')
  const [kingdomFilter, setKingdomFilter] = useState('all')
  const [phylumFilter, setPhylumFilter] = useState('all')
  const [filterMode, setFilterMode] = useState<FilterMode>('all')
  const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true)
  const [sortBy, setSortBy] = useState<(typeof SORT_KEYS)[number]>('name')
  const [brokenImgs, setBrokenImgs] = useState<Set<number>>(new Set())
  const [saveStatus, setSaveStatus] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  const [wpNames, setWpNames] = useState<WikipediaNames>({})

  useEffect(() => {
    void Promise.all([
      loadSpeciesPool(),
      loadTaxonomyData(),
      fetch('/taxonomy/wikipedia-names.json')
        .then(async r => (r.ok ? parseWikipediaNames(await r.json()) : {}))
        .catch(() => ({})),
    ]).then(([p, d, wp]) => {
      setPool(p)
      setData(d)
      setWpNames(wp)
      setLoading(false)
    })
  }, [])

  const taxonomyLookup = useMemo(() => {
    if (!data || pool.length === 0) {
      return new Map<
        number,
        { kingdom: string; phylum: string; family: string }
      >()
    }
    const lookup = new Map<
      number,
      { kingdom: string; phylum: string; family: string }
    >()
    for (const entry of pool) {
      const taxId = entry[0]
      const kingdom = getRankFromLineage(taxId, 'kingdom', data)
      const phylum = getRankFromLineage(taxId, 'phylum', data)
      const family = getRankFromLineage(taxId, 'family', data)
      lookup.set(taxId, {
        kingdom: kingdom?.name ?? 'Unknown',
        phylum: phylum?.name ?? 'Unknown',
        family: family?.name ?? 'Unknown',
      })
    }
    return lookup
  }, [data, pool])

  const nameSourceLookup = useMemo(() => {
    const lookup = new Map<number, NameSource>()
    for (const entry of pool) {
      const [taxId, commonName, scientificName] = entry
      if (
        commonName === scientificName ||
        commonName.toLowerCase() === scientificName.toLowerCase() ||
        !commonName
      ) {
        lookup.set(taxId, 'scientific-only')
      } else {
        const wp = wpNames[String(taxId)]
        if (wp) {
          const wpClean = wp.wpTitle.replace(/ \(.*\)$/, '').trim()
          if (commonName === wpClean || commonName === wp.wdLabel) {
            lookup.set(taxId, 'wikipedia')
          } else {
            lookup.set(taxId, 'ncbi')
          }
        } else {
          lookup.set(taxId, 'ncbi')
        }
      }
    }
    return lookup
  }, [pool, wpNames])

  const kingdoms = useMemo(() => {
    const s = new Set<string>()
    for (const v of taxonomyLookup.values()) {
      s.add(v.kingdom)
    }
    return [...s].toSorted()
  }, [taxonomyLookup])

  const phyla = useMemo(() => {
    const s = new Set<string>()
    for (const v of taxonomyLookup.values()) {
      if (kingdomFilter === 'all' || v.kingdom === kingdomFilter) {
        s.add(v.phylum)
      }
    }
    return [...s].toSorted()
  }, [taxonomyLookup, kingdomFilter])

  const filtered = useMemo(() => {
    const lowerSearch = search.toLowerCase()
    return pool.filter(entry => {
      const [taxId, commonName, scientificName] = entry
      const tax = taxonomyLookup.get(taxId)

      if (filterMode === 'flagged' && !flagged.has(taxId)) {
        return false
      }
      if (filterMode === 'unflagged' && flagged.has(taxId)) {
        return false
      }
      if (filterMode === 'broken-img' && !brokenImgs.has(taxId)) {
        return false
      }

      if (kingdomFilter !== 'all' && tax?.kingdom !== kingdomFilter) {
        return false
      }
      if (phylumFilter !== 'all' && tax?.phylum !== phylumFilter) {
        return false
      }

      if (lowerSearch) {
        const matchesSearch =
          commonName.toLowerCase().includes(lowerSearch) ||
          scientificName.toLowerCase().includes(lowerSearch) ||
          String(taxId).includes(lowerSearch)
        if (!matchesSearch) {
          return false
        }
      }

      return true
    })
  }, [
    pool,
    search,
    kingdomFilter,
    phylumFilter,
    filterMode,
    flagged,
    brokenImgs,
    taxonomyLookup,
  ])

  const sorted = useMemo(() => {
    return sortBy === 'name'
      ? filtered.toSorted((a, b) => (a[1] || a[2]).localeCompare(b[1] || b[2]))
      : filtered.toSorted((a, b) =>
          (taxonomyLookup.get(a[0])?.[sortBy] ?? '').localeCompare(
            taxonomyLookup.get(b[0])?.[sortBy] ?? '',
          ),
        )
  }, [filtered, sortBy, taxonomyLookup])

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE)
  const safePage = Math.min(page, Math.max(0, totalPages - 1))
  const paged = sorted.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE)

  const flaggedEntries = useMemo(
    () =>
      pool
        .filter(e => flagged.has(e[0]))
        .map(e => ({ taxId: e[0], commonName: e[1], scientificName: e[2] })),
    [pool, flagged],
  )

  const toggleFlag = useCallback((taxId: number) => {
    setFlagged(prev => {
      const next = new Set(prev)
      if (next.has(taxId)) {
        next.delete(taxId)
      } else {
        next.add(taxId)
      }
      saveFlagged(next)
      return next
    })
  }, [])

  const exportFlagged = useCallback(() => {
    const blob = new Blob([JSON.stringify(flaggedEntries, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'flagged-species.json'
    a.click()
    URL.revokeObjectURL(url)
  }, [flaggedEntries])

  const importFlagged = useCallback(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json'
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (file) {
        const reader = new FileReader()
        reader.addEventListener('load', () => {
          try {
            const parsed: unknown =
              typeof reader.result === 'string'
                ? JSON.parse(reader.result)
                : null
            const ids = Array.isArray(parsed)
              ? parsed
                  .map(flaggedTaxId)
                  .filter((id): id is number => id !== undefined)
              : []
            const next = new Set<number>([...flagged, ...ids])
            setFlagged(next)
            saveFlagged(next)
          } catch {
            alert('Invalid JSON file')
          }
        })
        reader.readAsText(file)
      }
    })
    input.click()
  }, [flagged])

  const onBrokenImg = useCallback((taxId: number) => {
    setBrokenImgs(prev => {
      const next = new Set(prev)
      next.add(taxId)
      return next
    })
  }, [])

  const clearFlagged = useCallback(() => {
    if (confirm(`Clear all ${flagged.size} flagged species?`)) {
      const next = new Set<number>()
      setFlagged(next)
      saveFlagged(next)
    }
  }, [flagged])

  const saveToProject = useCallback(() => {
    fetch('/api/qc-save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(flaggedEntries, null, 2),
    })
      .then(r => {
        if (r.ok) {
          setSaveStatus(`Saved ${flaggedEntries.length} flagged species`)
        } else {
          setSaveStatus('Save failed — only works in dev server')
        }
      })
      .catch(() => setSaveStatus('Save failed — only works in dev server'))
  }, [flaggedEntries])

  if (loading) {
    return (
      <div className="qc-container">
        <h2>Loading species data...</h2>
      </div>
    )
  }

  return (
    <div className="qc-container" ref={containerRef}>
      <div className="qc-header">
        <h2>Species Quality Control</h2>
        <div className="qc-stats">
          {pool.length} total | {flagged.size} flagged | {sorted.length} shown
        </div>
      </div>

      <div className="qc-toolbar">
        <input
          type="text"
          placeholder="Search by name or taxId..."
          value={search}
          onInput={e => {
            setSearch(e.currentTarget.value)
            setPage(0)
          }}
          className="qc-search"
        />

        <select
          value={kingdomFilter}
          onChange={e => {
            setKingdomFilter(e.target.value)
            setPhylumFilter('all')
            setPage(0)
          }}
          className="qc-select"
        >
          <option value="all">All kingdoms</option>
          {kingdoms.map(k => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>

        <select
          value={phylumFilter}
          onChange={e => {
            setPhylumFilter(e.target.value)
            setPage(0)
          }}
          className="qc-select"
        >
          <option value="all">All phyla</option>
          {phyla.map(p => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={e => {
            const key = SORT_KEYS.find(k => k === e.target.value)
            if (key !== undefined) {
              setSortBy(key)
            }
            setPage(0)
          }}
          className="qc-select"
        >
          <option value="name">Sort: Name</option>
          <option value="kingdom">Sort: Kingdom</option>
          <option value="phylum">Sort: Phylum</option>
        </select>

        <div className="qc-filter-btns">
          {FILTER_MODES.map(mode => {
            const labels: Record<FilterMode, string> = {
              all: 'All',
              flagged: 'Flagged',
              unflagged: 'Unflagged',
              'broken-img': `Broken img (${brokenImgs.size})`,
            }
            return (
              <button
                key={mode}
                className={`qc-filter-btn ${filterMode === mode ? 'active' : ''}`}
                onClick={() => {
                  setFilterMode(mode)
                  setPage(0)
                }}
              >
                {labels[mode]}
              </button>
            )
          })}
        </div>
      </div>

      <div className="qc-actions">
        <button onClick={saveToProject} className="qc-btn qc-btn-save">
          Save to project ({flagged.size})
        </button>
        <button onClick={exportFlagged} className="qc-btn">
          Export JSON
        </button>
        <button onClick={importFlagged} className="qc-btn">
          Import
        </button>
        <button onClick={clearFlagged} className="qc-btn qc-btn-danger">
          Clear all
        </button>
        {saveStatus && <span className="qc-save-status">{saveStatus}</span>}
      </div>

      <div className="qc-grid">
        {paged.map(entry => (
          <SpeciesCard
            key={entry[0]}
            entry={entry}
            isFlagged={flagged.has(entry[0])}
            onToggle={() => toggleFlag(entry[0])}
            onBrokenImg={onBrokenImg}
            taxonomy={
              taxonomyLookup.get(entry[0]) ?? {
                kingdom: 'Unknown',
                phylum: 'Unknown',
                family: 'Unknown',
              }
            }
            nameSource={nameSourceLookup.get(entry[0]) ?? 'scientific-only'}
          />
        ))}
      </div>

      {totalPages > 1 && (
        <div className="qc-pagination">
          <button
            disabled={safePage === 0}
            onClick={() => {
              setPage(safePage - 1)
              containerRef.current?.scrollTo(0, 0)
            }}
          >
            Prev
          </button>
          <span>
            Page {safePage + 1} of {totalPages}
          </span>
          <button
            disabled={safePage >= totalPages - 1}
            onClick={() => {
              setPage(safePage + 1)
              containerRef.current?.scrollTo(0, 0)
            }}
          >
            Next
          </button>
        </div>
      )}

      <style>{`
        .qc-container {
          max-width: 1400px;
          margin: 0 auto;
          padding: 16px;
          height: 100vh;
          overflow-y: auto;
        }
        .qc-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 12px;
        }
        .qc-header h2 { margin: 0; }
        .qc-stats {
          font-size: 0.9rem;
          color: #888;
        }
        .qc-toolbar {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          margin-bottom: 8px;
        }
        .qc-search {
          flex: 1;
          min-width: 200px;
          padding: 8px 12px;
          border-radius: 6px;
          border: 1px solid #555;
          background: #222;
          color: #eee;
          font-size: 0.95rem;
        }
        .qc-select {
          padding: 8px;
          border-radius: 6px;
          border: 1px solid #555;
          background: #222;
          color: #eee;
        }
        .qc-filter-btns {
          display: flex;
          gap: 4px;
        }
        .qc-filter-btn {
          padding: 6px 14px;
          border-radius: 16px;
          border: 1px solid #555;
          background: transparent;
          color: #ccc;
          cursor: pointer;
        }
        .qc-filter-btn.active {
          background: #2e7d32;
          color: white;
          border-color: #2e7d32;
        }
        .qc-actions {
          display: flex;
          gap: 8px;
          margin-bottom: 12px;
        }
        .qc-btn {
          padding: 6px 14px;
          border-radius: 6px;
          border: 1px solid #555;
          background: #333;
          color: #eee;
          cursor: pointer;
          font-size: 0.85rem;
        }
        .qc-btn:hover { background: #444; }
        .qc-btn-save { border-color: #1565c0; color: #42a5f5; }
        .qc-btn-save:hover { background: #1565c0; color: white; }
        .qc-btn-danger { border-color: #c62828; color: #ef5350; }
        .qc-btn-danger:hover { background: #c62828; color: white; }
        .qc-save-status {
          font-size: 0.85rem;
          color: #aaa;
          align-self: center;
        }
        .qc-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 10px;
        }
        .qc-card {
          border: 2px solid #444;
          border-radius: 8px;
          overflow: hidden;
          cursor: pointer;
          transition: border-color 0.15s, opacity 0.15s;
          position: relative;
          background: #1a1a1a;
        }
        .qc-card:hover { border-color: #888; }
        .qc-card-flagged {
          border-color: #c62828;
          opacity: 0.6;
        }
        .qc-card-flagged:hover { opacity: 0.8; }
        .qc-card-img {
          width: 100%;
          height: 180px;
          overflow: hidden;
          background: #111;
        }
        .qc-card-img img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .qc-card-noimg {
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #666;
        }
        .qc-card-info {
          padding: 8px 10px;
        }
        .qc-card-common {
          font-weight: 600;
          font-size: 0.95rem;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .qc-card-sci {
          font-size: 0.8rem;
          color: #aaa;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .qc-card-tax {
          font-size: 0.75rem;
          color: #777;
          margin-top: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .qc-card-meta {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-top: 2px;
        }
        .qc-card-id {
          font-size: 0.7rem;
          color: #555;
        }
        .qc-card-source {
          font-size: 0.65rem;
          font-weight: 700;
          color: white;
          padding: 1px 6px;
          border-radius: 3px;
        }
        .qc-card-flag-badge {
          position: absolute;
          top: 8px;
          right: 8px;
          background: #c62828;
          color: white;
          font-size: 0.7rem;
          font-weight: 700;
          padding: 2px 8px;
          border-radius: 4px;
        }
        .qc-pagination {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 16px;
          padding: 16px 0;
        }
        .qc-pagination button {
          padding: 6px 16px;
          border-radius: 6px;
          border: 1px solid #555;
          background: #333;
          color: #eee;
          cursor: pointer;
        }
        .qc-pagination button:disabled {
          opacity: 0.4;
          cursor: default;
        }
      `}</style>
    </div>
  )
}
