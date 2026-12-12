# Arrondi — contexto para Claude

App personal de gastos (PWA, sin servidor) para el intercambio de Nathan en París (30/12/2026 – 15/05/2027).
Nathan es estudiante de arquitectura, no programador: háblale en español, claro, sin jerga, y explica cada término técnico la primera vez.
La especificación completa (fases 0–6, reglas de dinero, criterios de aceptación) está en su prompt original; resumen del estado abajo.

## Stack
Vite + React 19 + TypeScript, Tailwind v4 (`@tailwindcss/vite`), Dexie (IndexedDB), vite-plugin-pwa (`registerType: 'prompt'`), Vitest + fake-indexeddb.
Fuente Inter Tight incluida (solo subconjunto latin). Hosting: GitHub Pages vía `.github/workflows/deploy.yml` (BASE_PATH = /<repo>/).

## Reglas que no se rompen
- Dinero SIEMPRE en enteros (céntimos). Redondeo bancario (`roundHalfEven`). Cada Tx guarda monto original, moneda, eurAmount, tasa, fecha y fuente de tasa.
- Fechas como texto `AAAA-MM-DD` (fecha local). "Antes de París" = fecha < 2026-12-30.
- Nada de servidor, login, analíticas, ni números de tarjeta.
- Nunca actualizar la app sola: aviso "Hay una versión nueva — Actualizar".
- Inputs ≥16px, botones ≥44px, safe areas, `prefers-reduced-motion`.
- Diseño: dirección A "Bleu Klein" (papel #F6F4EF, tinta #111, acento #1F3BD6; oscuro #0F0F10 / #6F86FF). Colores verde/ámbar/rojo solo para estado.

## Estructura
- `src/lib/money.ts` parseo/formato/conversión · `dates.ts` · `tx.ts` operaciones · `backup.ts` · `csv.ts` · `seed.ts` (categorías, formas de pago, fechas del intercambio)
- `src/db.ts` esquema Dexie (v1) — si cambias el esquema, agrega `this.version(2)` con migración; nunca edites v1.
- `src/components/` (AddSheet con teclado propio, ui, Help) · `src/screens/` (Home, Movements, Trips, More)
- `scripts/icons.mjs` genera íconos · `scripts/shots.mjs` recorre la app con Playwright, toma capturas y prueba modo sin internet.

## Comandos
`npm test` · `npm run build` · `npx vite preview --port 4173` y luego `node scripts/shots.mjs` (capturas en `shots/`, W/H configurables).

## Estado
- Fase 1 (base usable) hecha: registrar/editar/borrar/deshacer/repetir, ingresos, movimientos con búsqueda y filtros, categorías y formas de pago editables, respaldo/restauración JSON, CSV, offline, modo claro/oscuro/automático, formato de números mx/eu.
- Pendiente: Fase 2 (Disponible hoy, presupuestos, prorrateos, fijos recurrentes, configuración guiada), 3 (multimoneda Frankfurter + viajes), 4 (compartidos con Frida), 5 (estadísticas, tour, modo discreto, deslizar para editar, plantillas), 6 (revisión final, MANUAL.md).
- Nathan aún no ha dado: presupuesto total/mensual, monto de renta (se divide 50/50 con Frida), montos del depósito de sus papás.
