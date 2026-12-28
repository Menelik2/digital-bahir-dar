import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Stars } from '@react-three/drei'
import { BackSide, type Group } from 'three'
import { ArrowLeft, CircleHelp, ChevronsUp, Footprints, Moon, RotateCcw, Sun } from 'lucide-react'
import { GEO3D_METERS_PER_UNIT as UNIT, localToLatLng } from '@/lib/geo3d'
import { controller, Walker, type Status } from './Walker'
import { keyOf, STARTS } from './world'
import { useTiles } from './useTiles'
import { Streets } from './Streets'
import { Reference } from './Reference'
import { Detail } from './Detail'
import './walk.css'

function Horizon({ night }: { night: boolean }) {
  const group = useRef<Group>(null)
  useFrame(({ camera }) => group.current!.position.copy(camera.position))
  return (
    <group ref={group}>
      {night ? (
        <Stars radius={170} depth={60} count={1100} factor={3} />
      ) : (
        <mesh>
          <sphereGeometry args={[350, 32, 16]} />
          <shaderMaterial
            side={BackSide}
            depthWrite={false}
            vertexShader={`varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`}
            fragmentShader={`varying vec3 v; void main(){
            vec3 d=normalize(v);
            vec3 sky=mix(vec3(.79,.87,.92),vec3(.18,.5,.83),smoothstep(-.1,.85,d.y));
            float sun=max(0., dot(d,normalize(vec3(27.,38.,17.))));
            gl_FragColor=vec4(sky+vec3(1.,.87,.60)*(.24*pow(sun,32.)+pow(sun,1800.)),1.);
          }`}
          />
        </mesh>
      )}
    </group>
  )
}

type Props = { standalone?: boolean; night: boolean; onNight: () => void; onExit: () => void }

export default function Walk({ standalone, night, onNight, onExit }: Props) {
  const [start, setStart] = useState(STARTS[0])
  const [reset, setReset] = useState(0)
  const [cell, setCell] = useState(keyOf(start.x, start.z))
  const [retry, setRetry] = useState(0)
  const [input] = useState(controller)
  const [status, setStatus] = useState<Status>({ ...start, street: start.label, blocked: false, pitch: 0 })
  const { world, pending, errors, models } = useTiles(cell, retry)
  const look = useRef<{ id: number; x: number; y: number } | null>(null)
  const stick = useRef<number | null>(null)
  const knob = useRef<HTMLSpanElement>(null)
  const map = useRef<HTMLCanvasElement>(null)
  const { lat, lng } = localToLatLng(status.x / UNIT, status.z / UNIT)
  const heading = ((Math.round((status.heading * 180) / Math.PI) % 360) + 360) % 360
  const ready = world.loaded.has(cell)

  function releaseStick() {
    stick.current = null
    input.right = input.forward = 0
    if (knob.current) knob.current.style.transform = ''
  }
  function clear() {
    releaseStick()
    look.current = null
    input.keys.clear()
    input.run = false
    input.turn = input.tilt = 0
  }
  function restart(at: typeof start) {
    clear()
    setCell(keyOf(at.x, at.z))
    setStart(at)
    setReset((n) => n + 1)
    setStatus({ ...at, street: at.label, blocked: false, pitch: 0 })
  }
  const exit = useRef(onExit)
  useEffect(() => {
    exit.current = onExit
  }, [onExit])
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return
      if (e.code === 'Escape') {
        exit.current()
        return
      }
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLVideoElement
      )
        return
      if (/^(Key[WASD]|Arrow(Up|Down|Right|Left)|Shift(Left|Right))$/.test(e.code)) {
        e.preventDefault()
        input.keys.add(e.code)
      }
    }
    const up = (e: KeyboardEvent) => {
      input.keys.delete(e.code)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    document.addEventListener('visibilitychange', clear)
    return () => {
      clear()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', clear)
    }
  }, [input])

  function steer(e: PointerEvent<HTMLDivElement>) {
    if (stick.current !== e.pointerId) return
    const r = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2
    const limit = r.width * 0.32,
      norm = Math.max(limit, Math.hypot(dx, dy))
    input.right = dx / norm
    input.forward = -dy / norm
    if (knob.current)
      knob.current.style.transform =
        'translate(' + input.right * limit + 'px,' + -input.forward * limit + 'px)'
  }
  function stopStick(e: PointerEvent) {
    if (stick.current === e.pointerId) releaseStick()
  }
  function stopLook(e: PointerEvent) {
    if (look.current?.id === e.pointerId) look.current = null
  }

  return (
    <section className="walk" aria-label="Bahir Dar street walk">
      <Canvas
        dpr={[1, 1.35]}
        shadows="percentage"
        gl={{ antialias: true, alpha: false }}
        camera={{ fov: 72, near: 0.065, far: 420, position: [start.x, 1.68, start.z] }}
        fallback={<p>WebGL is unavailable. Try a browser with hardware acceleration.</p>}
      >
        <color attach="background" args={[night ? '#091427' : '#c3deed']} />
        <fog attach="fog" args={[night ? '#091427' : '#cadfea', night ? 24 : 65, night ? 135 : 190]} />
        <Horizon night={night} />
        <Streets
          world={world}
          night={night}
          center={[Math.round(status.x / 48) * 48, Math.round(status.z / 48) * 48]}
        />
        {models?.includes(cell) && ready && <Detail key={cell} cell={cell} />}
        <Walker
          key={reset}
          start={start}
          world={world}
          input={input}
          map={map}
          onCell={setCell}
          onStatus={setStatus}
        />
      </Canvas>
      <div
        className="walk-look"
        aria-label="Drag to look around"
        onPointerDown={(e) => {
          if (look.current || e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          look.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
        }}
        onPointerMove={(e) => {
          const prev = look.current
          if (prev?.id !== e.pointerId) return
          const speed = e.pointerType === 'mouse' ? 0.004 : 0.006
          input.turn += (e.clientX - prev.x) * speed
          input.tilt += (e.clientY - prev.y) * speed
          prev.x = e.clientX
          prev.y = e.clientY
        }}
        onPointerUp={stopLook}
        onPointerCancel={stopLook}
        onLostPointerCapture={stopLook}
      />
      <div className="walk-top">
        {standalone ? (
          <button
            aria-label="Walk guide"
            title="Walk guide"
            onClick={() => {
              clear()
              onExit()
            }}
          >
            <CircleHelp />
          </button>
        ) : (
          <button onClick={onExit} aria-label="Tour" title="Back to orbit (Esc)">
            <ArrowLeft /> <span>Tour</span>
          </button>
        )}
        <label>
          <Footprints />
          <select
            aria-label="Start a walk"
            value={start.label}
            onBlur={clear}
            onChange={(e) => {
              restart(STARTS[e.target.selectedIndex])
              e.target.blur()
            }}
          >
            {STARTS.map((s) => (
              <option key={s.label}>{s.label}</option>
            ))}
          </select>
        </label>
        <Reference pose={status} ready={ready} onOpen={clear} />
        <button aria-label="Reset walk" onClick={() => restart(start)}>
          <RotateCcw />
        </button>
        <button aria-label={night ? 'Switch to day' : 'Switch to night'} onClick={onNight}>
          {night ? <Sun /> : <Moon />}
        </button>
      </div>
      <div className="walk-info">
        <strong>{status.street}</strong>
        <div>
          {lat.toFixed(5)}° N · {lng.toFixed(5)}° E
        </div>
        <small>Map-based prototype · Estimated scenery</small>
      </div>
      <div className="walk-map">
        <canvas ref={map} width="240" height="240" aria-label="North-up street map" />
        <b>N</b>
        <span>{heading}°</span>
      </div>
      {(errors > 0 || !ready || status.blocked) && (
        <div className="walk-notice" role="status">
          {errors > 0 || (!pending && !ready) ? (
            <button onClick={() => setRetry((n) => n + 1)}>Missing street data · Retry</button>
          ) : !ready ? (
            'Loading streets…'
          ) : (
            'Blocked · Follow the street'
          )}
        </div>
      )}
      <div
        className="walk-stick"
        aria-label="Drag to move"
        onPointerDown={(e) => {
          if (stick.current !== null) return
          stick.current = e.pointerId
          e.currentTarget.setPointerCapture(e.pointerId)
          steer(e)
        }}
        onPointerMove={steer}
        onPointerUp={stopStick}
        onPointerCancel={stopStick}
        onLostPointerCapture={stopStick}
      >
        <span ref={knob} />
      </div>
      <button
        className="walk-run"
        aria-label="Hold to run"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          input.run = true
        }}
        onPointerUp={() => (input.run = false)}
        onPointerCancel={() => (input.run = false)}
        onLostPointerCapture={() => (input.run = false)}
      >
        <ChevronsUp /> Run
      </button>
      <div className="walk-help">
        <span>WASD to move · Drag to look · Shift to run</span>
        <span>Left stick to move · Swipe to look</span>
      </div>
      <a
        className="walk-credit"
        target="_blank"
        rel="noreferrer"
        href="https://www.openstreetmap.org/copyright"
      >
        © OpenStreetMap contributors · ODbL
      </a>
    </section>
  )
}
