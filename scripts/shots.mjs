// Recorre la app como lo harías tú en el iPhone, toma capturas y prueba que abra sin internet.
// Uso: npm run build && npx vite preview --port 4173 &  luego  node scripts/shots.mjs
import { createRequire } from 'node:module'
import fs from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')

const URL = process.env.APP_URL ?? 'http://localhost:4173/arrondi/'
const OUT = process.env.OUT ?? 'shots'
const W = Number(process.env.W ?? 440)
const H = Number(process.env.H ?? 956)
fs.mkdirSync(OUT, { recursive: true })

const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'es-MX', timezoneId: 'Europe/Paris' })
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` })
const tap = async (sel) => { try { await p.locator(sel).first().click({ timeout: 5000 }) } catch (e) { await shot("ERROR"); console.log("FALLÓ:", sel); throw e } }
const typeAmount = async (s) => { for (const ch of s) await tap(`[role=dialog] button[aria-label="${ch === "," ? "Coma decimal" : ch}"]`) }
const wait = (ms) => p.waitForTimeout(ms)

await p.goto(URL)
await p.waitForSelector('text=Últimos movimientos')
await wait(400)
await shot('01-inicio-vacio')

// Café: monto, categoría, guardar
await tap('[aria-label="Registrar gasto o ingreso"]')
await wait(350)
await shot('02-registrar-vacio')
await typeAmount('4,50')
await tap('[role=dialog] button:has-text("Cafés y panaderías")')
await shot('03-registrar-cafe')
await tap('button:has-text("Guardar €4.50")')
await wait(250)
await shot('04-guardado-con-deshacer')

// Súper con nota
await tap('[aria-label="Registrar gasto o ingreso"]'); await wait(300)
await typeAmount('21,30'); await tap('[role=dialog] button:has-text("Súper")')
await tap('[role=dialog] button:has-text("Más opciones")')
await p.fill('input[placeholder^="Ej. Café"]', 'Monoprix')
await shot('05-registrar-mas-opciones')
await tap('button:has-text("Guardar €21.30")'); await wait(300)

// Ingreso de los papás
await tap('[aria-label="Registrar gasto o ingreso"]'); await wait(300)
await tap('[role="tab"]:has-text("Ingreso")')
await typeAmount('800'); await tap('[role=dialog] button:has-text("Depósito de mis papás")')
await tap('button:has-text("Guardar €800.00")'); await wait(300)

// Vuelo (otra fecha)
await tap('[aria-label="Registrar gasto o ingreso"]'); await wait(300)
await typeAmount('980'); await tap('[role=dialog] button:has-text("Vuelos y trenes")')
await tap('[role=dialog] button:has-text("Más opciones")')
await p.fill('input[placeholder^="Ej. Café"]', 'Vuelo CDMX → París')
await p.fill('input[type="date"]', '2026-12-01')
await tap('button:has-text("Guardar €980.00")'); await wait(300)
await wait(2500) // que se vaya el aviso
await shot('06-inicio-con-datos')

await tap('nav button:has-text("Movimientos")'); await wait(300)
await shot('07-movimientos')
await tap('button:has-text("Monoprix")'); await wait(350)
await shot('08-editar')
await tap('[role=dialog] button:has-text("Borrar")'); await wait(250)
await shot('09-borrado-deshacer')
await tap('button:has-text("Deshacer")'); await wait(300)
const restored = await p.locator('text=Monoprix').count()

await tap('nav button:has-text("Más")'); await wait(300)
await shot('10-mas')
await tap('[aria-label="¿Qué estoy viendo?"]'); await wait(350)
await shot('11-ayuda')
await p.keyboard.press('Escape')
await tap('nav button:has-text("Viajes")'); await wait(300)
await shot('12-viajes')

// Modo oscuro
await p.emulateMedia({ colorScheme: 'dark' })
await tap('nav button:has-text("Inicio")'); await wait(300)
await shot('13-oscuro-inicio')
await tap('[aria-label="Registrar gasto o ingreso"]'); await wait(300)
await typeAmount('4,50'); await tap('[role=dialog] button:has-text("Cafés y panaderías")')
await shot('14-oscuro-registrar')
await p.keyboard.press('Escape')
await tap('nav button:has-text("Movimientos")'); await wait(300)
await shot('15-oscuro-movimientos')
await p.emulateMedia({ colorScheme: 'light' })

// Sin internet: esperar a que el service worker esté listo, cortar la red y recargar.
// (El "service worker" es la pieza que guarda la app dentro del teléfono para que abra sin señal.)
await p.evaluate(() => navigator.serviceWorker.ready.then(() => true))
await wait(500)
await ctx.setOffline(true)
await p.reload()
await p.waitForSelector('text=Últimos movimientos', { timeout: 10000 })
const offlineOk = (await p.locator('text=Monoprix').count()) > 0
await tap('[aria-label="Registrar gasto o ingreso"]'); await wait(300)
await typeAmount('2,10'); await tap('[role=dialog] button:has-text("Cafés y panaderías")')
await tap('button:has-text("Guardar €2.10")'); await wait(300)
await shot('16-sin-internet')
await ctx.setOffline(false)

const manifest = await (await fetch(URL + 'manifest.webmanifest')).json()
console.log(JSON.stringify({ restoredAfterUndo: restored > 0, offlineOk, manifestName: manifest.name, display: manifest.display, errors }, null, 1))
await b.close()
