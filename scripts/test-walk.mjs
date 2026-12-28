import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  allowed,
  combine,
  keyOf,
  move,
  movement,
  nearby,
  overlaps,
  STARTS,
  validTile,
} from '../src/components/explore3d/walk/world.ts'

const read = (key) => JSON.parse(readFileSync(new URL('../public/walk/v1/' + key + '.json', import.meta.url)))
const index = read('index')
const available = new Set(index.keys)
const neighbourhood = (key) => combine(new Map(nearby(key, available).map((k) => [k, read(k)])))
const road = ['main', 6, [0, 0], [280, 0], 'Street']
const block = [
  1,
  4,
  [
    [5, -4],
    [5.05, -4],
    [5.05, 4],
    [5, 4],
  ],
]
const cell = { roads: [road], blocks: [block] }

test('all shipped files validate and unique IDs agree with metadata', () => {
  const blocks = new Set(),
    roads = new Set()
  for (const k of index.keys) {
    const tile = read(k)
    assert.ok(validTile(tile), k)
    tile.blocks.forEach((b) => blocks.add(b[0]))
    tile.roads.forEach((r) => roads.add(r[0]))
  }
  assert.equal(blocks.size, index.blocks)
  assert.equal(roads.size, index.roads)
  assert.ok(blocks.size > 700)
  assert.ok(!validTile({ roads: [], blocks: [[1, 8, []]] }))
  assert.ok(!validTile({ roads: [['bad', -1, [0, 0], [1, 0], '']], blocks: [] }))
})
test('all starting positions are on loaded streets with room to move', () => {
  for (const { x, z, heading } of STARTS) {
    const w = neighbourhood(keyOf(x, z))
    assert.ok(allowed(w, x, z))
    assert.ok(w.loaded.size <= 9)
    const [a, b] = move(w, x, z, 2 * Math.sin(heading), -2 * Math.cos(heading))
    assert.ok(Math.hypot(a - x, b - z) > 1.9)
  }
})
test('negative coordinates use floor and shared ID features only appear once', () => {
  assert.equal(keyOf(-0.1, -256.1), '-1_-2')
  const w = combine(
    new Map([
      ['0_0', cell],
      ['1_0', cell],
    ])
  )
  assert.equal(w.roads.length, 1)
  assert.equal(w.blocks.length, 1)
})
test('no tunnelling through thin walls, and slide on the free axis', () => {
  const w = combine(new Map([['0_0', cell]]))
  const [x, z] = move(w, 1, 1, 16, 2)
  assert.ok(x > 4 && x < 4.65)
  assert.ok(Math.abs(z - 3) < 1e-6)
  assert.ok(overlaps(5.025, 1, block[2], 0))
  assert.ok(!overlaps(4.5, 4.5, block[2]))
})
test('no movement into missing cells, away from streets or into trunks', () => {
  const w = combine(new Map([['0_0', cell]]))
  assert.ok(move(w, 255, 1, 4, 0)[0] < 256)
  assert.ok(!allowed(w, 40, 15))
  assert.ok(!allowed(w, ...w.trees[0]))
  w.loaded.add('1_0')
  assert.ok(move(w, 255, 1, 4, 0)[0] > 258)
})
test('camera-relative motion, diagonal cap and bounded frame time', () => {
  const [x, z] = movement(0, 1, Math.PI / 2, 0.05, false)
  assert.ok(x > 0 && Math.abs(z) < 1e-6)
  assert.ok(Math.abs(Math.hypot(...movement(1, 1, 0, 10, true)) - 0.36) < 1e-6)
  assert.ok(Math.abs(movement(0, 1, 0, 0.02, false)[1] + 0.033) < 1e-6)
})

test('100 m along Giorgis Road crosses a real tile seam without a gap', () => {
  let [x, z] = [-312, 54]
  let k = keyOf(x, z),
    w = neighbourhood(k)
  for (let i = 0; i < 400; i++) {
    ;[x, z] = move(w, x, z, 0, -0.25)
    if (keyOf(x, z) !== k) {
      k = keyOf(x, z)
      w = neighbourhood(k)
    }
    assert.ok(allowed(w, x, z))
  }
  assert.equal(k, '-2_-1')
  assert.ok(Math.abs(z + 46) < 0.001)
})

test('parked three-wheelers block their hull and leave the adjacent sidewalk open', () => {
  const w = neighbourhood('-2_0')
  assert.ok(!allowed(w, -310.65, 43))
  assert.ok(allowed(w, -312, 43))
  assert.ok(move(w, -310.65, 46, 0, -9)[1] > 44)
})
