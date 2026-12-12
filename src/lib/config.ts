// "Importar configuración": un archivo chico (o texto pegado) que AGREGA presupuesto, formas de pago,
// recurrentes y movimientos SIN borrar nada de lo que ya existe. Volver a importarlo no duplica nada.
import { db as defaultDb, type ArrondiDB, type PaymentMethod, type RecurringRule, type Tx } from '../db'
import { DEFAULT_BUDGET, type BudgetConfig } from './budget'

export const CONFIG_APP = 'arrondi-config'

export interface ConfigFile {
  app: typeof CONFIG_APP
  version: 1
  budget?: Partial<BudgetConfig>
  paymentMethods?: { upsert?: PaymentMethod[]; hide?: string[]; default?: string }
  recurring?: RecurringRule[]
  transactions?: Tx[]
}

export class ConfigError extends Error {}

export function parseConfig(text: string): ConfigFile {
  let raw: unknown
  try {
    raw = JSON.parse(text.trim())
  } catch {
    throw new ConfigError('No se pudo leer: asegúrate de copiar el texto completo, desde la primera { hasta la última }.')
  }
  const c = raw as Partial<ConfigFile>
  if (!c || c.app !== CONFIG_APP) throw new ConfigError('Esto no es una configuración de Arrondi.')
  for (const t of c.transactions ?? []) {
    if (typeof t.id !== 'string' || !Number.isInteger(t.amount) || !Number.isInteger(t.eurAmount)) throw new ConfigError('La configuración tiene movimientos dañados.')
  }
  for (const r of c.recurring ?? []) {
    if (typeof r.id !== 'string' || !Number.isInteger(r.amount)) throw new ConfigError('La configuración tiene recurrentes dañados.')
  }
  return c as ConfigFile
}

export interface ConfigSummary {
  lines: string[]
}

export function summarizeConfig(c: ConfigFile, money: (c: number) => string): ConfigSummary {
  const lines: string[] = []
  if (c.budget?.monthlyVariable) lines.push(`Presupuesto del día a día: ${money(c.budget.monthlyVariable)} al mes`)
  if (c.budget?.semesterTotal) lines.push(`Presupuesto del semestre: ${money(c.budget.semesterTotal)}`)
  if (c.budget?.start) lines.push(`Llegada: ${c.budget.start} · regreso: ${c.budget.end ?? '—'}`)
  if (c.paymentMethods?.upsert?.length) lines.push(`Formas de pago: ${c.paymentMethods.upsert.map((p) => p.name).join(', ')}`)
  for (const r of c.recurring ?? []) lines.push(`${r.kind === 'income' ? 'Ingreso' : 'Gasto fijo'}: ${r.note} · ${money(r.amount)}`)
  for (const t of c.transactions ?? []) lines.push(`Movimiento: ${t.note} · ${money(t.amount)} (${t.date})`)
  return { lines }
}

export async function applyConfig(c: ConfigFile, db: ArrondiDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.settings, db.paymentMethods, db.recurring, db.transactions], async () => {
    if (c.budget) {
      const cur = { ...DEFAULT_BUDGET, ...(((await db.settings.get('budget'))?.value as Partial<BudgetConfig>) ?? {}) }
      await db.settings.put({ key: 'budget', value: { ...cur, ...c.budget } })
    }
    const pm = c.paymentMethods
    if (pm?.upsert?.length) await db.paymentMethods.bulkPut(pm.upsert)
    for (const id of pm?.hide ?? []) await db.paymentMethods.update(id, { hidden: true })
    if (pm?.default) await db.settings.put({ key: 'lastPaymentMethodId', value: pm.default })
    if (c.recurring?.length) await db.recurring.bulkPut(c.recurring)
    if (c.transactions?.length) await db.transactions.bulkPut(c.transactions)
  })
}
