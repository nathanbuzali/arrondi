import { useState } from 'react'
import type { Tx } from '../db'
import { longDay, monthKey, MONTHS, shortDate } from '../lib/dates'
import { totals, isBeforeParis } from '../lib/tx'
import { daily, diffDays, monthBase, monthPeriod, pendingCarry, semester, isExternal, type Daily, type Status } from '../lib/budget'
import { useBudget, useBudgetCtx, useCategories, useMoney, usePaymentMethods, useSetting, useToday } from '../lib/hooks'
import { Empty, HelpButton, Sheet, useToast } from '../components/ui'
import { TxRow } from '../components/TxRow'

const DAY = 86_400_000
const STATUS: Record<Status, { label: string; color: string }> = {
  ok: { label: 'vas bien', color: 'var(--ok)' },
  tight: { label: 'vas justo', color: 'var(--warn)' },
  over: { label: 'te pasaste', color: 'var(--bad)' },
}

/** Número grande con los decimales más chicos (sirve para formato mexicano y europeo). */
function BigMoney({ text, size = 76, color }: { text: string; size?: number; color?: string }) {
  const [, ent, dec, tail] = text.match(/^(.*?)([.,]\d{2})(\D*)$/) ?? ['', text, '', '']
  return (
    <span className="tnum font-semibold tracking-[-0.045em] leading-[0.95]" style={{ color }}>
      <span style={{ fontSize: size }}>{ent}</span>
      <span className="opacity-60" style={{ fontSize: size * 0.45 }}>{dec}{tail}</span>
    </span>
  )
}

function Bar({ value, marker, thin }: { value: number; marker?: number; thin?: boolean }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className={`relative ${thin ? 'h-1' : 'h-2'} rounded-full bg-line mt-2.5`} role="presentation">
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, background: value > 1 ? 'var(--bad)' : 'var(--acc)' }} />
      {marker !== undefined && (
        <div className="absolute -top-[5px] -bottom-[5px] w-[2px] bg-ink" style={{ left: `calc(${Math.min(1, marker) * 100}% - 1px)` }} title="Dónde deberías ir hoy" />
      )}
    </div>
  )
}

export function Home({ onHelp, onEdit, onGoBackup, onGoMovements, onGoBudget }: {
  onHelp: () => void; onEdit: (t: Tx) => void; onGoBackup: () => void; onGoMovements: () => void; onGoBudget: () => void
}) {
  const today = useToday()
  const money = useMoney()
  const toast = useToast()
  const cats = useCategories()
  const pms = usePaymentMethods()
  const ctx = useBudgetCtx()
  const [cfg, setCfg] = useBudget()
  const [lastBackup] = useSetting<number | null>('lastBackupAt', null)
  const [explain, setExplain] = useState(false)
  if (!ctx) return null

  const all = ctx.tx
  const d = daily(today, ctx)
  const s = semester(today, ctx)
  const carry = pendingCarry(today, ctx)
  const preParis = today < cfg.start
  const daysToParis = diffDays(today, cfg.start)
  const before = all.filter((t) => isBeforeParis(t, cfg.start) && t.kind === 'expense')
  const beforeOwn = before.filter((t) => !isExternal(t, ctx)).reduce((a, t) => a + t.eurAmount, 0)
  const beforeOthers = before.filter((t) => isExternal(t, ctx)).reduce((a, t) => a + t.eurAmount, 0)
  const mk = monthKey(today)
  const month = all.filter((t) => monthKey(t.date) === mk && !isBeforeParis(t, cfg.start))
  const m = totals(month)
  const last5 = [...all].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 5)
  const needsBackup = all.length > 0 && (!lastBackup || Date.now() - lastBackup > 7 * DAY)
  const firstPeriod = monthPeriod(monthKey(cfg.start), cfg)
  const catOf = (id: string) => cats.find((c) => c.id === id)
  const pmOf = (id?: string) => pms.find((p) => p.id === id)
  const monthName = MONTHS[Number(mk.slice(5)) - 1]

  return (
    <div className="pb-36">
      <header className="pt-safe px-6 flex items-start justify-between">
        <div className="pt-2">
          <p className="text-[16px] font-medium">{longDay(today)}</p>
          <p className="text-[14px] text-soft mt-0.5">
            {preParis
              ? `Faltan ${daysToParis} ${daysToParis === 1 ? 'día' : 'días'} para París ✈️`
              : d ? `Día ${d.daysElapsed} de ${d.period.days} de ${monthName} · París` : 'París'}
          </p>
        </div>
        <div className="pt-2"><HelpButton onClick={onHelp} /></div>
      </header>

      {/* ---------- El protagonista ---------- */}
      {d ? (
        <section className="px-6 mt-8">
          <button onClick={() => setExplain(true)} className="text-left block w-full" aria-label={`Disponible hoy: ${money(d.available)}. Toca para ver cómo se calcula.`}>
            <p className="label-up">{d.available < 0 ? 'Hoy' : 'Disponible hoy'}</p>
            {d.available < 0 ? (
              <p className="mt-2">
                <span className="block text-[22px] font-medium" style={{ color: STATUS.over.color }}>Te pasaste por</span>
                <BigMoney text={money(-d.available)} color={STATUS.over.color} />
              </p>
            ) : (
              <p className="mt-2"><BigMoney text={money(d.available)} color={d.status === 'tight' ? STATUS.tight.color : undefined} /></p>
            )}
            <p className="text-[15px] text-soft mt-3">
              <span style={{ color: STATUS[d.status].color }} className="font-medium">● {STATUS[d.status].label}</span>
              {' · '}hoy llevas {money(d.spentToday)} <span className="text-acc">· ¿cómo se calcula?</span>
            </p>
          </button>
        </section>
      ) : preParis ? (
        <section className="px-6 mt-8">
          <p className="label-up">Gastado antes de París</p>
          <p className="mt-2"><BigMoney text={money(beforeOwn + beforeOthers)} /></p>
          <p className="text-[15px] text-soft mt-3">
            {beforeOthers > 0 ? `De tu dinero: ${money(beforeOwn)} · pagado por tus papás: ${money(beforeOthers)}` : `${before.length} ${before.length === 1 ? 'gasto' : 'gastos'} para el viaje`}
          </p>
        </section>
      ) : (
        <section className="px-6 mt-8">
          <p className="label-up">Gastado en {monthName}</p>
          <p className="mt-2"><BigMoney text={money(m.expense)} /></p>
        </section>
      )}

      {/* ---------- Sin presupuesto: invitación ---------- */}
      {!cfg.monthlyVariable && (
        <button onClick={onGoBudget} className="mx-6 mt-6 w-[calc(100%-3rem)] text-left rounded-2xl bg-acc text-acc-ink px-5 py-4 active:opacity-85">
          <p className="text-[16px] font-semibold">Configura tu presupuesto →</p>
          <p className="text-[14px] opacity-85 mt-0.5">Con él, la app te dice cuánto puedes gastar hoy sin arruinar el mes.</p>
        </button>
      )}

      {/* ---------- Vista previa antes de llegar ---------- */}
      {preParis && cfg.monthlyVariable > 0 && firstPeriod && (
        <button onClick={onGoBudget} className="mx-6 mt-6 w-[calc(100%-3rem)] text-left rounded-2xl border border-line bg-card px-4 py-4 active:bg-line/40">
          <p className="label-up">Tu presupuesto arranca el {shortDate(cfg.start).slice(0, 5)}</p>
          <p className="text-[16px] mt-1.5">
            <span className="tnum font-semibold">{money(monthBase(firstPeriod.month, cfg))}</span> para {MONTHS[Number(firstPeriod.month.slice(5)) - 1]} ({firstPeriod.days} días)
          </p>
          <p className="text-[14px] text-soft mt-0.5">
            Unos <span className="tnum">{money(Math.round(monthBase(firstPeriod.month, cfg) / firstPeriod.days))}</span> al día para lo de diario.
          </p>
        </button>
      )}

      {/* ---------- ¿Qué hago con lo que sobró? ---------- */}
      {carry && (
        <div className="mx-6 mt-6 rounded-2xl border border-line bg-card p-4">
          <p className="text-[16px]">🎉 En {MONTHS[Number(carry.month.slice(5)) - 1]} te sobraron <b className="tnum">{money(carry.amount)}</b>. ¿Qué hacemos?</p>
          <div className="flex gap-2 mt-3">
            <button className="h-11 flex-1 rounded-xl bg-ink text-bg text-[15px]" onClick={async () => { await setCfg({ carry: { ...cfg.carry, [carry.month]: 'next' } }); toast('Lo sumé a este mes ✓') }}>
              Pasarlo a este mes
            </button>
            <button className="h-11 flex-1 rounded-xl border border-line text-[15px]" onClick={async () => { await setCfg({ carry: { ...cfg.carry, [carry.month]: 'cushion' } }); toast('Guardado en tu colchón ✓') }}>
              Al colchón
            </button>
          </div>
        </div>
      )}

      {/* ---------- Mes y semestre ---------- */}
      {d && (
        <section className="px-6 mt-7">
          <button onClick={onGoBudget} className="block w-full text-left">
            <div className="flex justify-between items-baseline text-[15px]">
              <span className="font-medium capitalize">{monthName}</span>
              <span className="tnum">{money(d.spentMonth, 'EUR', { decimals: false })} <span className="text-soft text-[13px]">de {money(d.monthBudget, 'EUR', { decimals: false })}</span></span>
            </div>
            <Bar value={d.spentMonth / d.monthBudget} marker={d.expectedByToday / d.monthBudget} />
            <p className="text-[13px] text-soft mt-2">
              A este ritmo cierras en <span className="tnum">{money(d.projection, 'EUR', { decimals: false })}</span>
              {' · '}
              {d.projection <= d.monthBudget
                ? <>te sobran <span className="tnum">{money(d.monthBudget - d.projection, 'EUR', { decimals: false })}</span></>
                : <span style={{ color: 'var(--bad)' }}>te faltan <span className="tnum">{money(d.projection - d.monthBudget, 'EUR', { decimals: false })}</span></span>}
            </p>
          </button>
        </section>
      )}
      {s && !preParis && (
        <section className="px-6 mt-6">
          <button onClick={onGoBudget} className="block w-full text-left">
            <div className="flex justify-between items-baseline text-[15px]">
              <span className="font-medium">Semestre</span>
              <span className="tnum">{money(s.spent, 'EUR', { decimals: false })} <span className="text-soft text-[13px]">de {money(s.total, 'EUR', { decimals: false })}</span></span>
            </div>
            <Bar thin value={s.spent / s.total} marker={s.elapsedFraction} />
            <p className="text-[13px] text-soft mt-2">
              {s.remaining >= 0
                ? <>Te quedan <span className="tnum">{money(s.remaining, 'EUR', { decimals: false })}</span> para {s.daysLeft} {s.daysLeft === 1 ? 'día' : 'días'}</>
                : <span style={{ color: 'var(--bad)' }}>Te pasaste del semestre por <span className="tnum">{money(-s.remaining, 'EUR', { decimals: false })}</span></span>}
            </p>
          </button>
        </section>
      )}

      {needsBackup && (
        <button onClick={onGoBackup} className="mx-6 mt-6 w-[calc(100%-3rem)] text-left rounded-2xl border border-line bg-card px-4 py-3.5 active:bg-line/40">
          <p className="text-[15px] font-medium">💾 {lastBackup ? 'Hace más de 7 días que no respaldas' : 'Aún no tienes respaldo'}</p>
          <p className="text-[13px] text-soft mt-0.5">Toca aquí y guarda una copia en iCloud o WhatsApp. Son 10 segundos.</p>
        </button>
      )}

      <section className="px-6 mt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="label-up">Últimos movimientos</h2>
          {last5.length > 0 && <button onClick={onGoMovements} className="text-[14px] text-acc h-11 -my-3">Ver todos</button>}
        </div>
        {last5.length === 0 ? (
          <Empty emoji="☕" title="Aún no hay gastos" text="Toca el + de abajo para registrar el primero. Toma menos de 5 segundos." />
        ) : (
          <div className="mt-2 border-t border-line">
            {last5.map((t) => <TxRow key={t.id} t={t} cat={catOf(t.categoryId)} pm={pmOf(t.paymentMethodId)} onClick={() => onEdit(t)} />)}
          </div>
        )}
      </section>

      {d && <ExplainSheet open={explain} onClose={() => setExplain(false)} d={d} money={money} external={pms.filter((p) => p.external).map((p) => p.name)} />}
    </div>
  )
}

/** "¿Cómo se calcula?" con TUS números reales. */
function ExplainSheet({ open, onClose, d, money, external }: { open: boolean; onClose: () => void; d: Daily; money: (c: number) => string; external: string[] }) {
  const mName = MONTHS[Number(d.month.slice(5)) - 1]
  const Row = ({ label, value, strong, sub }: { label: string; value: string; strong?: boolean; sub?: string }) => (
    <div className={`flex justify-between items-baseline py-2.5 border-b border-line ${strong ? 'font-semibold' : ''}`}>
      <span className="text-[15px]">{label}{sub && <span className="block text-[12px] text-soft font-normal">{sub}</span>}</span>
      <span className="tnum text-[16px]">{value}</span>
    </div>
  )
  return (
    <Sheet open={open} onClose={onClose} label="Cómo se calcula el Disponible hoy">
      <div className="overflow-y-auto px-6 pt-4 pb-8">
        <p className="label-up">Así sale tu número</p>
        <h2 className="text-[24px] font-semibold tracking-[-0.02em] mt-1">Disponible hoy: {money(d.available)}</h2>
        <div className="mt-4">
          <Row label={`Presupuesto de ${mName}`} value={money(d.monthBudget)}
            sub={d.period.days < d.period.monthDays ? `prorrateado: ${d.period.days} de ${d.period.monthDays} días${d.carryIn ? ` · incluye ${money(d.carryIn)} del mes pasado` : ''}` : d.carryIn ? `incluye ${money(d.carryIn)} del mes pasado` : undefined} />
          <Row label="− Lo que gastaste antes de hoy" value={money(d.spentBefore)} />
          <Row label="= Lo que queda del mes" value={money(d.monthBudget - d.spentBefore)} />
          <Row label="÷ Días que quedan (contando hoy)" value={String(d.daysLeft)} />
          <Row label="= Te toca para hoy" value={money(d.allowance)} strong />
          <Row label="− Lo que ya gastaste hoy" value={money(d.spentToday)} />
          <Row label="= Disponible hoy" value={money(d.available)} strong />
        </div>
        <p className="text-[14px] text-soft leading-relaxed mt-5">
          Si hoy gastas menos, mañana te toca más; si gastas de más, se reparte entre los días que quedan. Por eso hay días de más y días de menos, y está bien.
        </p>
        <p className="text-[14px] text-soft leading-relaxed mt-3">
          <b className="text-ink">No cuentan aquí:</b> los gastos fijos (renta, Navigo, teléfono){external.length ? `, lo pagado con “${external.join('”, “')}”` : ''} y lo de antes de París. Sí cuentan en el total del semestre cuando salen de tu dinero.
        </p>
        <p className="text-[14px] text-soft leading-relaxed mt-3">
          <b className="text-ink">Colores:</b> verde si vas bien; ámbar si hoy te queda menos de la mitad de tu día “ideal” ({money(d.ideal)}); rojo si te pasaste.
        </p>
        <button onClick={onClose} className="mt-7 h-12 w-full rounded-2xl border border-line text-[16px]">Entendido</button>
      </div>
    </Sheet>
  )
}

