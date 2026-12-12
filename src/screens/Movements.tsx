import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Tx } from '../db'
import { monthKey, monthLabel, relativeDay } from '../lib/dates'
import { totals } from '../lib/tx'
import { useCategories, useMoney, usePaymentMethods, useToday } from '../lib/hooks'
import { Chip, Empty, Icon, ScreenHeader } from '../components/ui'
import { TxRow } from '../components/TxRow'

type KindFilter = 'all' | 'expense' | 'income'
type FixedFilter = 'all' | 'fixed' | 'variable'

export function Movements({ onHelp, onEdit, initialCategory }: { onHelp: () => void; onEdit: (t: Tx) => void; initialCategory?: string }) {
  const today = useToday()
  const money = useMoney()
  const cats = useCategories()
  const pms = usePaymentMethods()
  const all = useLiveQuery(() => db.transactions.toArray(), [])

  const [q, setQ] = useState('')
  const [kind, setKind] = useState<KindFilter>('all')
  const [month, setMonth] = useState('all')
  const [cat, setCat] = useState(initialCategory ?? 'all')
  const [pm, setPm] = useState('all')
  const [fixed, setFixed] = useState<FixedFilter>('all')
  const [showFilters, setShowFilters] = useState(false)

  const months = useMemo(() => [...new Set((all ?? []).map((t) => monthKey(t.date)))].sort().reverse(), [all])
  const catOf = (id: string) => cats.find((c) => c.id === id)
  const pmOf = (id?: string) => pms.find((p) => p.id === id)

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return (all ?? [])
      .filter((t) => kind === 'all' || t.kind === kind)
      .filter((t) => month === 'all' || monthKey(t.date) === month)
      .filter((t) => cat === 'all' || t.categoryId === cat)
      .filter((t) => pm === 'all' || t.paymentMethodId === pm)
      .filter((t) => fixed === 'all' || (fixed === 'fixed' ? t.isFixed : !t.isFixed))
      .filter((t) => !needle || `${t.note} ${catOf(t.categoryId)?.name ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
  }, [all, q, kind, month, cat, pm, fixed, cats]) // eslint-disable-line react-hooks/exhaustive-deps

  const groups = useMemo(() => {
    const g = new Map<string, Tx[]>()
    for (const t of filtered) g.set(t.date, [...(g.get(t.date) ?? []), t])
    return [...g.entries()]
  }, [filtered])

  const tot = totals(filtered)
  const activeFilters = [month, cat, pm, fixed].filter((v) => v !== 'all').length
  const sel = 'field h-11 w-full rounded-full px-4 text-[15px]'

  return (
    <div className="pb-36">
      <ScreenHeader title="Movimientos" onHelp={onHelp} />

      <div className="px-6 mt-4">
        <label className="glass flex items-center gap-2.5 h-12 rounded-full px-4 focus-within:ring-4 focus-within:ring-[color-mix(in_srgb,var(--acc)_16%,transparent)]">
          <span className="text-soft"><Icon.search /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en notas y categorías" className="flex-1 bg-transparent outline-none min-w-0" type="search" enterKeyHint="search" />
        </label>
        <div className="flex gap-2 mt-3 overflow-x-auto [scrollbar-width:none]">
          <Chip active={kind === 'all'} onClick={() => setKind('all')}>Todo</Chip>
          <Chip active={kind === 'expense'} onClick={() => setKind('expense')}>Gastos</Chip>
          <Chip active={kind === 'income'} onClick={() => setKind('income')}>Ingresos</Chip>
          <Chip active={showFilters || activeFilters > 0} onClick={() => setShowFilters((s) => !s)}>
            Filtros{activeFilters ? ` · ${activeFilters}` : ''}
          </Chip>
        </div>
        {showFilters && (
          <div className="grid grid-cols-2 gap-2 mt-3 anim-fade">
            <select aria-label="Mes" value={month} onChange={(e) => setMonth(e.target.value)} className={sel}>
              <option value="all">Todos los meses</option>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
            <select aria-label="Categoría" value={cat} onChange={(e) => setCat(e.target.value)} className={sel}>
              <option value="all">Todas las categorías</option>
              {cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
            </select>
            <select aria-label="Forma de pago" value={pm} onChange={(e) => setPm(e.target.value)} className={sel}>
              <option value="all">Toda forma de pago</option>
              {pms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <select aria-label="Fijos o variables" value={fixed} onChange={(e) => setFixed(e.target.value as FixedFilter)} className={sel}>
              <option value="all">Fijos y variables</option>
              <option value="fixed">Solo fijos</option>
              <option value="variable">Solo variables</option>
            </select>
            {activeFilters > 0 && (
              <button className="col-span-2 h-11 text-[15px] text-acc" onClick={() => { setMonth('all'); setCat('all'); setPm('all'); setFixed('all') }}>
                Quitar filtros
              </button>
            )}
          </div>
        )}
      </div>

      {filtered.length > 0 && (
        <div className="mx-6 mt-7 flex justify-between items-end">
          <div>
            <p className="label-up">Total gastado</p>
            <p className="display tnum text-[44px] leading-none mt-2">{money(tot.expense)}</p>
          </div>
          <div className="text-right pb-1">
            <p className="text-[13px] text-soft">{tot.count} {tot.count === 1 ? 'movimiento' : 'movimientos'}</p>
            {tot.income > 0 && <p className="tnum text-[14px] font-semibold text-ok mt-0.5">+{money(tot.income)}</p>}
          </div>
        </div>
      )}

      {all !== undefined && filtered.length === 0 && (
        all.length === 0
          ? <Empty emoji="🧾" title="Aún no hay movimientos" text="Toca el + de abajo para registrar tu primer gasto o ingreso." />
          : <Empty emoji="🔍" title="Nada coincide" text="Prueba con otra palabra o quita los filtros." />
      )}

      <div className="px-4">
        {groups.map(([date, list]) => {
          const dayExp = list.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.eurAmount, 0)
          return (
            <section key={date} className="mt-6">
              <div className="flex justify-between items-baseline px-2 pb-2.5">
                <h3 className="serif text-[22px] leading-none first-letter:uppercase">{relativeDay(date, today)}</h3>
                {dayExp > 0 && <span className="tnum text-[13px] text-soft">{money(dayExp)}</span>}
              </div>
              <div className="glass rounded-[24px] rows overflow-hidden">
                {list.map((t) => <TxRow key={t.id} t={t} cat={catOf(t.categoryId)} pm={pmOf(t.paymentMethodId)} onClick={() => onEdit(t)} />)}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
