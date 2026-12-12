import { db as defaultDb, uid, type ArrondiDB, type Tx, type TxKind } from '../db'
import type { Currency } from './money'
import type { ISODate } from './dates'
import { EXCHANGE_START } from './seed'
import { addSkip, removeSkip } from './recurring'

export interface TxInput {
  kind: TxKind
  amount: number
  currency: Currency
  categoryId: string
  note?: string
  date: ISODate
  paymentMethodId?: string
  tripId?: string
  isFixed?: boolean
}

/** Construye un movimiento listo para guardar. En Fase 1 solo EUR (tasa 1). */
export function buildTx(input: TxInput, now = Date.now()): Tx {
  if (!Number.isInteger(input.amount) || input.amount <= 0) throw new Error('El monto debe ser mayor a cero')
  if (input.currency !== 'EUR') throw new Error('Por ahora solo euros (la multimoneda llega en la Fase 3)')
  return {
    id: uid(),
    kind: input.kind,
    amount: input.amount,
    currency: input.currency,
    eurAmount: input.amount,
    rate: 1,
    rateDate: input.date,
    rateSource: 'base',
    categoryId: input.categoryId,
    note: (input.note ?? '').trim(),
    date: input.date,
    paymentMethodId: input.paymentMethodId,
    tripId: input.tripId,
    isFixed: !!input.isFixed,
    createdAt: now,
    updatedAt: now,
  }
}

export async function addTx(input: TxInput, db: ArrondiDB = defaultDb): Promise<Tx> {
  const tx = buildTx(input)
  await db.transactions.add(tx)
  if (tx.paymentMethodId) await db.settings.put({ key: 'lastPaymentMethodId', value: tx.paymentMethodId })
  return tx
}

export async function updateTx(id: string, input: TxInput, db: ArrondiDB = defaultDb): Promise<{ before: Tx; after: Tx }> {
  const before = await db.transactions.get(id)
  if (!before) throw new Error('Ese movimiento ya no existe')
  const fresh = buildTx(input)
  const after: Tx = {
    ...fresh, id, createdAt: before.createdAt, updatedAt: Date.now(),
    recurringKey: before.recurringKey, recurringId: before.recurringId,
  }
  await db.transactions.put(after)
  return { before, after }
}

/** Borra y devuelve el movimiento borrado para poder deshacer. */
export async function deleteTx(id: string, db: ArrondiDB = defaultDb): Promise<Tx | undefined> {
  const t = await db.transactions.get(id)
  if (t) {
    await db.transactions.delete(id)
    // Si lo generó un recurrente, recordamos que lo borraste para no volver a crearlo.
    if (t.recurringKey) await addSkip(t.recurringKey, db)
  }
  return t
}

/** Deshacer: vuelve a poner el movimiento exactamente como estaba. */
export async function restoreTx(t: Tx, db: ArrondiDB = defaultDb): Promise<void> {
  await db.transactions.put(t)
  if (t.recurringKey) await removeSkip(t.recurringKey, db)
}

/** "Repetir": mismo gasto, fecha nueva (hoy por defecto). */
export async function repeatTx(t: Tx, date: ISODate, db: ArrondiDB = defaultDb): Promise<Tx> {
  return addTx(
    {
      // (la copia ya no es "recurrente": es un gasto normal)
      kind: t.kind, amount: t.amount, currency: t.currency, categoryId: t.categoryId, note: t.note,
      date, paymentMethodId: t.paymentMethodId, tripId: t.tripId, isFixed: t.isFixed,
    },
    db,
  )
}

export const isBeforeParis = (t: Pick<Tx, 'date'>, start: string = EXCHANGE_START) => t.date < start

export interface Totals {
  expense: number
  income: number
  count: number
}

/** Suma en EUR (céntimos) de gastos e ingresos. */
export function totals(list: Tx[]): Totals {
  let expense = 0
  let income = 0
  for (const t of list) {
    if (t.kind === 'expense') expense += t.eurAmount
    else income += t.eurAmount
  }
  return { expense, income, count: list.length }
}

/** Categorías ordenadas por uso (las más usadas primero); empate → orden configurado. */
export function rankCategoriesByUse<T extends { id: string; order: number }>(cats: T[], tx: Pick<Tx, 'categoryId'>[]): T[] {
  const count = new Map<string, number>()
  for (const t of tx) count.set(t.categoryId, (count.get(t.categoryId) ?? 0) + 1)
  return [...cats].sort((a, b) => (count.get(b.id) ?? 0) - (count.get(a.id) ?? 0) || a.order - b.order)
}
