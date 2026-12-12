// Reglas de dinero de Arrondi.
// 1) Todo monto se guarda como ENTERO en céntimos (unidad mínima). Nunca decimales flotantes.
// 2) Redondeo bancario ("half to even"): cuando algo cae exactamente en medio céntimo,
//    se redondea al número par más cercano. Ej.: 0.5 → 0, 1.5 → 2, 2.5 → 2.
//    Evita que los redondeos se inclinen siempre hacia arriba cuando se suman muchos gastos.

export type Currency = 'EUR' | 'MXN' | 'CHF' | 'GBP' | 'DKK' | 'NOK' | 'SEK' | 'USD'

export const CURRENCIES: { code: Currency; symbol: string; name: string }[] = [
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'MXN', symbol: '$', name: 'Peso mexicano' },
  { code: 'CHF', symbol: 'CHF', name: 'Franco suizo' },
  { code: 'GBP', symbol: '£', name: 'Libra esterlina' },
  { code: 'DKK', symbol: 'kr', name: 'Corona danesa' },
  { code: 'NOK', symbol: 'kr', name: 'Corona noruega' },
  { code: 'SEK', symbol: 'kr', name: 'Corona sueca' },
  { code: 'USD', symbol: 'US$', name: 'Dólar' },
]

/** Redondeo bancario de un número real a entero. */
export function roundHalfEven(x: number): number {
  const r = Math.round(x)
  // Math.round sube los .5; si estábamos exactamente en .5 y quedó impar, bajamos uno.
  const diff = Math.abs(x % 1)
  if (Math.abs(diff - 0.5) < 1e-9) {
    const floor = Math.floor(x)
    return floor % 2 === 0 ? floor : floor + 1
  }
  return r
}

/**
 * Convierte lo que escribe el usuario ("4,50", "4.5", "1.234,50", "1,234.50", "12") a céntimos.
 * Devuelve null si no es un número válido o es negativo.
 */
export function parseAmount(input: string): number | null {
  const s = input.trim().replace(/[\s  €$]/g, '')
  if (!s) return null
  const hasComma = s.includes(',')
  const hasDot = s.includes('.')
  let intPart = s
  let decPart = ''
  if (hasComma && hasDot) {
    // "1.234,50" o "1,234.50": el último separador es el decimal; el otro agrupa miles.
    const sepIdx = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'))
    intPart = s.slice(0, sepIdx)
    decPart = s.slice(sepIdx + 1)
  } else if (hasComma || hasDot) {
    const sep = hasComma ? ',' : '.'
    const parts = s.split(sep)
    const after = parts[parts.length - 1]
    // Un solo separador seguido de exactamente 3 cifras ("1,234") o varios separadores
    // ("1.234.567") = miles. En cualquier otro caso es el decimal ("4,5", "4.50").
    if (parts.length > 2 || after.length === 3) {
      intPart = parts.join('')
    } else {
      intPart = parts.slice(0, -1).join('')
      decPart = after
    }
  }
  intPart = intPart.replace(/[.,]/g, '')
  if (!/^\d*$/.test(intPart) || !/^\d*$/.test(decPart)) return null
  if (decPart.length > 2) {
    // Más de 2 decimales: redondeo bancario al céntimo.
    const exact = Number(`${intPart || '0'}.${decPart}`) * 100
    return roundHalfEven(exact)
  }
  const cents = Number(intPart || '0') * 100 + Number((decPart + '00').slice(0, 2))
  return Number.isFinite(cents) ? cents : null
}

export type NumberStyle = 'mx' | 'eu'

const SYMBOL: Record<string, string> = Object.fromEntries(CURRENCIES.map((c) => [c.code, c.symbol]))

/** Formatea céntimos: estilo mexicano "€1,234.50" o europeo "1 234,50 €". */
export function formatMoney(
  cents: number,
  currency: string = 'EUR',
  style: NumberStyle = 'mx',
  opts: { decimals?: boolean; sign?: boolean } = {},
): string {
  const { decimals = true, sign = false } = opts
  const neg = cents < 0
  const abs = Math.abs(cents)
  const units = Math.floor(abs / 100)
  const dec = String(abs % 100).padStart(2, '0')
  const group = style === 'mx' ? ',' : ' '
  const decSep = style === 'mx' ? '.' : ','
  const intStr = String(units).replace(/\B(?=(\d{3})+(?!\d))/g, group)
  const num = decimals ? `${intStr}${decSep}${dec}` : intStr
  const sym = SYMBOL[currency] ?? currency
  const prefix = neg ? '−' : sign ? '+' : ''
  if (style === 'eu') return `${prefix}${num} ${sym}`
  const symFirst = sym.length > 1 && !['US$'].includes(sym) ? `${sym} ` : sym
  return `${prefix}${symFirst}${num}`
}

/**
 * Convierte céntimos de una moneda a EUR con una tasa "1 EUR = rate MONEDA".
 * Ej.: 10.00 GBP con tasa 0.85 → 11.76 EUR (redondeo bancario).
 */
export function toEurCents(cents: number, ratePerEur: number): number {
  if (ratePerEur <= 0) throw new Error('Tasa inválida')
  return roundHalfEven(cents / ratePerEur)
}

/** Convierte céntimos en EUR a otra moneda con tasa "1 EUR = rate MONEDA". */
export function fromEurCents(eurCents: number, ratePerEur: number): number {
  return roundHalfEven(eurCents * ratePerEur)
}
