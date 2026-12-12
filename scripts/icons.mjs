// Genera los íconos de la app (PNG) a partir de un diseño en HTML, con Playwright.
// Diseño: fondo azul Klein, una "a" minúscula blanca y un punto decimal. Simple, geométrico, legible en chiquito.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const font = 'data:font/woff2;base64,' + fs.readFileSync(path.join(root, 'node_modules/@fontsource/inter-tight/files/inter-tight-latin-600-normal.woff2')).toString('base64')

const html = (size, scale) => `<!doctype html><style>
@font-face{font-family:IT;font-weight:600;src:url(${font})}
*{margin:0}html,body{width:${size}px;height:${size}px;background:#1F3BD6}
.w{width:100%;height:100%;display:flex;align-items:center;justify-content:center}
.a{font:600 ${size * 0.74 * scale}px/1 IT;color:#F6F4EF;letter-spacing:-0.06em;transform:translate(${-size * 0.008 * scale}px,${-size * 0.07 * scale}px)}
.d{display:inline-block;width:${size * 0.12 * scale}px;height:${size * 0.12 * scale}px;border-radius:50%;background:#F6F4EF;margin-left:${size * 0.03 * scale}px}
</style><div class="w"><span class="a">a<span class="d"></span></span></div>`

const targets = [
  ['icon-192.png', 192, 1],
  ['icon-512.png', 512, 1],
  ['icon-maskable-512.png', 512, 0.78], // más chico: Android recorta las orillas
  ['apple-touch-icon.png', 180, 1],
  ['favicon-64.png', 64, 1],
]
const b = await chromium.launch()
for (const [name, size, scale] of targets) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  await p.setContent(html(size, scale))
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: path.join(root, 'public', name) })
  await p.close()
}
await b.close()
console.log('íconos listos')
