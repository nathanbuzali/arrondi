import type { Category, PaymentMethod, Tx } from '../db'
import { useMoney } from '../lib/hooks'

/** Fila de movimiento: emoji en una ficha teñida con el color de su categoría. */
export function TxRow({ t, cat, pm, onClick }: { t: Tx; cat?: Category; pm?: PaymentMethod; onClick: () => void }) {
  const money = useMoney()
  const income = t.kind === 'income'
  const meta = [pm?.name, t.isFixed ? 'fijo' : null].filter(Boolean).join(' · ')
  const tint = cat?.color ?? '#8A8780'
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3.5 px-4 py-3 min-h-[66px] text-left active:bg-[var(--track)] transition-colors">
      <span
        className="h-11 w-11 shrink-0 rounded-[14px] grid place-items-center text-[21px]"
        style={{ background: `color-mix(in srgb, ${tint} 16%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${tint} 22%, transparent)` }}
        aria-hidden
      >
        {cat?.emoji ?? '❓'}
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[16px] font-medium truncate tracking-[-0.015em]">{t.note || cat?.name || 'Sin categoría'}</span>
        <span className="block text-[13px] text-soft truncate mt-0.5">{t.note ? [cat?.name, meta].filter(Boolean).join(' · ') : meta || ' '}</span>
      </span>
      <span className="text-right shrink-0">
        <span className={`block tnum text-[16px] font-semibold tracking-[-0.02em] ${income ? 'text-ok' : ''}`}>{money(t.amount, t.currency, { sign: income })}</span>
        {t.currency !== 'EUR' && <span className="block tnum text-[12px] text-soft">{money(t.eurAmount)}</span>}
      </span>
    </button>
  )
}
