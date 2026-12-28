import { useEffect, useState } from 'react'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { Mesh, Texture, type Group } from 'three'
import { BASE } from './useTiles'
import { SIZE } from './world'

function release(group: Group) {
  const textures = new Set<Texture>()
  group.traverse((obj) => {
    if (!(obj instanceof Mesh)) return
    obj.geometry.dispose()
    for (const material of [obj.material].flat()) {
      for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value)
      material.dispose()
    }
  })
  textures.forEach((t) => {
    t.dispose()
    if (typeof ImageBitmap !== 'undefined' && t.image instanceof ImageBitmap) t.image.close()
  })
}

// Optional, reviewed static facade detail only. Footprints remain authoritative.
export function Detail({ cell }: { cell: string }) {
  const [scene, setScene] = useState<Group>()
  const [x, z] = cell.split('_').map(Number)
  useEffect(() => {
    const ctl = new AbortController()
    let held: Group | undefined
    async function load() {
      const response = await fetch(BASE + cell + '.glb', { signal: ctl.signal })
      if (!response.ok) throw Error('Detail missing')
      const bytes = await response.arrayBuffer()
      if (ctl.signal.aborted) return
      const view = new DataView(bytes)
      if (
        bytes.byteLength > 3000000 ||
        view.getUint32(0, true) !== 0x46546c67 ||
        view.getUint32(4, true) !== 2 ||
        view.getUint32(8, true) !== bytes.byteLength
      )
        throw Error('Bad GLB')
      const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, view.getUint32(12, true))))
      if ([...(json.buffers ?? []), ...(json.images ?? [])].some((item) => item.uri))
        throw Error('Embed resources')
      const result = await new GLTFLoader().parseAsync(bytes, '')
      if (ctl.signal.aborted) return release(result.scene)
      held = result.scene
      setScene(held)
    }
    load().catch(() => {
      if (!ctl.signal.aborted) console.warn('Using base geometry for', cell)
    })
    return () => {
      ctl.abort()
      if (held) release(held)
    }
  }, [cell])
  return scene ? (
    <group position={[x * SIZE, 0, z * SIZE]}>
      <primitive object={scene} />
    </group>
  ) : null
}
