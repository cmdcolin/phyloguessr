import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'

import { getGbifTaxonKey } from '../api/gbif.ts'
import { MAP_LAYERS } from './SpeciesMap.tsx'

import type { Organism } from '../data/organisms.ts'
import type L from 'leaflet'

function createTileLayer(leaflet: typeof L, taxonKey: number, style: string) {
  const url = `https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}@1x.png?taxonKey=${taxonKey}&style=${style}&bin=square&squareSize=32`
  return leaflet.tileLayer(url, {
    opacity: 0.7,
    maxZoom: 10,
  })
}

export default function InteractiveMap({
  organisms,
  onMapReady,
}: {
  organisms: Organism[]
  onMapReady?: (controls: { resetView: () => void }) => void
}) {
  const mapRef = useRef<HTMLDivElement>(null)
  const leafletMapRef = useRef<L.Map | null>(null)
  const speciesLayersRef = useRef<L.GridLayer[]>([])
  const [resolvedKeys, setResolvedKeys] = useState<(number | null)[]>([])
  const onMapReadyRef = useRef(onMapReady)
  const organismsRef = useRef(organisms)
  useLayoutEffect(() => {
    onMapReadyRef.current = onMapReady
    organismsRef.current = organisms
  }, [onMapReady, organisms])

  const taxIdKey = organisms.map(o => o.ncbiTaxId).join(',')

  const leafletRef = useRef<typeof L | null>(null)

  useEffect(() => {
    if (!mapRef.current) {
      return undefined
    }

    let cancelled = false

    async function init() {
      const [leaflet] = await Promise.all([
        import('leaflet').then(m => m.default),
        import('leaflet/dist/leaflet.css'),
      ])
      if (cancelled || !mapRef.current) {
        return null
      }
      leafletRef.current = leaflet

      const map = leaflet.map(mapRef.current, {
        center: [0, 0],
        zoom: 1,
        minZoom: 1,
        maxZoom: 10,
        worldCopyJump: true,
      })
      leafletMapRef.current = map
      onMapReadyRef.current?.({ resetView: () => map.setView([0, 0], 1) })

      leaflet
        .tileLayer(
          'https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png',
          {
            attribution:
              '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a> | <a href="https://www.gbif.org/">GBIF</a>',
            subdomains: 'abcd',
            maxZoom: 20,
          },
        )
        .addTo(map)

      return Promise.all(
        organismsRef.current.map(o => getGbifTaxonKey(o.scientificName)),
      )
    }

    void init().then(keys => {
      if (keys && !cancelled) {
        setResolvedKeys(keys)
      }
    })

    return () => {
      cancelled = true
      if (leafletMapRef.current) {
        leafletMapRef.current.remove()
        leafletMapRef.current = null
      }
      speciesLayersRef.current = []
    }
  }, [taxIdKey])

  useEffect(() => {
    const map = leafletMapRef.current
    const leaflet = leafletRef.current
    if (!map || !leaflet || resolvedKeys.length === 0) {
      return
    }

    for (const layer of speciesLayersRef.current) {
      map.removeLayer(layer)
    }
    speciesLayersRef.current = resolvedKeys.flatMap((key, i) =>
      key === null
        ? []
        : [
            createTileLayer(
              leaflet,
              key,
              MAP_LAYERS[i % MAP_LAYERS.length].gbifStyle,
            ).addTo(map),
          ],
    )
  }, [resolvedKeys])

  return <div ref={mapRef} className="species-interactive-map" />
}
