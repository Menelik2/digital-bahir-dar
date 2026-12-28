import { useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Group, Vector3 } from 'three'

// Use one lightweight DOM node per label. Nested React roots can race teardown
// when the whole orbit canvas is exchanged for the walk canvas in StrictMode.
export function SceneLabel({
  text,
  lift,
  distance,
  landmark = false,
}: {
  text: string
  lift: number
  distance: number
  landmark?: boolean
}) {
  const anchor = useRef<Group>(null)
  const point = useMemo(() => new Vector3(), [])
  const host = useThree((s) => s.gl.domElement)
  const label = useMemo(() => document.createElement('div'), [])
  useLayoutEffect(() => {
    label.className =
      'absolute top-0 left-0 pointer-events-none rounded-md px-2 py-1 text-center text-[11px] font-semibold shadow-lg ' +
      (landmark
        ? 'whitespace-pre bg-cyan-900/90 text-white'
        : 'max-w-[140px] truncate bg-white/95 text-slate-900 ring-1 ring-black/5 dark:bg-slate-900/95 dark:text-slate-100')
    label.textContent = text
    host.parentElement?.appendChild(label)
    return () => label.remove()
  }, [host, label, text, landmark])
  useFrame(({ camera, size }) => {
    anchor.current!.getWorldPosition(point)
    const scale =
      (distance * camera.projectionMatrix.elements[5]) / (2 * Math.max(1, point.distanceTo(camera.position)))
    point.project(camera)
    label.hidden = Math.abs(point.z) > 1 || Math.abs(point.x) > 1.2 || Math.abs(point.y) > 1.2
    if (!label.hidden) {
      const x = ((1 + point.x) * size.width) / 2,
        y = ((1 - point.y) * size.height) / 2
      label.style.transform =
        'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-50%) scale(' + scale + ')'
    }
  })
  return <group position={[0, lift, 0]} ref={anchor} />
}
