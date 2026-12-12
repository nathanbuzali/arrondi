import type { Category, PaymentMethod, Tx } from '../db'
import { useMoney } from '../lib/hooks'

export function TxRow({ t, cat, pm, onClick }: { t: Tx; cat?: Category; pm?: PaymentMethod; onClick: () => void }) {
  const money = useMoney()
  const income = t.kind === 'income'
  const meta = [pm?.name, t.isFixed ? 'fijo' : null].filter(Boolean).join(' · ')
  return (
    <button onClick={onClick} className="w-full flex items-center gap-3 py-3 min-h-[60px] text-left active:bg-line/40 border-b border-line">
      <span className="w-7 text-center text-[20px] shrink-0" aria-hidden>{cat?.emoji ?? '❓'}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[16px] truncate">{t.note || cat?.name || 'Sin categoría'}</span>
        <span className="block text-[13px] text-soft truncate">{t.note ? [cat?.name, meta].filter(Boolean).join(' · ') : meta || ' '}</span>
      </span>
      <span className="text-right shrink-0">
        <span className={`block tnum text-[16px] ${income ? 'text-ok' : ''}`}>{money(t.amount, t.currency, { sign: income })}</span>
        {t.currency !== 'EUR' && <span className="block tnum text-[12px] text-soft">{money(t.eurAmount)}</span>}
      </span>
    </button>
  )
}
