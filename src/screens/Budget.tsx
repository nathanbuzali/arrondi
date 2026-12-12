import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, uid, type RecurringRule, type TxKind } from '../db'
import { formatMoney, parseAmount } from '../lib/money'
import { monthKey, MONTHS, shortDate } from '../lib/dates'
import { categorySpent, cushion, leftover, monthBase, monthPeriod } from '../lib/budget'
import { generateRecurring } from '../lib/recurring'
import { useBudget, useBudgetCtx, useCategories, useMoney, usePaymentMethods, useSetting, useToday } from '../lib/hooks'
import type { NumberStyle } from '../lib/money'
import { Group, Icon, Row, ScreenHeader, Sheet, useToast } from '../components/ui'

const monthName = (mk: string) => MONTHS[Number(mk.slice(5)) - 1]

/** Campo de dinero: escribes "1200" o "1.200,50"; se guarda en céntimos al salir del campo. */
function MoneyField({ label, value, onSave, hint, placeholder }: { label: string; value: number; onSave: (c: number) => void; hint?: string; placeholder?: string }) {
  const [style] = useSetting<NumberStyle>('numberStyle', 'mx')
  const show = (c: number) => (c ? formatMoney(c, 'EUR', style).replace(/[€\s ]/g, '') : '')
  const [text, setText] = useState(show(value))
  useEffect(() => setText(show(value)), [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <label className="block px-4 py-3">
      <span className="text-[15px]">{label}</span>
      {hint && <span className="block text-[13px] text-soft">{hint}</span>}
      <span className="mt-2 flex items-center h-12 rounded-xl border border-line bg-bg px-3 focus-within:border-acc">
        <span className="text-soft mr-1">€</span>
        <input
          inputMode="decimal"
          value={text}
          placeholder={placeholder ?? '0'}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const c = text.trim() ? parseAmount(text) : 0
            if (c === null) return setText(show(value))
            if (c !== value) onSave(c)
          }}
          enterKeyHint="done"
          className="flex-1 min-w-0 bg-transparent outline-none tnum"
        />
      </span>
    </label>
  )
}

export function BudgetPage({ onBack, onHelp }: { onBack: () => void; onHelp?: () => void }) {
  const today = useToday()
  const money = useMoney()
  const toast = useToast()
  const [cfg, setCfg] = useBudget()
  const ctx = useBudgetCtx()
  const cats = useCategories().filter((c) => c.kind === 'expense' && !c.hidden)
  // Ingresos primero; luego por fecha de inicio.
  const rules = (useLiveQuery(() => db.recurring.toArray(), []) ?? []).sort(
    (a, b) => (a.kind === b.kind ? 0 : a.kind === 'income' ? -1 : 1) || a.startDate.localeCompare(b.startDate) || a.dayOfMonth - b.dayOfMonth,
  )
  const [editing, setEditing] = useState<RecurringRule | null>(null)
  const [catOpen, setCatOpen] = useState(false)

  const jan = monthPeriod(monthKey(cfg.start), cfg)
  const last = monthPeriod(monthKey(cfg.end), cfg)
  const mk = monthKey(today)
  const spentByCat = ctx ? categorySpent(mk, ctx) : new Map<string, number>()
  const decided = Object.entries(cfg.carry).sort(([a], [b]) => a.localeCompare(b))

  return (
    <div className="pb-36">
      <ScreenHeader title="Presupuesto" subtitle="Lo que alimenta tu “Disponible hoy”" onBack={onBack} onHelp={onHelp} />

      <Group title="Cuánto puedes gastar">
        <MoneyField
          label="Al mes, en el día a día"
          hint="Comida, cafés, salidas, compras, transporte suelto. Sin renta ni gastos fijos."
          value={cfg.monthlyVariable}
          onSave={(c) => setCfg({ monthlyVariable: c }).then(() => toast('Presupuesto mensual guardado ✓'))}
          placeholder="1,000"
        />
        <MoneyField
          label="Total del semestre"
          hint="Todo lo que sale de tu dinero en el intercambio: día a día, fijos y viajes."
          value={cfg.semesterTotal}
          onSave={(c) => setCfg({ semesterTotal: c }).then(() => toast('Total del semestre guardado ✓'))}
        />
      </Group>

      {cfg.monthlyVariable > 0 && jan && last && (
        <Group title="Meses incompletos" foot={`Llegas el ${shortDate(cfg.start)} y te vas el ${shortDate(cfg.end)}, así que esos meses reciben solo la parte de los días que estás: presupuesto mensual × días que estás ÷ días del mes.`}>
          <Row>
            <span><span className="capitalize">{monthName(jan.month)}</span> <span className="text-soft text-[13px]">· {jan.days} de {jan.monthDays} días</span></span>
            <span className="tnum">{money(monthBase(jan.month, cfg))}</span>
          </Row>
          <Row>
            <span><span className="capitalize">{monthName(last.month)}</span> <span className="text-soft text-[13px]">· {last.days} de {last.monthDays} días</span></span>
            <span className="tnum">{money(monthBase(last.month, cfg))}</span>
          </Row>
        </Group>
      )}

      <Group title="Gastos fijos e ingresos que se repiten" foot="Se registran solos el día que toca. Los fijos no cuentan contra tu “Disponible hoy” (ya sabes que vienen), pero sí contra el total del semestre si salen de tu dinero.">
        {rules.length === 0 && <div className="px-4 py-4 text-[15px] text-soft">Aún no hay ninguno. Ej.: Navigo mensual, plan de Holafly, depósito de tus papás.</div>}
        {rules.map((r) => (
          <button key={r.id} onClick={() => setEditing(r)} className={`w-full flex items-center gap-3 px-4 py-3 min-h-[60px] text-left active:bg-line/40 ${r.active ? '' : 'opacity-45'}`}>
            <span className="flex-1 min-w-0">
              <span className="block truncate">{r.note || 'Sin nombre'}</span>
              <span className="block text-[13px] text-soft">
                {r.startDate === r.endDate ? `Una vez · ${shortDate(r.startDate)}` : `Cada mes, día ${r.dayOfMonth}`}{r.active ? '' : ' · en pausa'}
              </span>
            </span>
            <span className={`tnum ${r.kind === 'income' ? 'text-ok' : ''}`}>{money(r.amount, 'EUR', { sign: r.kind === 'income' })}</span>
            <span className="text-soft"><Icon.chevron /></span>
          </button>
        ))}
        <button
          onClick={() => setEditing({ id: '', kind: 'expense', amount: 0, currency: 'EUR', categoryId: 'transport', note: '', dayOfMonth: 1, isFixed: true, startDate: today > cfg.start ? today : cfg.start, endDate: cfg.end, active: true })}
          className="w-full min-h-[52px] px-4 text-left text-acc text-[16px]"
        >
          + Agregar fijo o ingreso
        </button>
      </Group>

      <Group title="Por categoría (opcional)" foot="Ponle tope a las categorías que quieras vigilar. Cuenta todo lo que sale de tu dinero en ese mes.">
        {cats.filter((c) => cfg.categoryBudgets[c.id]).map((c) => {
          const lim = cfg.categoryBudgets[c.id]
          const spent = spentByCat.get(c.id) ?? 0
          return (
            <div key={c.id} className="px-4 py-3">
              <div className="flex justify-between text-[15px]"><span>{c.emoji} {c.name}</span><span className="tnum">{money(spent, 'EUR', { decimals: false })} <span className="text-soft text-[13px]">de {money(lim, 'EUR', { decimals: false })}</span></span></div>
              <div className="relative h-1.5 rounded-full bg-line mt-2"><div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (spent / lim) * 100)}%`, background: spent > lim ? 'var(--bad)' : 'var(--acc)' }} /></div>
            </div>
          )
        })}
        <Row onClick={() => setCatOpen(true)}>{Object.keys(cfg.categoryBudgets).length ? 'Editar topes por categoría' : 'Poner topes por categoría'}</Row>
      </Group>

      <Group title="Lo que sobra cada mes" foot="Al empezar cada mes, si te sobró, la app te pregunta si lo pasas al siguiente mes o lo guardas en tu colchón.">
        {ctx && (
          <Row><span>Colchón del semestre</span><span className="tnum">{money(cushion(ctx))}</span></Row>
        )}
        {decided.map(([m, choice]) => (
          <Row key={m}>
            <span><span className="capitalize">{monthName(m)}</span> <span className="text-soft text-[13px]">· sobraron {ctx ? money(Math.max(0, leftover(m, ctx))) : ''}</span></span>
            <button className="h-11 px-2 text-[14px] text-acc" onClick={() => setCfg({ carry: { ...cfg.carry, [m]: choice === 'next' ? 'cushion' : 'next' } })}>
              {choice === 'next' ? `→ ${monthName(nextOf(m))}` : '→ colchón'}
            </button>
          </Row>
        ))}
        {decided.length === 0 && <div className="px-4 py-4 text-[15px] text-soft">Todavía no termina ningún mes.</div>}
      </Group>

      <Group title="Fechas del intercambio">
        <Row>
          <span>Llegada a París</span>
          <input type="date" value={cfg.start} onChange={(e) => e.target.value && setCfg({ start: e.target.value })} className="h-11 bg-transparent text-right text-soft" aria-label="Fecha de llegada" />
        </Row>
        <Row>
          <span>Regreso</span>
          <input type="date" value={cfg.end} onChange={(e) => e.target.value && setCfg({ end: e.target.value })} className="h-11 bg-transparent text-right text-soft" aria-label="Fecha de regreso" />
        </Row>
        <label className="flex items-center justify-between gap-4 px-4 py-3 min-h-[52px]">
          <span>
            <span className="block">“Antes de París” cuenta en el semestre</span>
            <span className="block text-[13px] text-soft">Solo lo que pagaste con tu dinero</span>
          </span>
          <input type="checkbox" checked={cfg.includePreParis} onChange={(e) => setCfg({ includePreParis: e.target.checked })} className="h-6 w-6 accent-[var(--acc)]" />
        </label>
      </Group>

      {editing && <RecurringEditor rule={editing} onClose={() => setEditing(null)} onSaved={async () => { const n = await generateRecurring(today); setEditing(null); toast(n ? `Guardado · se registraron ${n} ${n === 1 ? 'movimiento' : 'movimientos'} que ya tocaban` : 'Guardado ✓') }} />}
      <Sheet open={catOpen} onClose={() => setCatOpen(false)} label="Topes por categoría">
        <div className="overflow-y-auto pb-6">
          <h2 className="px-6 pt-4 text-[22px] font-semibold">Topes por categoría</h2>
          <p className="px-6 text-[14px] text-soft mt-1">Déjalo vacío para no poner tope.</p>
          <div className="mx-4 mt-3 rounded-2xl border border-line bg-card divide-y divide-line">
            {cats.map((c) => (
              <MoneyField key={c.id} label={`${c.emoji} ${c.name}`} value={cfg.categoryBudgets[c.id] ?? 0} placeholder="sin tope"
                onSave={(v) => {
                  const next = { ...cfg.categoryBudgets }
                  if (v) next[c.id] = v
                  else delete next[c.id]
                  setCfg({ categoryBudgets: next })
                }} />
            ))}
          </div>
        </div>
      </Sheet>
    </div>
  )
}

function nextOf(mk: string) {
  const [y, m] = mk.split('-').map(Number)
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
}

function RecurringEditor({ rule, onClose, onSaved }: { rule: RecurringRule; onClose: () => void; onSaved: () => void }) {
  const allCats = useCategories()
  const pms = usePaymentMethods().filter((p) => !p.hidden)
  const [r, setR] = useState<RecurringRule>(rule)
  const [amountText, setAmountText] = useState(rule.amount ? String(rule.amount / 100).replace('.', ',') : '')
  const [once, setOnce] = useState(!!rule.endDate && rule.startDate === rule.endDate)
  const cats = allCats.filter((c) => c.kind === r.kind && !c.hidden)
  const amount = parseAmount(amountText) ?? 0
  const set = (p: Partial<RecurringRule>) => setR((x) => ({ ...x, ...p }))
  const field = 'mt-1.5 w-full h-12 rounded-xl border border-line bg-card px-3 outline-none focus:border-acc'

  const save = async () => {
    if (!amount || !r.note.trim()) return
    const final: RecurringRule = { ...r, id: r.id || uid(), amount, note: r.note.trim(), isFixed: r.kind === 'expense', endDate: once ? r.startDate : r.endDate || undefined }
    if (once) final.dayOfMonth = Number(r.startDate.slice(8))
    await db.recurring.put(final)
    onSaved()
  }

  return (
    <Sheet open onClose={onClose} label="Gasto fijo o ingreso recurrente">
      <div className="overflow-y-auto px-6 pt-3 pb-8 space-y-4">
        <h2 className="text-[22px] font-semibold">{rule.id ? 'Editar' : 'Nuevo'} {r.kind === 'income' ? 'ingreso' : 'gasto fijo'}</h2>
        <div className="flex rounded-full border border-line p-1 bg-card w-max">
          {(['expense', 'income'] as TxKind[]).map((k) => (
            <button key={k} onClick={() => set({ kind: k, categoryId: k === 'income' ? 'in-parents' : 'transport' })} className={`h-10 px-5 rounded-full text-[15px] ${r.kind === k ? 'bg-ink text-bg' : 'text-soft'}`}>
              {k === 'expense' ? 'Gasto fijo' : 'Ingreso'}
            </button>
          ))}
        </div>
        <label className="block"><span className="label-up">Nombre</span>
          <input className={field} value={r.note} onChange={(e) => set({ note: e.target.value })} placeholder={r.kind === 'income' ? 'Ej. Quincena de mis papás' : 'Ej. Navigo mensual'} />
        </label>
        <label className="block"><span className="label-up">Monto en euros</span>
          <input className={`${field} tnum`} inputMode="decimal" value={amountText} onChange={(e) => setAmountText(e.target.value)} placeholder="0,00" />
        </label>
        <label className="block"><span className="label-up">Categoría</span>
          <select className={field} value={r.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.name}</option>)}
          </select>
        </label>
        <label className="block"><span className="label-up">Forma de pago</span>
          <select className={field} value={r.paymentMethodId ?? ''} onChange={(e) => set({ paymentMethodId: e.target.value || undefined })}>
            <option value="">—</option>
            {pms.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <label className="flex items-center justify-between min-h-[44px]">
          <span>Es un pago único (no se repite)</span>
          <input type="checkbox" checked={once} onChange={(e) => setOnce(e.target.checked)} className="h-6 w-6 accent-[var(--acc)]" />
        </label>
        {once ? (
          <label className="block"><span className="label-up">Fecha</span>
            <input type="date" className={field} value={r.startDate} onChange={(e) => e.target.value && set({ startDate: e.target.value })} />
          </label>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <label className="block"><span className="label-up">Día</span>
              <input className={`${field} tnum`} inputMode="numeric" value={r.dayOfMonth} onChange={(e) => set({ dayOfMonth: Math.min(31, Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1)) })} />
            </label>
            <label className="block"><span className="label-up">Desde</span>
              <input type="date" className={`${field} px-2`} value={r.startDate} onChange={(e) => e.target.value && set({ startDate: e.target.value })} />
            </label>
            <label className="block"><span className="label-up">Hasta</span>
              <input type="date" className={`${field} px-2`} value={r.endDate ?? ''} onChange={(e) => set({ endDate: e.target.value || undefined })} />
            </label>
          </div>
        )}
        {rule.id && (
          <label className="flex items-center justify-between min-h-[44px]">
            <span>Activo <span className="block text-[13px] text-soft">Apágalo para pausarlo sin borrar lo ya registrado</span></span>
            <input type="checkbox" checked={r.active} onChange={(e) => set({ active: e.target.checked })} className="h-6 w-6 accent-[var(--acc)]" />
          </label>
        )}
        <button disabled={!amount || !r.note.trim()} onClick={save} className="h-14 w-full rounded-2xl bg-acc text-acc-ink text-[17px] font-semibold disabled:opacity-35">
          Guardar
        </button>
        {rule.id && (
          <button onClick={async () => { await db.recurring.delete(rule.id); onClose() }} className="h-12 w-full rounded-2xl border border-line text-bad">
            Borrar regla <span className="text-[13px] text-soft">(lo ya registrado se queda)</span>
          </button>
        )}
      </div>
    </Sheet>
  )
}

