// Gastos e ingresos recurrentes: se definen una vez y la app los registra sola cada mes.
import { db as defaultDb, type ArrondiDB, type RecurringRule } from '../db'
import { daysInMonth, monthKey, type ISODate } from './dates'
import { buildTx } from './tx'

const SKIPS = 'recurringSkips'

function nextMonth(mk: string): string {
  const [y, m] = mk.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

/** Fecha en que toca la regla en un mes dado (si el mes es corto, su último día). */
export function dueDate(rule: Pick<RecurringRule, 'dayOfMonth'>, mk: string): ISODate {
  const [y, m] = mk.split('-').map(Number)
  const d = Math.min(Math.max(1, rule.dayOfMonth), daysInMonth(y, m))
  return `${mk}-${String(d).padStart(2, '0')}`
}

/** Fechas pendientes de una regla hasta hoy (incluido). */
export function dueDates(rule: RecurringRule, today: ISODate): { key: string; date: ISODate }[] {
  const out: { key: string; date: ISODate }[] = []
  if (!rule.active) return out
  const limit = rule.endDate && rule.endDate < today ? rule.endDate : today
  for (let mk = monthKey(rule.startDate); mk <= monthKey(limit); mk = nextMonth(mk)) {
    const date = dueDate(rule, mk)
    if (date < rule.startDate || date > limit) continue
    out.push({ key: `${rule.id}:${mk}`, date })
  }
  return out
}

/**
 * Registra los movimientos recurrentes que ya tocaban y faltan. Es idempotente: correrla dos veces
 * no duplica nada. Si borraste uno generado, no lo vuelve a crear.
 */
export async function generateRecurring(today: ISODate, db: ArrondiDB = defaultDb): Promise<number> {
  return db.transaction('rw', [db.recurring, db.transactions, db.settings], async () => {
    const rules = await db.recurring.toArray()
    const skips = new Set(((await db.settings.get(SKIPS))?.value as string[] | undefined) ?? [])
    let created = 0
    for (const rule of rules) {
      for (const { key, date } of dueDates(rule, today)) {
        if (skips.has(key)) continue
        if ((await db.transactions.where('recurringKey').equals(key).count()) > 0) continue
        const t = buildTx({
          kind: rule.kind, amount: rule.amount, currency: rule.currency, categoryId: rule.categoryId,
          note: rule.note, date, paymentMethodId: rule.paymentMethodId, isFixed: rule.isFixed,
        })
        await db.transactions.add({ ...t, id: `rec-${key}`, recurringKey: key, recurringId: rule.id })
        created++
      }
    }
    return created
  })
}

export async function addSkip(key: string, db: ArrondiDB = defaultDb) {
  const cur = ((await db.settings.get(SKIPS))?.value as string[] | undefined) ?? []
  if (!cur.includes(key)) await db.settings.put({ key: SKIPS, value: [...cur, key] })
}

export async function removeSkip(key: string, db: ArrondiDB = defaultDb) {
  const cur = ((await db.settings.get(SKIPS))?.value as string[] | undefined) ?? []
  await db.settings.put({ key: SKIPS, value: cur.filter((k) => k !== key) })
}
