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
