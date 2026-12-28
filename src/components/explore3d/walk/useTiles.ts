import { useEffect, useMemo, useRef, useState } from 'react'
import { BAHIR_DAR_CENTER } from '@/constants'
import { combine, nearby, SIZE, validTile, type Index, type Tile } from './world'

export const BASE = '/walk/v1/'
// The standalone preview supplies local JSON strings. The website keeps streaming over HTTP.
let bundled: Record<string, string> | undefined
export function installPreviewData(data: Record<string, string>) {
  bundled = data
}
async function read(key: string, signal: AbortSignal) {
  if (bundled) return JSON.parse(bundled[key])
  const res = await fetch(BASE + key + '.json', { signal })
  if (!res.ok) throw Error('Missing tile')
  return res.json()
}

// At most three concurrent downloads. Retain a small LRU across adjacent moves.
// Abort the old window on teleports, retries, mode switches and unmount.
export function useTiles(key: string, retry: number) {
  const cache = useRef(new Map<string, Tile>())
  const [index, setIndex] = useState<Index>()
  const [cells, setCells] = useState(new Map<string, Tile>())
  const [errors, setErrors] = useState(0)
  const [pending, setPending] = useState(true)
  useEffect(() => {
    const ctl = new AbortController()
    const { signal } = ctl
    setErrors(0)
    setPending(true)
    async function load() {
      const data: Index = index ?? (await read('index', signal))
      if (signal.aborted) return
      if (
        data.version !== 1 ||
        data.size !== SIZE ||
        data.origin[0] !== BAHIR_DAR_CENTER.lat ||
        data.origin[1] !== BAHIR_DAR_CENTER.lng ||
        !Array.isArray(data.keys) ||
        !Array.isArray(data.models)
      )
        throw Error('Bad index')
      if (!index) {
        setIndex(data)
        return // next effect has the validated manifest
      }
      const keys = nearby(key, new Set(data.keys))
      const live = new Map<string, Tile>()
      const queue: string[] = []
      const lru = cache.current
      for (const k of keys) {
        const t = lru.get(k)
        if (!t) queue.push(k)
        else {
          live.set(k, t)
          lru.delete(k)
          lru.set(k, t)
        }
      }
      setCells(new Map(live))
      async function worker() {
        while (queue.length && !signal.aborted) {
          const k = queue.shift()!
          try {
            const tile = await read(k, signal)
            if (signal.aborted) return
            if (!validTile(tile)) throw Error('Bad tile')
            lru.set(k, tile)
            if (lru.size > 18) lru.delete(lru.keys().next().value!)
            live.set(k, tile)
            if (k === key) setCells(new Map(live))
          } catch {
            if (!signal.aborted) setErrors((n) => n + 1)
          }
        }
      }
      await Promise.all([worker(), worker(), worker()])
      if (!signal.aborted) {
        setCells(new Map(live))
        setPending(false)
      }
    }
    load()
      .catch(() => {
        if (!signal.aborted) {
          setErrors(1)
          setPending(false)
        }
      })
      .finally(() => clearTimeout(timer))
    const timer = window.setTimeout(() => {
      ctl.abort()
      setPending(false)
      setErrors((n) => n + 1)
    }, 15000)
    return () => {
      clearTimeout(timer)
      ctl.abort()
    }
  }, [key, retry, index])
  const world = useMemo(() => combine(cells), [cells])
  return { world, pending, errors, models: index?.models }
}
