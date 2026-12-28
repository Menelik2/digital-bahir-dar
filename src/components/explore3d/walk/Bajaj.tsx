import { useEffect, useMemo } from 'react'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { PARKED, type Point } from './world'

// Original, illustrative three-wheel taxi. Local front faces +Z. Bake all parts
// into one vertex-coloured mesh so each parked vehicle costs one draw call.
function taxi() {
  const parts: T.BufferGeometry[] = []
  const blue = '#0863bb',
    cream = '#fffbe7',
    trim = '#172430',
    rubber = '#141617',
    silver = '#bfc9c8',
    glass = '#274656'
  function add(geometry: T.BufferGeometry, color: string, x: number, y: number, z: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    g.translate(x, y, z)
    const c = new T.Color(color)
    const rgb = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    parts.push(g)
  }
  function box(
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
    tilt = 0
  ) {
    const geo = r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d)
    add(geo.rotateX(tilt), color, x, y, z)
  }
  function wheel(x: number, z: number) {
    for (const [r, d, tint] of [
      [0.267, 0.155, rubber],
      [0.156, 0.165, silver],
      [0.085, 0.177, trim],
    ] as const)
      add(new T.CylinderGeometry(r, r, d, 16).rotateZ(Math.PI / 2), tint, x, 0.277, z)
  }
  wheel(0, 0.99)
  box(trim, 0, 0.38, -0.12, 1.12, 0.15, 2.06, 0.05)
  box(blue, 0, 0.61, -0.9, 1.27, 0.52, 0.66, 0.09)
  box(cream, 0, 1.22, -1.13, 1.26, 0.94, 0.16, 0.06)
  box(glass, 0, 1.32, -1.218, 0.92, 0.38, 0.024, 0.01)
  box(trim, 0, 0.72, -0.73, 1.16, 0.16, 0.41, 0.07)
  box(trim, 0, 0.96, -0.93, 1.14, 0.36, 0.1, 0.04)
  box(trim, 0, 0.74, 0.13, 0.54, 0.18, 0.41, 0.08)
  box(trim, 0, 0.89, -0.065, 0.52, 0.36, 0.09, 0.04)
  box(blue, 0, 0.5, 0.93, 0.31, 0.15, 0.71, 0.07)
  box(blue, 0, 0.84, 0.76, 1.15, 0.52, 0.55, 0.19)
  box(cream, 0, 1.055, 0.82, 1.16, 0.095, 0.4, 0.04)
  box(glass, 0, 1.355, 0.82, 1.1, 0.59, 0.095, 0.045, -0.34)
  box(trim, 0, 1.34, 0.886, 0.034, 0.61, 0.025, 0, -0.34)
  box(cream, 0, 1.71, -0.203, 1.38, 0.21, 2.09, 0.095)
  box(trim, 0, 1.62, -0.21, 1.39, 0.05, 2.1, 0.022)
  box(cream, 0, 1.831, 0.27, 0.4, 0.09, 0.16, 0.04)
  for (const s of [-1, 1]) {
    wheel(s * 0.57, -0.83)
    box(blue, s * 0.585, 0.51, -0.09, 0.1, 0.23, 1.58, 0.035)
    box(blue, s * 0.59, 0.865, -0.22, 0.051, 0.44, 0.067)
    box(cream, s * 0.59, 1.35, -0.22, 0.051, 0.54, 0.067)
    box(cream, s * 0.557, 1.36, 0.82, 0.063, 0.61, 0.095, 0.025, -0.34)
    box(trim, s * 0.61, 1.2, 0.81, 0.2, 0.035, 0.04)
    box(trim, s * 0.684, 1.22, 0.81, 0.113, 0.151, 0.076, 0.036)
    box('#c83c1b', s * 0.47, 0.724, -1.24, 0.15, 0.12, 0.04, 0.017)
    box('#ffab27', s * 0.475, 0.88, 1.006, 0.108, 0.07, 0.044, 0.02)
    for (const [r, z, c] of [
      [0.115, 1.04, trim],
      [0.09, 1.064, '#fff7ce'],
    ] as const)
      add(new T.CylinderGeometry(r, r, 0.042, 14).rotateX(Math.PI / 2), c, s * 0.29, 0.83, z)
  }
  const merged = mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())
  return merged
}

export function Taxis({ center: [x, z] }: { center: Point }) {
  const geometry = useMemo(taxi, [])
  const material = useMemo(() => new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.63 }), [])
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material]
  )
  return (
    <group dispose={null}>
      {PARKED.map(([px, pz, angle], i) =>
        Math.hypot(px - x, pz - z) < 230 ? (
          <mesh
            key={i}
            geometry={geometry}
            material={material}
            position={[px, 0.03, pz]}
            rotation={[0, angle, 0]}
            castShadow
            receiveShadow
          />
        ) : null
      )}
    </group>
  )
}
