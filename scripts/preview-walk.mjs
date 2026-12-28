// Build a portable file from exactly the same Walk component as the web route.
// No API configuration, service worker, video files or optional model binaries.
import { build } from 'vite'
import { resolve } from 'node:path'
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
const get = (path) => readFileSync(path, 'utf8')
const index = JSON.parse(get('public/walk/v1/index.json'))
const cells = { index: JSON.stringify({ ...index, models: [] }) }
for (const key of index.keys) {
  if (!/^-?\d+_-?\d+$/.test(key)) throw Error('Bad key')
  cells[key] = get('public/walk/v1/' + key + '.json')
}
const result = await build({
  configFile: false,
  publicDir: false,
  envFile: false,
  mode: 'production',
  resolve: { alias: { '@': resolve('src') } },
  esbuild: { jsx: 'automatic', legalComments: 'inline' },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false,
    target: 'es2022',
    cssCodeSplit: false,
    rollupOptions: {
      input: resolve('scripts/walk-preview.tsx'),
      output: { format: 'iife', inlineDynamicImports: true },
    },
  },
})
const js = result.output.find((x) => x.type === 'chunk')
const styles = result.output.find((x) => x.fileName.endsWith('.css'))
if (!js || !styles) throw Error('Preview assets missing')
const licenses = new Set()
for (const name of Object.keys(js.modules)) {
  const match = name.match(/node_modules\/((?:@[^/]+\/)?[^/]+)\//)
  if (!match) continue
  const folder = 'node_modules/' + match[1] + '/'
  for (const file of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENSE-MIT', 'license', 'license.md']) {
    if (existsSync(folder + file)) {
      licenses.add(get(folder + file))
      break
    }
  }
}
const credits = get('public/walk/NOTICE.txt') + '\n' + [...licenses].join('\n\n')
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="dark"><title>Bahir Dar · Street Walk</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#142c2c;color:#fff;font:15px system-ui,sans-serif}
button,select{font:inherit;color:inherit;border:none}a{color:inherit}canvas{display:block}
dialog{width:min(420px,92vw);padding:25px;color:#eefcf7;background:#112f30;border:1px solid #ffffff30;border-radius:23px;max-height:90dvh;line-height:1.52;font-size:14px}
dialog::backdrop{background:#07181bb0;backdrop-filter:blur(4px)}
dialog h1{margin:5px 0 12px;font-size:25px}dialog span,summary{color:#9df4d2;font-size:12px}
dialog span{letter-spacing:2px;font-weight:bold}dialog button{background:#9df4d2;color:#0c312d;width:100%;padding:13px;border-radius:30px;font-weight:bold;margin-top:20px}
dialog button,summary{cursor:pointer}dialog pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px}
#root>p{padding:30px}
${styles.source}</style></head>
<body><main id="root"><p>Opening Bahir Dar… Download this file and open it in a browser with JavaScript and WebGL 2.</p></main>
<script type="text/plain" id="credits">${credits.replace(/<\/script/gi, '<\\/script')}</script>
<script type="application/json" id="cells">${JSON.stringify(cells).replaceAll('<', '\\u003c')}</script>
<script>${js.code.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
mkdirSync('preview', { recursive: true })
writeFileSync('preview/Bahir-Dar-Offline.html', html)
console.log('Offline preview written to preview/Bahir-Dar-Offline.html')
