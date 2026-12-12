// Base de datos local (IndexedDB vía Dexie). Todo vive SOLO en este teléfono.
import Dexie, { type EntityTable } from 'dexie'
import type { Currency } from './lib/money'
import type { ISODate } from './lib/dates'

export type TxKind = 'expense' | 'income'
export type RateSource = 'base' | 'api' | 'cache' | 'manual'

export interface Tx {
  id: string
  kind: TxKind
  /** Monto original en céntimos de `currency`. */
  amount: number
  currency: Currency
  /** Monto convertido a EUR en céntimos (se congela al guardar). */
  eurAmount: number
  /** Tasa usada: 1 EUR = rate `currency`. Para EUR es 1. */
  rate: number
  rateDate: ISODate
  rateSource: RateSource
  categoryId: string
  note: string
  date: ISODate
  paymentMethodId?: string
  tripId?: string
  isFixed: boolean
  /** Si lo generó un gasto/ingreso recurrente: "<idRegla>:<AAAA-MM>". */
  recurringKey?: string
  recurringId?: string
  createdAt: number
  updatedAt: number
}

export interface Category {
  id: string
  kind: TxKind
  name: string
  emoji: string
  color: string
  order: number
  hidden: boolean
}

export interface PaymentMethod {
  id: string
  name: string
  order: number
  hidden: boolean
  /** true = lo paga alguien más (ej. tus papás): no sale de tu dinero ni de tu presupuesto. */
  external?: boolean
}

/** Gasto o ingreso que se repite cada mes y se registra solo. */
export interface RecurringRule {
  id: string
  kind: TxKind
  amount: number
  currency: Currency
  categoryId: string
  note: string
  /** Día del mes (1–31). Si el mes es más corto, se usa su último día. */
  dayOfMonth: number
  paymentMethodId?: string
  isFixed: boolean
  startDate: ISODate
  endDate?: ISODate
  active: boolean
}

export interface Setting {
  key: string
  value: unknown
}

export class ArrondiDB extends Dexie {
  transactions!: EntityTable<Tx, 'id'>
  categories!: EntityTable<Category, 'id'>
  paymentMethods!: EntityTable<PaymentMethod, 'id'>
  settings!: EntityTable<Setting, 'key'>
  recurring!: EntityTable<RecurringRule, 'id'>

  constructor(name = 'arrondi') {
    super(name)
    this.version(1).stores({
      transactions: 'id, date, kind, categoryId, paymentMethodId, tripId, createdAt',
      categories: 'id, kind, order',
      paymentMethods: 'id, order',
      settings: 'key',
    })
    // v2 (Fase 2): reglas recurrentes y marca de qué movimiento generó cada regla.
    this.version(2).stores({
      transactions: 'id, date, kind, categoryId, paymentMethodId, tripId, createdAt, recurringKey',
      recurring: 'id',
    })
  }
}

export const db = new ArrondiDB()

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}
