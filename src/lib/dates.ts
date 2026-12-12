// Fechas: guardamos los días como texto "AAAA-MM-DD" (fecha local del lugar donde estás),
// así un gasto del 3 de enero siempre es del 3 de enero, sin líos de husos horarios.

export const APP_TZ = 'Europe/Paris'

export type ISODate = string // "2027-01-15"

/** Fecha de hoy (AAAA-MM-DD) en la zona horaria dada; por defecto, la del teléfono. */
export function todayISO(tz?: string, now: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
  return parts // en-CA ya da "AAAA-MM-DD"
}

export function addDays(d: ISODate, n: number): ISODate {
  const [y, m, day] = d.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, day + n))
  return dt.toISOString().slice(0, 10)
}

export function monthKey(d: ISODate): string {
  return d.slice(0, 7)
}

export function daysInMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate()
}

const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
export const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** "Viernes 15 de enero" (y el año si no es el actual). */
export function longDay(d: ISODate, today?: ISODate): string {
  const [y, m, day] = d.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay()
  const base = `${cap(DOW[dow])} ${day} de ${MONTHS[m - 1]}`
  if (today && today.slice(0, 4) !== d.slice(0, 4)) return `${base} de ${y}`
  return base
}

/** "Hoy", "Ayer" o "Viernes 15 de enero". */
export function relativeDay(d: ISODate, today: ISODate): string {
  if (d === today) return 'Hoy'
  if (d === addDays(today, -1)) return 'Ayer'
  return longDay(d, today)
}

export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return `${cap(MONTHS[m - 1])} ${y}`
}

/** "15/01/27" corto para respaldos. */
export function shortDate(d: ISODate): string {
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y.slice(2)}`
}
