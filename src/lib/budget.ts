// Cálculos del presupuesto. Todo en céntimos de EUR y con redondeo bancario.
//
// ── "Disponible hoy" ─────────────────────────────────────────────────────────
//   presupuesto del mes  = presupuesto mensual variable × (días del intercambio en ese mes ÷ días del mes)
//                          (+ lo que te sobró el mes anterior, si decidiste pasarlo)
//   para hoy             = (presupuesto del mes − gasto variable del mes ANTES de hoy)
//                          ÷ días que quedan del mes contando hoy
//   Disponible hoy       = para hoy − gasto variable de HOY
//
//   "Gasto variable" = gastos que NO son fijos, NO los pagó alguien más (ej. tus papás),
//   y caen dentro del intercambio. (En la Fase 3 también se excluyen los viajes con presupuesto propio.)
//   Enero y mayo se prorratean: llegas el 2 de enero (30 de 31 días) y te vas el 15 de mayo (15 de 31).
//
// ── Proyección ───────────────────────────────────────────────────────────────
//   (gasto variable hasta hoy ÷ días transcurridos) × días del mes (del intercambio)

import type { Tx } from '../db'
import { daysInMonth, monthKey, type ISODate } from './dates'
import { roundHalfEven } from './money'
import { EXCHANGE_END, EXCHANGE_START } from './seed'

export type CarryChoice = 'next' | 'cushion'

export interface BudgetConfig {
  /** Presupuesto mensual para gasto variable, en céntimos. 0 = sin configurar. */
  monthlyVariable: number
  /** Presupuesto total del semestre, en céntimos. 0 = sin configurar. */
  semesterTotal: number
  start: ISODate
  end: ISODate
  /** Qué hacer con lo que sobró de cada mes ("AAAA-MM"). */
  carry: Record<string, CarryChoice>
  /** ¿Lo de "Antes de París" (pagado con tu dinero) cuenta contra el total del semestre? */
  includePreParis: boolean
  /** Presupuestos opcionales por categoría (céntimos al mes). */
  categoryBudgets: Record<string, number>
}

export const DEFAULT_BUDGET: BudgetConfig = {
  monthlyVariable: 0,
  semesterTotal: 0,
  start: EXCHANGE_START,
  end: EXCHANGE_END,
  carry: {},
  includePreParis: true,
  categoryBudgets: {},
}

const DAY = 86_400_000
const utc = (d: ISODate) => {
  const [y, m, day] = d.split('-').map(Number)
  return Date.UTC(y, m - 1, day)
}
/** Días de a hasta b (b − a). */
export const diffDays = (a: ISODate, b: ISODate) => Math.round((utc(b) - utc(a)) / DAY)

export function prevMonth(mk: string): string {
  const [y, m] = mk.split('-').map(Number)
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
}

export interface MonthPeriod {
  month: string
  from: ISODate
  to: ISODate
  /** Días del intercambio dentro de este mes. */
  days: number
  /** Días que tiene el mes completo. */
  monthDays: number
}

/** Parte del mes que cae dentro del intercambio (null si no hay). */
export function monthPeriod(mk: string, cfg: Pick<BudgetConfig, 'start' | 'end'>): MonthPeriod | null {
  const [y, m] = mk.split('-').map(Number)
  const monthDays = daysInMonth(y, m)
  const first = `${mk}-01`
  const last = `${mk}-${String(monthDays).padStart(2, '0')}`
  const from = first < cfg.start ? cfg.start : first
  const to = last > cfg.end ? cfg.end : last
  if (from > to) return null
  return { month: mk, from, to, days: diffDays(from, to) + 1, monthDays }
}

export interface Ctx {
  cfg: BudgetConfig
  tx: Tx[]
  /** Formas de pago que pagó alguien más. */
  external: Set<string>
}

export const isExternal = (t: Tx, ctx: Ctx) => !!t.paymentMethodId && ctx.external.has(t.paymentMethodId)

/** ¿Cuenta contra el "Disponible hoy"? */
export function isVariable(t: Tx, ctx: Ctx): boolean {
  return t.kind === 'expense' && !t.isFixed && !isExternal(t, ctx) && t.date >= ctx.cfg.start && t.date <= ctx.cfg.end
}

function sumVariable(ctx: Ctx, from: ISODate, to: ISODate): number {
  let s = 0
  for (const t of ctx.tx) if (t.date >= from && t.date <= to && isVariable(t, ctx)) s += t.eurAmount
  return s
}

/** Presupuesto del mes prorrateado, sin lo que pasó del mes anterior. */
export function monthBase(mk: string, cfg: BudgetConfig): number {
  const p = monthPeriod(mk, cfg)
  if (!p) return 0
  return roundHalfEven((cfg.monthlyVariable * p.days) / p.monthDays)
}

/** Lo que sobró (o faltó, si es negativo) de un mes ya cerrado o en curso. */
export function leftover(mk: string, ctx: Ctx, depth = 0): number {
  const p = monthPeriod(mk, ctx.cfg)
  if (!p) return 0
  return monthBudget(mk, ctx, depth) - sumVariable(ctx, p.from, p.to)
}

/** Lo que entra a este mes desde el anterior (solo sobrantes positivos que decidiste pasar). */
export function carryIn(mk: string, ctx: Ctx, depth = 0): number {
  if (depth > 24) return 0
  const prev = prevMonth(mk)
  if (ctx.cfg.carry[prev] !== 'next' || !monthPeriod(prev, ctx.cfg)) return 0
  return Math.max(0, leftover(prev, ctx, depth + 1))
}

export function monthBudget(mk: string, ctx: Ctx, depth = 0): number {
  return monthBase(mk, ctx.cfg) + carryIn(mk, ctx, depth)
}

export type Status = 'ok' | 'tight' | 'over'

export interface Daily {
  month: string
  period: MonthPeriod
  monthBudget: number
  base: number
  carryIn: number
  spentBefore: number
  spentToday: number
  spentMonth: number
  daysLeft: number
  daysElapsed: number
  /** Lo que te tocaba para hoy antes de gastar. */
  allowance: number
  /** Disponible hoy (negativo = te pasaste). */
  available: number
  /** Gasto diario "ideal" si repartieras parejo todo el mes. */
  ideal: number
  /** Dónde deberías ir hoy (gasto acumulado esperado). */
  expectedByToday: number
  projection: number
  status: Status
}

/**
 * Disponible hoy. null si no hay presupuesto o si hoy está fuera del intercambio.
 * Estado: rojo si te pasaste; ámbar si te queda menos de la mitad del gasto diario ideal; verde si no.
 */
export function daily(today: ISODate, ctx: Ctx): Daily | null {
  if (!ctx.cfg.monthlyVariable) return null
  const mk = monthKey(today)
  const p = monthPeriod(mk, ctx.cfg)
  if (!p || today < p.from || today > p.to) return null
  const budget = monthBudget(mk, ctx)
  const base = monthBase(mk, ctx.cfg)
  const spentToday = sumVariable(ctx, today, today)
  const spentBefore = today > p.from ? sumVariable(ctx, p.from, dayBefore(today)) : 0
  const daysLeft = diffDays(today, p.to) + 1
  const daysElapsed = diffDays(p.from, today) + 1
  const allowance = roundHalfEven((budget - spentBefore) / daysLeft)
  const available = allowance - spentToday
  const ideal = roundHalfEven(budget / p.days)
  const spentMonth = spentBefore + spentToday
  const status: Status = available < 0 ? 'over' : available < ideal / 2 ? 'tight' : 'ok'
  return {
    month: mk,
    period: p,
    monthBudget: budget,
    base,
    carryIn: budget - base,
    spentBefore,
    spentToday,
    spentMonth,
    daysLeft,
    daysElapsed,
    allowance,
    available,
    ideal,
    expectedByToday: roundHalfEven((budget * daysElapsed) / p.days),
    projection: roundHalfEven((spentMonth / daysElapsed) * p.days),
    status,
  }
}

function dayBefore(d: ISODate): ISODate {
  const dt = new Date(utc(d) - DAY)
  return dt.toISOString().slice(0, 10)
}

export interface Semester {
  total: number
  spent: number
  remaining: number
  preParisSpent: number
  daysTotal: number
  daysLeft: number
  elapsedFraction: number
}

/** Gasto del semestre con TU dinero (fijos y variables; sin lo que pagaron otros) contra el total. */
export function semester(today: ISODate, ctx: Ctx): Semester | null {
  const { cfg } = ctx
  if (!cfg.semesterTotal) return null
  let spent = 0
  let preParisSpent = 0
  for (const t of ctx.tx) {
    if (t.kind !== 'expense' || isExternal(t, ctx) || t.date > cfg.end) continue
    if (t.date < cfg.start) {
      preParisSpent += t.eurAmount
      if (!cfg.includePreParis) continue
    }
    spent += t.eurAmount
  }
  const daysTotal = diffDays(cfg.start, cfg.end) + 1
  const daysLeft = today < cfg.start ? daysTotal : Math.max(0, diffDays(today, cfg.end) + 1)
  return {
    total: cfg.semesterTotal,
    spent,
    remaining: cfg.semesterTotal - spent,
    preParisSpent,
    daysTotal,
    daysLeft,
    elapsedFraction: (daysTotal - daysLeft) / daysTotal,
  }
}

/** Si el mes pasado sobró dinero y aún no decides qué hacer con él. */
export function pendingCarry(today: ISODate, ctx: Ctx): { month: string; amount: number } | null {
  if (!ctx.cfg.monthlyVariable) return null
  const prev = prevMonth(monthKey(today))
  const p = monthPeriod(prev, ctx.cfg)
  if (!p || today <= p.to || ctx.cfg.carry[prev]) return null
  const amount = leftover(prev, ctx)
  return amount > 0 ? { month: prev, amount } : null
}

/** Total guardado en el "colchón" del semestre. */
export function cushion(ctx: Ctx): number {
  let s = 0
  for (const [mk, choice] of Object.entries(ctx.cfg.carry)) if (choice === 'cushion') s += Math.max(0, leftover(mk, ctx))
  return s
}

/** Gasto del mes por categoría (todo lo que sale de tu dinero, fijos incluidos). */
export function categorySpent(mk: string, ctx: Ctx): Map<string, number> {
  const m = new Map<string, number>()
  for (const t of ctx.tx) {
    if (t.kind !== 'expense' || isExternal(t, ctx) || monthKey(t.date) !== mk) continue
    m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + t.eurAmount)
  }
  return m
}
