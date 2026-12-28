import { createRoot } from 'react-dom/client'
import { useRef, useState } from 'react'
import Walk from '@/components/explore3d/walk/Walk'
import { installPreviewData } from '@/components/explore3d/walk/useTiles'

function OfflineWalk() {
  const [night, setNight] = useState(false)
  const guide = useRef<HTMLDialogElement>(null)
  return (
    <>
      <Walk
        standalone
        night={night}
        onNight={() => setNight((v) => !v)}
        onExit={() => guide.current?.showModal()}
      />
      <dialog ref={guide} aria-label="Walk guide">
        <span>BAHIR DAR · OFFLINE</span>
        <h1>Explore on foot</h1>
        <p>
          Select a starting street at the top. The circular map points north. Stay near a mapped street and
          use the reset arrow if you get stuck.
        </p>
        <p>
          <b>Phone</b> · Move with the left stick and swipe to look around. Hold Run with a second finger.
        </p>
        <p>
          <b>Keyboard</b> · Use WASD, drag to look, and hold Shift to run. The arrows also move and turn.
        </p>
        <p>
          <b>Video reference</b> · Use the film icon to compare a local clip. Pause, match the virtual view
          and mark the time. Export the JSON before closing. The positions are estimates from this simulation.
        </p>
        <p>
          Map-based scenery with illustrative details. Use a real map for navigation. This file includes the
          walking mode only.
        </p>
        <details>
          <summary>Map data and software credits</summary>
          <pre>{document.getElementById('credits')!.textContent}</pre>
        </details>
        <button autoFocus onClick={() => guide.current?.close()}>
          Back to the street
        </button>
      </dialog>
    </>
  )
}
const el = document.getElementById('cells')!
installPreviewData(JSON.parse(el.textContent!))
el.remove()
const root = document.getElementById('root')!
const probe = document.createElement('canvas').getContext('webgl2')
if (!probe)
  root.textContent =
    'This walk needs WebGL 2. Open the downloaded file in a browser with hardware acceleration.'
else {
  probe.getExtension('WEBGL_lose_context')?.loseContext()
  createRoot(root).render(<OfflineWalk />)
}
