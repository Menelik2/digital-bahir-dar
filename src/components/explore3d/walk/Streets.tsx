import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { Taxis } from './Bajaj'
import { distanceSq, type Point, type World } from './world'

// Seamless procedural material patterns. One shared atlas per surface type.
function pattern(kind: 'windows' | 'road' | 'ground' | 'pavers', night: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  function rect(color: string, x: number, y: number, width: number, height: number) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, width, height)
  }
  const colors = { windows: '#fffcf5', road: '#53565a', ground: '#9d9c66', pavers: '#cabaa3' }
  rect(colors[kind], 0, 0, 256, 256)
  if (kind === 'windows') {
    rect('#c4b9a6', 0, 0, 256, 12)
    rect('#e5dcca', 0, 12, 256, 5)
    rect('#8a8179', 42, 43, 172, 148)
    rect('#343e42', 47, 47, 162, 140)
    const glass = ctx.createLinearGradient(0, 52, 0, 181)
    glass.addColorStop(0, night ? '#ffbf64' : '#496574')
    glass.addColorStop(1, night ? '#ffe5aa' : '#182e32')
    ctx.fillStyle = glass
    ctx.fillRect(53, 53, 150, 128)
    rect('#ffffff30', 58, 55, 22, 124)
    rect('#242c2b', 125, 48, 6, 137)
    rect('#343e42', 48, 87, 159, 5)
    rect('#827363', 34, 192, 188, 10)
    rect('#f0e8dc', 34, 189, 188, 6)
  } else if (kind === 'pavers') {
    for (let i = 0; i < 8; i++) {
      rect('#928976', 0, i * 32, 256, 1.5)
      for (let j = 0; j < 4; j++) rect('#928976', j * 64 + (i % 2) * 32, i * 32, 1.5, 32)
    }
  }
  let seed = 39
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 21000; i++) {
    const a = kind === 'windows' ? 0.03 : 0.14
    ctx.globalAlpha = rand() * a
    rect(rand() > 0.5 ? '#fff' : '#000', rand() * 256, rand() * 256, 1.7, 1.7)
  }
  const t = new T.CanvasTexture(canvas)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

// Accumulate triangles instead of allocating a mesh and material per feature.
class Batch {
  positions: number[] = []
  colors: number[] = []
  uv: number[] = []
  add(p: Point, y: number, color: T.Color, u: number, v: number) {
    this.positions.push(p[0], y, p[1])
    this.colors.push(color.r, color.g, color.b)
    this.uv.push(u, v)
  }
  strip(a: Point, b: Point, width: number, y: number, offset = 0, color = white, extend = 0) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (!len) return
    const dx = (b[0] - a[0]) / len,
      dz = (b[1] - a[1]) / len
    for (const i of [0, 1, 2, 2, 1, 3]) {
      const s = i & 1 ? len + extend : -extend
      const d = offset + ((i < 2 ? -1 : 1) * width) / 2
      const x = a[0] + s * dx - d * dz,
        z = a[1] + s * dz + d * dx
      this.add([x, z], y, color, x / 4, z / 4)
    }
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.computeVertexNormals()
    return g
  }
}
const white = new T.Color('white')
const paint = ['#efc795', '#ede8cf', '#fdeddb', '#c2d1c9', '#f7e3c1', '#d7aaaa'].map((c) => new T.Color(c))
const door = new T.Color('#23383a')
const awning = ['#24736b', '#b6472e', '#2f6587', '#e5a53d'].map((c) => new T.Color(c))

function build(w: World, x: number, z: number) {
  const walls = new Batch(),
    asphalt = new Batch(),
    walk = new Batch(),
    trim = new Batch()
  const yellow = new T.Color('#fed56b'),
    chalk = new T.Color('#ece5c8')
  for (const [, width, a, b] of w.roads) {
    if (distanceSq(x, z, a, b) > 235 ** 2) continue
    walk.strip(a, b, width + 6, 0, 0, white, 1.5)
    asphalt.strip(a, b, width, 0.025, 0, white, 0.6)
    if (width < 6) continue
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      length = Math.hypot(dx, dz)
    for (const side of [-1, 1]) trim.strip(a, b, 0.11, 0.04, side * (width / 2 - 0.23), chalk)
    for (let i = 1; i < length - 2; i += 6) {
      const at = (s: number): Point => [a[0] + (dx * s) / length, a[1] + (dz * s) / length]
      trim.strip(at(i), at(i + 2.5), 0.15, 0.044, 0, width === 7 ? chalk : yellow)
    }
  }
  for (const [id, height, ring] of w.blocks) {
    if (
      ring.every(([a]) => a < x - 235) ||
      ring.every(([a]) => a > x + 235) ||
      ring.every(([, b]) => b < z - 235) ||
      ring.every(([, b]) => b > z + 235)
    )
      continue
    const tone = paint[id % paint.length]
    const floors = Math.max(1, Math.round(height / 3.25))
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i],
        b = ring[(i + 1) % ring.length]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const n = Math.max(1, Math.round(length / 3.6))
      for (const j of [0, 1, 2, 2, 1, 3]) {
        walls.add(j & 1 ? b : a, j < 2 ? -0.1 : height, tone, j & 1 ? n : 0, j < 2 ? 0 : floors)
      }
      trim.strip(a, b, 0.45, height + 0.01, 0, chalk, 0.15)
      if (length > 6 && height > 3) {
        const dx = (b[0] - a[0]) / length,
          dz = (b[1] - a[1]) / length
        // A recessed-looking double door at the centre of a window bay.
        const c = (length * (Math.floor(n / 2) + 0.5)) / n
        for (const side of [-1, 1]) {
          for (const j of [0, 1, 2, 2, 1, 3]) {
            const u = c + (j & 1 ? 1.22 : -1.22)
            trim.add(
              [a[0] + u * dx + side * dz * 0.04, a[1] + u * dz - side * dx * 0.04],
              j < 2 ? 0 : 2.63,
              door,
              0,
              0
            )
          }
        }
      }
      if (length > 4 && height > 3 && id % 3 !== 0) {
        const color = awning[id % 4]
        trim.strip(a, b, 1.75, 2.84, 0, color)
        for (const side of [-1, 1]) {
          const dx = (b[0] - a[0]) / length,
            dz = (b[1] - a[1]) / length
          for (const j of [0, 1, 2, 2, 1, 3]) {
            const end = j & 1 ? b : a
            trim.add(
              [end[0] + side * dz * 0.875, end[1] - side * dx * 0.875],
              j < 2 ? 2.57 : 2.84,
              color,
              0,
              0
            )
          }
        }
      }
    }
    const faces = T.ShapeUtils.triangulateShape(
      ring.map(([x, z]) => new T.Vector2(x, z)),
      []
    )
    for (const face of faces) for (const i of face) trim.add(ring[i], height, tone, 0, 0)
  }
  return [walls.geometry(), asphalt.geometry(), walk.geometry(), trim.geometry()]
}

function Trees({ points }: { points: Point[] }) {
  const trunks = useRef<T.InstancedMesh>(null)
  const crowns = useRef<T.InstancedMesh>(null)
  useLayoutEffect(() => {
    const obj = new T.Object3D()
    points.forEach(([x, z], i) => {
      const h = 3.9 + Math.sin(x + z) * 0.85
      obj.position.set(x, h / 2 - 0.1, z)
      obj.scale.set(1, h, 1)
      obj.updateMatrix()
      trunks.current!.setMatrixAt(i, obj.matrix)
      for (let j = 0; j < 5; j++) {
        const angle = j * 1.57 + x
        obj.position.set(
          x + (j === 4 ? 0 : 1.1 * Math.sin(angle)),
          h + (j === 4 ? 1.1 : 0.22 * Math.sin(angle)),
          z + (j === 4 ? 0 : 1.1 * Math.cos(angle))
        )
        obj.rotation.y = angle
        obj.scale.set(1.6, 1.4, 1.55)
        obj.updateMatrix()
        crowns.current!.setMatrixAt(i * 5 + j, obj.matrix)
        crowns.current!.setColorAt(
          i * 5 + j,
          new T.Color().setHSL(0.22 + 0.045 * Math.sin(z), 0.43, 0.12 + 0.022 * j + 0.03 * Math.cos(x))
        )
      }
    })
    for (const mesh of [trunks.current!, crowns.current!]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      mesh.computeBoundingSphere()
    }
  }, [points])
  return (
    <>
      <instancedMesh ref={trunks} args={[undefined, undefined, points.length]} castShadow>
        <cylinderGeometry args={[0.11, 0.21, 1, 8]} />
        <meshLambertMaterial color="#75513a" />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, points.length * 5]} castShadow>
        <icosahedronGeometry args={[1, 1]} />
        <meshLambertMaterial flatShading />
      </instancedMesh>
    </>
  )
}

export function Streets({ world, night, center }: { world: World; night: boolean; center: Point }) {
  // Refresh the draw list every 48 m. Physics always retains the full loaded window.
  const [cx, cz] = center
  const shapes = useMemo(() => build(world, cx, cz), [world, cx, cz])
  const trees = useMemo(
    () => world.trees.filter(([x, z]) => (x - cx) ** 2 + (z - cz) ** 2 < 230 ** 2),
    [world, cx, cz]
  )
  const maps = useMemo(
    () => [
      pattern('windows', night),
      pattern('road', false),
      pattern('pavers', false),
      pattern('ground', false),
    ],
    [night]
  )
  useEffect(() => () => shapes.forEach((g) => g.dispose()), [shapes])
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps])
  const sun = useRef<T.DirectionalLight>(null)
  const target = useMemo(() => new T.Object3D(), [])
  const ground = useRef<T.Mesh>(null)
  useFrame(({ camera }) => {
    const x = Math.round(camera.position.x / 4) * 4,
      z = Math.round(camera.position.z / 4) * 4
    if (target.position.x !== x || target.position.z !== z) sun.current!.shadow.needsUpdate = true
    target.position.set(x, 0, z)
    sun.current!.position.set(x + 27, 38, z + 17)
    ground.current!.position.set(x, -0.055, z)
  })
  useLayoutEffect(() => {
    sun.current!.shadow.needsUpdate = true
  }, [shapes, night])
  maps[3].repeat.set(150, 150)
  return (
    <>
      <hemisphereLight args={night ? ['#94b9ff', '#9982ac', 0.58] : ['#f6fcff', '#e7d4b4', 1.6]} />
      <primitive object={target} />
      <directionalLight
        ref={sun}
        target={target}
        intensity={night ? 0.32 : 2.05}
        color={night ? '#b1ccff' : '#fff0da'}
        castShadow={!night}
        shadow-autoUpdate={false}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
        shadow-camera-far={110}
        shadow-normalBias={0.04}
      />
      <mesh ref={ground} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[600, 600]} />
        <meshLambertMaterial map={maps[3]} />
      </mesh>
      {shapes.map((geo, i) => (
        <mesh key={i} geometry={geo} castShadow={i === 0 || i === 3} receiveShadow>
          <meshLambertMaterial
            vertexColors
            side={T.DoubleSide}
            map={i === 3 ? null : maps[i]}
            emissive={i === 0 && night ? '#ffc472' : '#000'}
            emissiveMap={i === 0 && night ? maps[0] : null}
            emissiveIntensity={0.26}
          />
        </mesh>
      ))}
      <Trees points={trees} />
      <Taxis center={center} />
    </>
  )
}
