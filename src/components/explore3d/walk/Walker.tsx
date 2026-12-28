import { useRef, type RefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import { allowed, distanceSq, EYE, keyOf, move, movement, type World } from './world'

export function controller() {
  return { keys: new Set<string>(), right: 0, forward: 0, turn: 0, tilt: 0, run: false }
}
export type Controller = ReturnType<typeof controller>
export type Pose = { x: number; z: number; heading: number }
export type Status = Pose & { pitch: number; street: string; blocked: boolean }

function radar(canvas: HTMLCanvasElement, world: World, p: Pose) {
  const g = canvas.getContext('2d')
  if (!g) return
  g.fillStyle = '#153533'
  g.fillRect(0, 0, 240, 240)
  g.save()
  g.translate(120, 120)
  g.scale(1.4, 1.4)
  g.translate(-p.x, -p.z)
  g.strokeStyle = '#91aba0'
  g.lineCap = 'round'
  for (const [, w, a, b] of world.roads) {
    g.beginPath()
    g.lineWidth = w
    g.moveTo(...a)
    g.lineTo(...b)
    g.stroke()
  }
  g.fillStyle = '#547670'
  for (const [, , ring] of world.blocks) {
    g.beginPath()
    for (const point of ring) g.lineTo(...point)
    g.fill()
  }
  g.restore()
  g.save()
  g.translate(120, 120)
  g.rotate(p.heading)
  g.fillStyle = '#67fdd3'
  g.strokeStyle = '#0f312b'
  g.lineWidth = 3
  g.beginPath()
  g.moveTo(0, -22)
  g.lineTo(14, 14)
  g.lineTo(0, 9)
  g.lineTo(-14, 14)
  g.closePath()
  g.stroke()
  g.fill()
  g.restore()
}

type Props = {
  start: Pose
  world: World
  input: Controller
  map: RefObject<HTMLCanvasElement | null>
  onCell: (k: string) => void
  onStatus: (s: Status) => void
}

export function Walker({ start, world, input, map, onCell, onStatus }: Props) {
  const pose = useRef({ ...start, pitch: 0, elapsed: 1, cell: keyOf(start.x, start.z) })
  useFrame(({ camera }, dt) => {
    const p = pose.current
    const key = (code: string) => Number(input.keys.has(code))
    const right = key('KeyD') - key('KeyA') + input.right
    const forward = key('KeyW') - key('KeyS') + key('ArrowUp') - key('ArrowDown') + input.forward
    p.heading += input.turn + (key('ArrowRight') - key('ArrowLeft')) * 1.8 * Math.min(0.08, dt)
    p.pitch = Math.min(1.23, Math.max(-1.23, p.pitch - input.tilt))
    input.turn = input.tilt = 0
    const [dx, dz] = movement(
      right,
      forward,
      p.heading,
      dt,
      input.run || !!key('ShiftLeft') || !!key('ShiftRight')
    )
    const [x, z] = (dx || dz) && allowed(world, p.x, p.z) ? move(world, p.x, p.z, dx, dz) : [p.x, p.z]
    const blocked = !!(dx || dz) && p.x === x && p.z === z
    p.x = x
    p.z = z
    camera.position.set(x, EYE, z)
    camera.rotation.set(p.pitch, -p.heading, 0, 'YXZ')
    const k = keyOf(x, z)
    if (k !== p.cell) {
      p.cell = k
      onCell(k)
    }
    p.elapsed += dt
    if (p.elapsed < 0.16) return
    p.elapsed = 0
    let street = '',
      best = Infinity
    for (const [, , a, b, name] of world.roads) {
      const d = distanceSq(x, z, a, b)
      if (d < best) {
        best = d
        street = name
      }
    }
    onStatus({ x, z, heading: p.heading, pitch: p.pitch, street: street || 'Bahir Dar', blocked })
    if (map.current) radar(map.current, world, p)
  })
  return null
}
