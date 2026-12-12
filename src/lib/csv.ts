import type { Category, PaymentMethod, Tx } from '../db'

function cell(v: string | number): string {
  const s = String(v)
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const dec = (cents: number) => (cents / 100).toFixed(2)

/** CSV para Excel/Sheets. Montos con punto decimal; el BOM hace que Excel lea bien los acentos. */
export function toCSV(tx: Tx[], cats: Category[], pms: PaymentMethod[]): string {
  const cat = new Map(cats.map((c) => [c.id, c]))
  const pm = new Map(pms.map((p) => [p.id, p.name]))
  const head = ['Fecha', 'Tipo', 'Categoría', 'Nota', 'Monto original', 'Moneda', 'Monto EUR', 'Tasa (1 EUR =)', 'Fecha tasa', 'Fuente tasa', 'Forma de pago', 'Fijo']
  const rows = [...tx]
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((t) => [
      t.date,
      t.kind === 'expense' ? 'Gasto' : 'Ingreso',
      cat.get(t.categoryId)?.name ?? '',
      t.note,
      dec(t.amount),
      t.currency,
      dec(t.eurAmount),
      t.rate,
      t.rateDate,
      t.rateSource,
      t.paymentMethodId ? pm.get(t.paymentMethodId) ?? '' : '',
      t.isFixed ? 'Sí' : 'No',
    ])
  return '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\n')
}
