import { DEFAULT_BUDGET, type BudgetConfig, type Ctx } from './budget'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db'
import { formatMoney, type NumberStyle } from './money'
import { todayISO } from './dates'

export function useSetting<T>(key: string, fallback: T): [T, (v: T) => Promise<void>] {
  const row = useLiveQuery(() => db.settings.get(key), [key])
  const value = row === undefined ? fallback : (row.value as T)
  return [value, async (v: T) => void (await db.settings.put({ key, value: v }))]
}

/** Devuelve una función para formatear dinero según el formato elegido en Ajustes. */
export function useMoney() {
  const [style] = useSetting<NumberStyle>('numberStyle', 'mx')
  return (cents: number, cur = 'EUR', opts?: { decimals?: boolean; sign?: boolean }) => formatMoney(cents, cur, style, opts)
}

/** Fecha de hoy según el teléfono; se actualiza sola al pasar la medianoche o al volver a la app. */
export function useToday() {
  const [today, setToday] = useState(() => todayISO())
  useEffect(() => {
    const tick = () => setToday(todayISO())
    const iv = setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(iv)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return today
}

export function useCategories() {
  return useLiveQuery(() => db.categories.orderBy('order').toArray(), []) ?? []
}

export function usePaymentMethods() {
  return useLiveQuery(() => db.paymentMethods.orderBy('order').toArray(), []) ?? []
}

/* ---------- Presupuesto ---------- */

export function useBudget(): [BudgetConfig, (patch: Partial<BudgetConfig>) => Promise<void>] {
  const row = useLiveQuery(() => db.settings.get('budget'), [])
  const cfg: BudgetConfig = { ...DEFAULT_BUDGET, ...((row?.value as Partial<BudgetConfig>) ?? {}) }
  const update = async (patch: Partial<BudgetConfig>) => {
    const cur = { ...DEFAULT_BUDGET, ...(((await db.settings.get('budget'))?.value as Partial<BudgetConfig>) ?? {}) }
    await db.settings.put({ key: 'budget', value: { ...cur, ...patch } })
  }
  return [cfg, update]
}

/** Todo lo que necesitan los cálculos: configuración, movimientos y formas de pago "de alguien más". */
export function useBudgetCtx(): Ctx | undefined {
  const [cfg] = useBudget()
  const tx = useLiveQuery(() => db.transactions.toArray(), [])
  const pms = usePaymentMethods()
  if (!tx) return undefined
  return { cfg, tx, external: new Set(pms.filter((p) => p.external).map((p) => p.id)) }
}
