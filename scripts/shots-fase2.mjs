// Fase 2: importa una configuración, simula fechas (antes de llegar y a mitad de febrero) y toma capturas.
// Uso: CONFIG=/ruta/a/config.json node scripts/shots-fase2.mjs   (con `vite preview` corriendo)
// La configuración personal NO vive en este repositorio.
import { createRequire } from 'node:module'
import fs from 'node:fs'
const { chromium } = createRequire(import.meta.url)('playwright')

const URL = process.env.APP_URL ?? 'http://localhost:4173/arrondi/'
const OUT = process.env.OUT ?? 'shots/fase2'
const CONFIG = fs.readFileSync(process.env.CONFIG, 'utf8')
fs.mkdirSync(OUT, { recursive: true })

const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 440, height: 956 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'es-MX', timezoneId: 'Europe/Paris' })
// Opcional: FONT_CSS="url|Nombre" para probar otra tipografía en las capturas.
if (process.env.FONT_CSS) {
  const [src, fam] = process.env.FONT_CSS.split('|')
  await ctx.addInitScript(([src, fam]) => {
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style')
      st.textContent = `@font-face{font-family:'${fam}';src:url(${src}) format('woff2');font-weight:100 900}:root{--font-sans:'${fam}',sans-serif}body{font-family:'${fam}',sans-serif}`
      document.head.appendChild(st)
    })
  }, [src, fam])
}
const p = await ctx.newPage()
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
const shot = (n) => p.screenshot({ path: `${OUT}/${n}.png` })
const wait = (ms) => p.waitForTimeout(ms)
const tap = async (sel) => { try { await p.locator(sel).first().click({ timeout: 5000 }) } catch (e) { await shot('ERROR'); console.log('FALLÓ:', sel); throw e } }
const typeAmount = async (s) => { for (const ch of s) await tap(`[role=dialog] button[aria-label="${ch === ',' ? 'Coma decimal' : ch}"]`) }
const addExpense = async (amount, cat, date, note) => {
  await tap('[aria-label="Registrar gasto o ingreso"]'); await wait(300)
  await typeAmount(amount); await tap(`[role=dialog] button:has-text("${cat}")`)
  if (date || note) {
    await tap('[role=dialog] button:has-text("Más opciones")')
    if (note) await p.fill('[role=dialog] input[placeholder^="Ej."]', note)
    if (date) await p.fill('[role=dialog] input[type="date"]', date)
  }
  await tap('[role=dialog] button:has-text("Guardar")'); await wait(350)
}

// 1) Hoy (12 de diciembre): app nueva
await p.clock.setFixedTime(new Date('2026-12-12T12:00:00+01:00'))
await p.goto(URL)
await p.waitForSelector('text=Últimos movimientos')
await wait(400)
await shot('01-inicio-sin-presupuesto')

// 2) Importar configuración pegando el texto
await tap('nav button:has-text("Más")'); await wait(300)
await tap('button:has-text("Importar configuración")'); await wait(300)
await p.fill('textarea', CONFIG)
await tap('[role=dialog] button:has-text("Revisar")'); await wait(300)
await shot('02-importar-vista-previa')
await tap('[role=dialog] button:has-text("Agregar a mi app")'); await wait(600)
await tap('nav button:has-text("Inicio")'); await wait(2500)
await shot('03-inicio-antes-de-paris')

// 3) Saltamos al 10 de febrero de 2027
await p.clock.setFixedTime(new Date('2027-02-10T13:00:00+01:00'))
await p.reload()
await p.waitForSelector('text=Últimos movimientos'); await wait(400)
await addExpense('38', 'Restaurantes', '2027-02-03', 'Comida con Frida')
await addExpense('120', 'Súper', '2027-02-04', 'Súper de la semana')
await addExpense('45', 'Salidas y noche', '2027-02-07', 'Viernes en el Marais')
await addExpense('85', 'Ropa y compras', '2027-02-08', 'Bufanda')
await addExpense('4,50', 'Cafés y panaderías')
await addExpense('31,60', 'Transporte en París', null, 'Navigo semanal')
await wait(2500)
await shot('04-disponible-hoy')
await tap('button[aria-label^="Disponible hoy"]'); await wait(400)
await shot('05-como-se-calcula')
await p.keyboard.press('Escape'); await wait(200)
await p.mouse.wheel(0, 600); await wait(200)
await shot('06-inicio-abajo')
await p.mouse.wheel(0, -2000)

await tap('nav button:has-text("Más")'); await wait(300)
await tap('button:has-text("Presupuesto y gastos fijos")'); await wait(400)
await shot('07-presupuesto')
await p.mouse.wheel(0, 700); await wait(200)
await shot('08-presupuesto-abajo')

await tap('nav button:has-text("Movimientos")'); await wait(300)
await shot('09-movimientos')

// 4) Te pasaste: gasto grande hoy
await tap('nav button:has-text("Inicio")'); await wait(300)
await addExpense('60', 'Restaurantes', null, 'Cena de cumpleaños')
await wait(2500)
await shot('10-te-pasaste')

// 5) Oscuro
await p.emulateMedia({ colorScheme: 'dark' }); await wait(200)
await shot('11-oscuro-inicio')

// 6) Primero de marzo: ¿qué hacemos con lo que sobró?
await p.emulateMedia({ colorScheme: 'light' })
await p.clock.setFixedTime(new Date('2027-03-01T10:00:00+01:00'))
await p.reload(); await p.waitForSelector('text=Últimos movimientos'); await wait(500)
await shot('12-sobrante-marzo')

console.log(JSON.stringify({ errors }, null, 1))
await b.close()
