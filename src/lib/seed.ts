import type { ArrondiDB, Category, PaymentMethod } from '../db'

/** Fechas por defecto del intercambio (editables en Presupuesto). Lo anterior a la llegada cuenta como "Antes de París". */
export const EXCHANGE_START = '2027-01-02'
export const EXCHANGE_END = '2027-05-15'

const EXPENSE_CATEGORIES: [string, string, string, string][] = [
  ['rent', '🏠', 'Renta y depa', '#8C6A4F'],
  ['groceries', '🛒', 'Súper', '#3F7D58'],
  ['cafe', '☕', 'Cafés y panaderías', '#A0703C'],
  ['restaurants', '🍽️', 'Restaurantes', '#C0563B'],
  ['nightlife', '🍸', 'Salidas y noche', '#8E4FA0'],
  ['transport', '🚇', 'Transporte en París', '#2F6DB5'],
  ['flights', '✈️', 'Vuelos y trenes', '#3A8FA8'],
  ['lodging', '🛏️', 'Hospedaje en viajes', '#5C6BC0'],
  ['school', '🎨', 'Escuela y materiales', '#D08A2E'],
  ['culture', '🏛️', 'Museos, arquitectura y cultura', '#6D6A3F'],
  ['shopping', '🛍️', 'Ropa y compras', '#C2477A'],
  ['phone', '📱', 'Teléfono e internet', '#4E7F8C'],
  ['health', '💊', 'Salud y farmacia', '#3E9A8B'],
  ['paperwork', '📄', 'Trámites', '#7A7A7A'],
  ['gifts', '🎁', 'Regalos', '#B85B5B'],
  ['other', '❓', 'Otros', '#8A8780'],
]

const INCOME_CATEGORIES: [string, string, string, string][] = [
  ['in-parents', '💸', 'Depósito de mis papás', '#1F3BD6'],
  ['in-savings', '🐷', 'Ahorros', '#3F7D58'],
  ['in-refund', '↩️', 'Reembolso', '#6D6A3F'],
  ['in-other', '✨', 'Otro ingreso', '#8A8780'],
]

const PAYMENT_METHODS = ['Débito (México)', 'Crédito', 'Revolut/Wise', 'Efectivo']

export function defaultCategories(): Category[] {
  return [
    ...EXPENSE_CATEGORIES.map(([id, emoji, name, color], i) => ({
      id, emoji, name, color, order: i, hidden: false, kind: 'expense' as const,
    })),
    ...INCOME_CATEGORIES.map(([id, emoji, name, color], i) => ({
      id, emoji, name, color, order: i, hidden: false, kind: 'income' as const,
    })),
  ]
}

export function defaultPaymentMethods(): PaymentMethod[] {
  return PAYMENT_METHODS.map((name, i) => ({ id: `pm-${i + 1}`, name, order: i, hidden: false }))
}

/** Precarga categorías y formas de pago la primera vez (no toca nada si ya existen). */
export async function seedIfEmpty(db: ArrondiDB): Promise<void> {
  await db.transaction('rw', db.categories, db.paymentMethods, db.settings, async () => {
    const seeded = await db.settings.get('seeded')
    if (seeded) return
    if ((await db.categories.count()) === 0) await db.categories.bulkAdd(defaultCategories())
    if ((await db.paymentMethods.count()) === 0) await db.paymentMethods.bulkAdd(defaultPaymentMethods())
    await db.settings.put({ key: 'seeded', value: true })
  })
}
