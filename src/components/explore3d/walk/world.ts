// Metres, +X east, +Z south. Each file repeats features touching its edges.
export type Point = [number, number]
export type Block = [id: number, height: number, ring: Point[]]
export type Road = [id: string, width: number, a: Point, b: Point, name: string]
export type Tile = { roads: Road[]; blocks: Block[] }
export type Index = { keys: string[]; models: string[]; size: number; version: number; origin: Point }
export type World = Tile & { loaded: Set<string>; trees: Point[] }
export const SIZE = 256
export const RADIUS = 0.36
export const EYE = 1.68
// Decorative parking locations, unrelated to live availability or actual stops.
export const PARKED = [
  [-310.65, 43, 0],
  [-310.65, 37.8, 0],
  [-295.15, 8, Math.PI],
  [-310.4, -61, 0],
  [-191, -128, Math.PI / 2],
  [-166, -128, Math.PI / 2],
  [156.65, 20, 0],
  [160.1, 62, Math.PI],
] as const
const taxiHulls = PARKED.map(([x, z, a]) =>
  [
    [-0.73, -1.26],
    [0.73, -1.26],
    [0.73, 0.85],
    [0.21, 1.28],
    [-0.21, 1.28],
    [-0.73, 0.85],
  ].map(([u, v]): Point => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)])
)
export const STARTS = [
  { label: 'Giorgis Road', x: -312, z: 54, heading: -0.13 },
  { label: 'Old Route 3', x: -213, z: -130, heading: Math.PI / 2 },
  { label: 'Beg Tera', x: 158, z: 38, heading: 0 },
  { label: 'West district', x: -4514, z: -1256, heading: -2.98 },
]
export const keyOf = (x: number, z: number) => Math.floor(x / SIZE) + '_' + Math.floor(z / SIZE)
export function nearby(key: string, available: Set<string>) {
  const [x, z] = key.split('_').map(Number)
  const keys: string[] = []
  for (const [i, j] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const k = x + i + '_' + (z + j)
    if (available.has(k)) keys.push(k)
  }
  return keys
}

function point(p: Point) {
  return Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v) && Math.abs(v) < 100000)
}
export function validTile(t: Tile) {
  return (
    !!t &&
    Array.isArray(t.roads) &&
    Array.isArray(t.blocks) &&
    t.roads.every(
      (r) =>
        Array.isArray(r) &&
        typeof r[0] === 'string' &&
        Number.isFinite(r[1]) &&
        r[1] > 0 &&
        r[1] <= 26 &&
        point(r[2]) &&
        point(r[3]) &&
        typeof r[4] === 'string'
    ) &&
    t.blocks.every(
      (b) =>
        Array.isArray(b) &&
        Number.isSafeInteger(b[0]) &&
        Number.isFinite(b[1]) &&
        b[1] > 0 &&
        b[1] <= 160 &&
        Array.isArray(b[2]) &&
        b[2].length >= 3 &&
        b[2].every(point)
    )
  )
}

// Signed-independent segment distance, including the ends of walls.
export function distanceSq(x: number, z: number, [ax, az]: Point, [bx, bz]: Point) {
  const dx = bx - ax,
    dz = bz - az
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
  return (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2
}
export function overlaps(x: number, z: number, ring: Point[], radius = RADIUS) {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i],
      b = ring[j]
    if (distanceSq(x, z, a, b) <= radius * radius) return true
    if (a[1] > z !== b[1] > z && x < a[0] + ((z - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside
  }
  return inside
}

export function combine(cells: Map<string, Tile>): World {
  const blocks = new Map<number, Block>(),
    roads = new Map<string, Road>()
  for (const t of cells.values()) {
    for (const b of t.blocks) blocks.set(b[0], b)
    for (const r of t.roads) roads.set(r[0], r)
  }
  const world = {
    blocks: [...blocks.values()],
    roads: [...roads.values()],
    loaded: new Set(cells.keys()),
    trees: [] as Point[],
  }
  // Deterministic decorative trees. Use the feature's own cell for clearance checks,
  // so a late neighbour cannot introduce an obstacle under the player.
  for (const [, width, a, b] of world.roads) {
    if (width < 6) continue
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      len = Math.hypot(dx, dz)
    for (let s = 9; s < len - 4; s += 19) {
      for (const sign of [-1, 1]) {
        const d = (width / 2 + 2.3) * sign
        const x = a[0] + (dx * s - dz * d) / len,
          z = a[1] + (dz * s + dx * d) / len
        const t = cells.get(keyOf(x, z))
        if (
          t &&
          !t.roads.some((r) => distanceSq(x, z, r[2], r[3]) < (r[1] / 2 + 1) ** 2) &&
          !t.blocks.some((b) => overlaps(x, z, b[2], 0.8))
        )
          world.trees.push([x, z])
      }
    }
  }
  return world
}

export function allowed(w: World, x: number, z: number) {
  return (
    w.loaded.has(keyOf(x, z)) &&
    w.roads.some((r) => distanceSq(x, z, r[2], r[3]) <= (r[1] / 2 + 10) ** 2) &&
    !w.trees.some(([a, b]) => (x - a) ** 2 + (z - b) ** 2 < (RADIUS + 0.2) ** 2) &&
    !taxiHulls.some((ring) => overlaps(x, z, ring)) &&
    !w.blocks.some((b) => overlaps(x, z, b[2]))
  )
}

export function move(w: World, x: number, z: number, dx: number, dz: number): Point {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (RADIUS / 2)))
  for (let i = 0; i < steps; i++) {
    if (dx && allowed(w, x + dx / steps, z)) x += dx / steps
    if (dz && allowed(w, x, z + dz / steps)) z += dz / steps
  }
  return [x, z]
}

export function movement(right: number, forward: number, heading: number, dt: number, fast: boolean): Point {
  const stride = ((fast ? 4.5 : 1.65) * Math.min(0.08, dt)) / Math.max(1, Math.hypot(right, forward))
  const c = Math.cos(heading),
    s = Math.sin(heading)
  return [(right * c + forward * s) * stride, (right * s - forward * c) * stride]
}
