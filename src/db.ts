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

  constructor(name = 'arrondi') {
    super(name)
    this.version(1).stores({
      transactions: 'id, date, kind, categoryId, paymentMethodId, tripId, createdAt',
      categories: 'id, kind, order',
      paymentMethods: 'id, order',
      settings: 'key',
    })
  }
}

export const db = new ArrondiDB()

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}
