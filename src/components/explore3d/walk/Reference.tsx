import { useEffect, useRef, useState } from 'react'
import { Download, Film, Minus, Trash2, Undo2 } from 'lucide-react'
import type { Status } from './Walker'
import { keyOf } from './world'
import { GEO3D_METERS_PER_UNIT as UNIT, localToLatLng } from '@/lib/geo3d'

function match(time: number, pose: Status) {
  const { x, z, heading, pitch, street } = pose
  return {
    seconds: Number(time.toFixed(3)),
    street,
    cell: keyOf(x, z),
    virtualCamera: {
      ...localToLatLng(x / UNIT, z / UNIT),
      eastM: x,
      southM: z,
      bearingDeg: ((((heading * 180) / Math.PI) % 360) + 360) % 360,
      pitchDeg: (pitch * 180) / Math.PI,
    },
  }
}

export function Reference({ pose, ready, onOpen }: { pose: Status; ready: boolean; onOpen: () => void }) {
  const [open, setOpen] = useState(false)
  const [clip, setClip] = useState('')
  const [marks, setMarks] = useState<ReturnType<typeof match>[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip)
    },
    [clip]
  )
  function hide() {
    video.current?.pause()
    setOpen(false)
  }
  function remove() {
    if (marks.length && !window.confirm('Remove the video and discard all current marks?')) return
    setMarks([])
    setClip('')
    setLoaded(false)
    setError(false)
  }
  function save() {
    const body = JSON.stringify(
      { version: 1, kind: 'manual-virtual-camera-matches', units: 'metres and degrees', marks },
      null,
      2
    )
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'bahir-dar-reference.json'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  return (
    <>
      <button
        aria-label="Compare street video"
        title="Compare street video"
        aria-expanded={open}
        onClick={() => {
          if (open) hide()
          else {
            onOpen()
            setOpen(true)
          }
        }}
      >
        <Film />
      </button>
      <aside className="walk-reference" hidden={!open} aria-label="Video reference">
        <header>
          <strong>Local reference</strong>
          {clip && (
            <button title="Remove video" aria-label="Remove video" onClick={remove}>
              <Trash2 />
            </button>
          )}
          <button title="Minimize" aria-label="Minimize reference" onClick={hide}>
            <Minus />
          </button>
        </header>
        {!clip ? (
          <>
            <p>Use a street video you own or have permission to use. It stays on this device.</p>
            <input
              ref={file}
              type="file"
              hidden
              accept="video/*"
              onChange={(e) => {
                const selection = e.target.files?.[0]
                if (selection) setClip(URL.createObjectURL(selection))
                e.target.value = ''
              }}
            />
            <button onClick={() => file.current?.click()}>Choose video</button>
            <p>Pause at a landmark, match your view and mark the time. Export before leaving the walk.</p>
          </>
        ) : (
          <>
            <video
              ref={video}
              src={clip}
              muted
              playsInline
              controls
              preload="metadata"
              onLoadedMetadata={() => setLoaded(true)}
              onError={() => setError(true)}
            />
            {error ? (
              <p>Cannot play this clip. Remove it and try a supported local video.</p>
            ) : (
              <>
                <div className="walk-actions">
                  <button
                    disabled={!loaded || !ready}
                    onClick={() => {
                      if (!video.current) return
                      video.current.pause()
                      setMarks((items) => [...items, match(video.current!.currentTime, pose)])
                    }}
                  >
                    Mark · {marks.length}
                  </button>
                  <button
                    disabled={!marks.length}
                    title="Undo last mark"
                    aria-label="Undo last mark"
                    onClick={() => setMarks((items) => items.slice(0, -1))}
                  >
                    <Undo2 />
                  </button>
                  <button
                    disabled={!marks.length}
                    title="Export matches"
                    aria-label="Export matches"
                    onClick={save}
                  >
                    <Download /> JSON
                  </button>
                </div>
                <p>
                  {marks.length
                    ? 'Last mark at ' +
                      marks[marks.length - 1].seconds.toFixed(2) +
                      ' s · ' +
                      marks[marks.length - 1].cell
                    : 'Match the view and mark a frame.'}
                </p>
              </>
            )}
          </>
        )}
      </aside>
    </>
  )
}
