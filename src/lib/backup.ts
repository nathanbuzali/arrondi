// Respaldo: un archivo .json con TODO lo que hay en la app. Restaurarlo deja la app idéntica.
import type { ArrondiDB, Category, PaymentMethod, RecurringRule, Setting, Tx } from '../db'
import { shortDate } from './dates'

export const BACKUP_APP = 'arrondi'
export const BACKUP_VERSION = 2 // v2 agrega los recurrentes

export interface Backup {
  app: typeof BACKUP_APP
  version: number
  exportedAt: string
  data: {
    transactions: Tx[]
    categories: Category[]
    paymentMethods: PaymentMethod[]
    settings: Setting[]
    recurring: RecurringRule[]
  }
}

export async function createBackup(db: ArrondiDB, now = new Date()): Promise<Backup> {
  const [transactions, categories, paymentMethods, settings, recurring] = await Promise.all([
    db.transactions.toArray(),
    db.categories.toArray(),
    db.paymentMethods.toArray(),
    db.settings.toArray(),
    db.recurring.toArray(),
  ])
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    data: { transactions, categories, paymentMethods, settings, recurring },
  }
}

export class BackupError extends Error {}

/** Lee y valida un respaldo. Lanza BackupError con un mensaje en español si algo no cuadra. */
export function parseBackup(text: string): Backup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError('Este archivo no es un respaldo de Arrondi (no se pudo leer).')
  }
  const b = raw as Partial<Backup>
  if (!b || b.app !== BACKUP_APP || !b.data) {
    throw new BackupError('Este archivo no es un respaldo de Arrondi.')
  }
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) {
    throw new BackupError('Este respaldo es de una versión más nueva de la app. Actualiza Arrondi primero.')
  }
  const d = b.data
  if (d.recurring === undefined) d.recurring = [] // respaldos de la versión 1
  for (const k of ['transactions', 'categories', 'paymentMethods', 'settings'] as const) {
    if (!Array.isArray(d[k])) throw new BackupError('El respaldo está incompleto o dañado.')
  }
  for (const t of d.transactions) {
    if (typeof t.id !== 'string' || !Number.isInteger(t.amount) || !Number.isInteger(t.eurAmount) || typeof t.date !== 'string') {
      throw new BackupError('El respaldo tiene movimientos dañados.')
    }
  }
  return b as Backup
}

export interface BackupSummary {
  expenses: number
  incomes: number
  from?: string
  to?: string
  exportedAt: string
}

export function summarizeBackup(b: Backup): BackupSummary {
  const tx = b.data.transactions
  const dates = tx.map((t) => t.date).sort()
  return {
    expenses: tx.filter((t) => t.kind === 'expense').length,
    incomes: tx.filter((t) => t.kind === 'income').length,
    from: dates[0] ? shortDate(dates[0]) : undefined,
    to: dates.length ? shortDate(dates[dates.length - 1]) : undefined,
    exportedAt: b.exportedAt,
  }
}

/** Reemplaza TODO lo actual por el contenido del respaldo, en una sola operación. */
export async function restoreBackup(db: ArrondiDB, b: Backup): Promise<void> {
  await db.transaction('rw', [db.transactions, db.categories, db.paymentMethods, db.settings, db.recurring], async () => {
    await Promise.all([
      db.transactions.clear(),
      db.categories.clear(),
      db.paymentMethods.clear(),
      db.settings.clear(),
      db.recurring.clear(),
    ])
    await db.transactions.bulkAdd(b.data.transactions)
    await db.categories.bulkAdd(b.data.categories)
    await db.paymentMethods.bulkAdd(b.data.paymentMethods)
    await db.settings.bulkAdd(b.data.settings)
    await db.recurring.bulkAdd(b.data.recurring)
  })
}

export function backupFileName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `arrondi-respaldo-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`
}
