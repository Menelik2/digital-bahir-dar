import { lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Compass,
  Footprints,
  Landmark,
  Loader2,
  MapPin,
  Play,
  Square,
  ExternalLink,
  Moon,
  Sun,
  Waves,
} from 'lucide-react'
import { Explore3DScene } from '@/components/explore3d/Scene'
import { usePlaces } from '@/hooks/usePlaces'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { Place } from '@/types/place'
import { BLUE_NILE_FALLS, type FlyTarget } from '@/lib/geo3d'
import { BAHIR_DAR_CENTER } from '@/constants'
import { fetchSrtmHeightGrid, type HeightGrid } from '@/services/elevation3d'
import { fetchOsmBuildings, type OsmBuilding } from '@/services/osmBuildings'

const Walk = lazy(() => import('@/components/explore3d/walk/Walk'))

const TOUR_SLUGS_HINT = [
  'blue-nile-falls',
  'tis-isat',
  'tis abay',
  'lake-tana',
  'zege',
  'monastery',
  'palace',
  'market',
  'boardwalk',
]

export default function Explore3DPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const walking = searchParams.get('mode') === 'walk'
  const setWalking = (enabled: boolean) => {
    const next = new URLSearchParams(searchParams)
    if (enabled) next.set('mode', 'walk')
    else next.delete('mode')
    setSearchParams(next, { replace: true })
  }
  const { data: attractions = [], isLoading: loadingAttr } = usePlaces('attraction')
  const { data: hotels = [], isLoading: loadingHotels } = usePlaces('hotel')
  const loading = loadingAttr || loadingHotels

  const places = useMemo(() => {
    const merged = [...attractions, ...hotels.slice(0, 12)]
    return merged
      .filter((p) => Number.isFinite(p.latitude) && Number.isFinite(p.longitude))
      .sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || a.name.localeCompare(b.name))
  }, [attractions, hotels])

  const [selected, setSelected] = useState<Place | null>(null)
  const [flyTo, setFlyTo] = useState<FlyTarget | null>(null)
  const [tourIndex, setTourIndex] = useState<number | null>(null)
  const [panelOpen, setPanelOpen] = useState(true)
  const [night, setNight] = useState(false)
  const [fallsSelected, setFallsSelected] = useState(false)
  const [heightGrid, setHeightGrid] = useState<HeightGrid | null>(null)
  const [osmBuildings, setOsmBuildings] = useState<OsmBuilding[] | null>(null)
  const [terrainStatus, setTerrainStatus] = useState<'loading' | 'ready' | 'fallback'>('loading')
  const [buildingsStatus, setBuildingsStatus] = useState<'loading' | 'ready' | 'fallback'>('loading')

  useEffect(() => {
    if (walking || terrainStatus !== 'loading') return
    let cancelled = false
    ;(async () => {
      try {
        const grid = await fetchSrtmHeightGrid()
        if (!cancelled) {
          setHeightGrid(grid)
          setTerrainStatus('ready')
        }
      } catch {
        if (!cancelled) setTerrainStatus('fallback')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [walking, terrainStatus])

  useEffect(() => {
    if (walking || buildingsStatus !== 'loading') return
    let cancelled = false
    ;(async () => {
      try {
        const b = await fetchOsmBuildings()
        if (!cancelled) {
          setOsmBuildings(b.length ? b : null)
          setBuildingsStatus(b.length ? 'ready' : 'fallback')
        }
      } catch {
        if (!cancelled) setBuildingsStatus('fallback')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [walking, buildingsStatus])

  const tourStops = useMemo(() => {
    const scored = places.map((p) => {
      const name = p.name.toLowerCase()
      const hit = TOUR_SLUGS_HINT.some((h) => name.includes(h) || (p.slug || '').includes(h))
      return {
        p,
        score: (p.featured ? 2 : 0) + (hit ? 3 : 0) + (p.category?.slug === 'attraction' ? 1 : 0),
      }
    })
    return scored
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)
      .map((s) => s.p)
  }, [places])

  const onSelect = useCallback((place: Place) => {
    setSelected(place)
    setFallsSelected(false)
    setFlyTo({
      latitude: place.latitude,
      longitude: place.longitude,
      label: place.name,
    })
    setPanelOpen(true)
    setTourIndex(null)
  }, [])

  const flyToFalls = useCallback(() => {
    setSelected(null)
    setFallsSelected(true)
    setFlyTo({
      latitude: BLUE_NILE_FALLS.lat,
      longitude: BLUE_NILE_FALLS.lng,
      label: BLUE_NILE_FALLS.name,
      lookAtY: 2,
      cameraOffset: [14, 16, 18],
    })
    setPanelOpen(true)
    setTourIndex(null)
  }, [])

  const startTour = () => {
    if (tourStops.length === 0) {
      flyToFalls()
      return
    }
    setTourIndex(0)
    setFallsSelected(false)
    setSelected(tourStops[0])
    setFlyTo({
      latitude: tourStops[0].latitude,
      longitude: tourStops[0].longitude,
      label: tourStops[0].name,
    })
    setPanelOpen(true)
  }

  const nextTourStop = () => {
    if (tourIndex === null) return
    if (tourIndex >= tourStops.length - 1) {
      flyToFalls()
      setTourIndex(tourStops.length)
      return
    }
    if (tourIndex >= tourStops.length) {
      setTourIndex(0)
      setFallsSelected(false)
      setSelected(tourStops[0])
      setFlyTo({
        latitude: tourStops[0].latitude,
        longitude: tourStops[0].longitude,
        label: tourStops[0].name,
      })
      return
    }
    const next = tourIndex + 1
    setTourIndex(next)
    setFallsSelected(false)
    setSelected(tourStops[next])
    setFlyTo({
      latitude: tourStops[next].latitude,
      longitude: tourStops[next].longitude,
      label: tourStops[next].name,
    })
  }

  const stopTour = () => setTourIndex(null)

  const deepLinkDone = useRef(false)

  // Deep links from Home: ?fly=falls|city|tour  or  ?place=slug
  useEffect(() => {
    if (deepLinkDone.current) return
    const fly = (searchParams.get('fly') || '').toLowerCase()
    const placeSlug = (searchParams.get('place') || '').toLowerCase()
    if (!fly && !placeSlug) return

    if (fly === 'falls' || fly === 'waterfall' || fly === 'tis-abay') {
      deepLinkDone.current = true
      flyToFalls()
      return
    }
    if (fly === 'city' || fly === 'center') {
      deepLinkDone.current = true
      setSelected(null)
      setFallsSelected(false)
      setFlyTo({
        latitude: BAHIR_DAR_CENTER.lat,
        longitude: BAHIR_DAR_CENTER.lng,
        label: 'Bahir Dar city',
        lookAtY: 0,
        cameraOffset: [22, 28, 26],
      })
      setPanelOpen(true)
      setTourIndex(null)
      return
    }
    if (fly === 'tour' || fly === 'auto') {
      if (loading) return
      deepLinkDone.current = true
      startTour()
      return
    }
    if (placeSlug) {
      if (loading) return
      const match = places.find(
        (p) =>
          (p.slug || '').toLowerCase() === placeSlug ||
          p.name.toLowerCase().includes(placeSlug.replace(/-/g, ' '))
      )
      if (match) {
        deepLinkDone.current = true
        onSelect(match)
      }
    }
  }, [searchParams, loading, places, flyToFalls, onSelect])

  if (walking) {
    return <Walk night={night} onNight={() => setNight(v => !v)} onExit={() => setWalking(false)} />
  }

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-slate-900">
      <div className="absolute inset-0">
        {loading ? (
          <div className="flex h-full items-center justify-center bg-gradient-to-b from-sky-300 to-emerald-700">
            <Loader2 className="h-10 w-10 animate-spin text-white" />
          </div>
        ) : (
          <Explore3DScene
            places={places}
            selectedId={selected?.id ?? null}
            onSelect={onSelect}
            flyTo={flyTo}
            night={night}
            heightGrid={heightGrid}
            osmBuildings={osmBuildings}
            fallsSelected={fallsSelected}
            onSelectFalls={flyToFalls}
          />
        )}
      </div>

      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3 sm:p-4">
        <div className="pointer-events-auto flex items-center gap-2">
          <Link
            to="/map"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/90 px-3.5 text-xs font-semibold text-[#056b24] shadow-md backdrop-blur dark:bg-slate-900/90 dark:text-[#7dcea0]"
          >
            <ArrowLeft className="h-4 w-4" />
            Map
          </Link>
          <div className="hidden rounded-lg bg-white/90 px-3 py-1.5 text-sm font-semibold text-slate-800 shadow-md backdrop-blur sm:block dark:bg-slate-900/90 dark:text-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <Compass className="h-4 w-4 text-sky-600" />
              3D Bahir Dar · Virtual Tour
            </span>
          </div>
        </div>
        <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-2">
          <Button
            size="sm"
            variant="secondary"
            className="bg-white/90 shadow-md"
            onClick={() => setNight((v) => !v)}
            title={night ? 'Switch to day' : 'Switch to night'}
          >
            {night ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{night ? 'Day' : 'Night'}</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="bg-cyan-700 text-white shadow-md hover:bg-cyan-800"
            onClick={flyToFalls}
          >
            <Waves className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Blue Nile Falls</span>
          </Button>
          {tourIndex === null ? (
            <Button
              size="sm"
              onClick={startTour}
              className="bg-emerald-600 text-white shadow-md hover:bg-emerald-700"
            >
              <Play className="h-3.5 w-3.5" />
              Guided tour
            </Button>
          ) : (
            <>
              <Button size="sm" variant="secondary" onClick={nextTourStop} className="shadow-md">
                Next stop
              </Button>
              <Button size="sm" variant="outline" onClick={stopTour} className="bg-white/90 shadow-md">
                <Square className="h-3.5 w-3.5" />
                Stop
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant="secondary"
            className="bg-white/90 shadow-md sm:hidden"
            onClick={() => setPanelOpen((v) => !v)}
          >
            {panelOpen ? 'Hide' : 'List'}
          </Button>
        </div>
      </header>

      <div className="pointer-events-none absolute left-3 top-28 min-[420px]:top-16 z-20 flex flex-col gap-1 sm:top-[4.5rem]">
        <Button size="sm" className="pointer-events-auto mb-1 self-start bg-emerald-700 text-white shadow-md"
          onClick={() => setWalking(true)}>
          <Footprints className="h-4 w-4" /> Street walk
        </Button>
        <span className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] text-white/90 backdrop-blur">
          Terrain:{' '}
          {terrainStatus === 'loading'
            ? 'loading SRTM…'
            : terrainStatus === 'ready'
              ? 'SRTM90m'
              : 'synthetic'}
        </span>
        <span className="rounded-full bg-black/45 px-2 py-0.5 text-[10px] text-white/90 backdrop-blur">
          Buildings:{' '}
          {buildingsStatus === 'loading'
            ? 'loading OSM…'
            : buildingsStatus === 'ready'
              ? `${osmBuildings?.length ?? 0} OSM`
              : 'procedural'}
        </span>
      </div>

      <aside
        className={cn(
          'absolute z-20 flex max-h-[46vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white/95 shadow-2xl backdrop-blur transition-transform dark:bg-slate-900/95 sm:bottom-4 sm:right-4 sm:max-h-[70vh] sm:w-80 sm:rounded-2xl',
          'bottom-0 left-0 sm:left-auto',
          panelOpen ? 'translate-y-0' : 'translate-y-[110%] sm:translate-y-0 sm:translate-x-[110%]'
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-3 py-2 dark:border-slate-700">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Landmark className="h-4 w-4 text-emerald-600" />
            Attractions & stays
          </h2>
          <span className="text-xs text-slate-500">{places.length}</span>
        </div>

        {fallsSelected && (
          <div className="border-b border-cyan-100 bg-cyan-50/90 px-3 py-3 dark:border-cyan-900 dark:bg-cyan-950/50">
            <p className="font-medium text-slate-900 dark:text-white">{BLUE_NILE_FALLS.name}</p>
            <p className="text-sm text-slate-600 dark:text-slate-300">{BLUE_NILE_FALLS.nameAm} · Tis Abay</p>
            <p className="mt-1 text-xs text-slate-500">
              ~30 km southeast of Bahir Dar. 42 m falls on the Blue Nile — one of Ethiopia's iconic sights.
            </p>
            <Button size="sm" className="mt-2" variant="outline" onClick={flyToFalls}>
              <MapPin className="h-3.5 w-3.5" /> Refocus camera
            </Button>
          </div>
        )}

        {selected && !fallsSelected && (
          <div className="border-b border-slate-100 bg-sky-50/80 px-3 py-3 dark:border-slate-800 dark:bg-sky-950/40">
            <p className="font-medium text-slate-900 dark:text-white">{selected.name}</p>
            {selected.name_am && (
              <p className="text-sm text-slate-600 dark:text-slate-300">{selected.name_am}</p>
            )}
            <p className="mt-1 line-clamp-2 text-xs text-slate-500">
              {selected.short_description || selected.description || selected.address || '—'}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link
                to={`/places/${selected.slug}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#078930] px-3.5 text-xs font-semibold text-white shadow-sm"
              >
                Details <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  setFlyTo({
                    latitude: selected.latitude,
                    longitude: selected.longitude,
                    label: selected.name,
                  })
                }
              >
                <MapPin className="h-3.5 w-3.5" /> Fly to
              </Button>
            </div>
            {tourIndex !== null && tourIndex < tourStops.length && (
              <p className="mt-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                Tour stop {tourIndex + 1} of {tourStops.length}
              </p>
            )}
          </div>
        )}

        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <li>
            <button
              type="button"
              onClick={flyToFalls}
              className={cn(
                'flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm transition hover:bg-cyan-50 dark:hover:bg-cyan-950/40',
                fallsSelected && 'bg-cyan-50 dark:bg-cyan-950/50'
              )}
            >
              <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-500" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{BLUE_NILE_FALLS.name}</span>
                <span className="block truncate text-xs text-slate-500">Tis Abay · waterfall</span>
              </span>
            </button>
          </li>
          {places.slice(0, 40).map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelect(p)}
                className={cn(
                  'flex w-full items-start gap-2 px-3 py-2.5 text-left text-sm transition hover:bg-slate-50 dark:hover:bg-slate-800/80',
                  selected?.id === p.id && !fallsSelected && 'bg-sky-50 dark:bg-sky-950/50'
                )}
              >
                <span
                  className={cn(
                    'mt-1 h-2 w-2 shrink-0 rounded-full',
                    p.category?.slug === 'hotel' ? 'bg-sky-500' : 'bg-emerald-500'
                  )}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {p.category?.name || p.address || 'Place'}
                  </span>
                </span>
              </button>
            </li>
          ))}
          {places.length === 0 && !loading && (
            <li className="px-3 py-6 text-center text-sm text-slate-500">
              No places with coordinates yet.
            </li>
          )}
        </ul>
      </aside>

      <p className="pointer-events-none absolute bottom-2 left-1/2 z-10 hidden -translate-x-1/2 rounded-full bg-black/40 px-3 py-1 text-[11px] text-white/90 sm:block">
        Drag to orbit · Scroll to zoom · Tap markers · Day/Night
      </p>
    </div>
  )
}
