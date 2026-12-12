import { useState } from 'react'
import type { Tx } from '../db'
import { longDay, monthKey, MONTHS, shortDate } from '../lib/dates'
import { totals, isBeforeParis } from '../lib/tx'
import { daily, diffDays, monthBase, monthPeriod, pendingCarry, semester, isExternal, type Daily, type Status } from '../lib/budget'
import { useBudget, useBudgetCtx, useCategories, useMoney, usePaymentMethods, useSetting, useToday } from '../lib/hooks'
import { Empty, HelpButton, Icon, SecondaryButton, Sheet, useCountUp, useToast } from '../components/ui'
import { TxRow } from '../components/TxRow'

const DAY = 86_400_000
const STATUS: Record<Status, { label: string; color: string }> = {
  ok: { label: 'Vas bien', color: 'var(--ok)' },
  tight: { label: 'Vas justo', color: 'var(--warn)' },
  over: { label: 'Te pasaste', color: 'var(--bad)' },
}

/** Saludo parisino según la hora del teléfono. */
function greeting(): string {
  const h = new Date().getHours()
  return h >= 5 && h < 18 ? 'Bonjour' : 'Bonsoir'
}

/** Número protagonista: cuenta hasta su valor; el símbolo y los decimales van más chicos. */
function HeroMoney({ cents, money, color }: { cents: number; money: (c: number) => string; color?: string }) {
  const v = useCountUp(cents)
  const text = money(v)
  const [, ent, dec, tail] = text.match(/^(.*?)([.,]\d{2})(\D*)$/) ?? ['', text, '', '']
  const sym = ent.match(/^[^\d]*/)?.[0] ?? ''
  const digits = ent.slice(sym.length)
  const size = digits.length <= 3 ? 124 : digits.length <= 5 ? 104 : digits.length <= 6 ? 92 : 78
  return (
    <span className="display tnum leading-[0.86] inline-flex items-start" style={{ color }} aria-hidden>
      {sym && <span className="opacity-45 mr-1" style={{ fontSize: size * 0.4, marginTop: size * 0.1 }}>{sym.trim()}</span>}
      <span style={{ fontSize: size }}>{digits}</span>
      <span className="opacity-40 self-end" style={{ fontSize: size * 0.34, marginBottom: size * 0.07 }}>{dec}{tail}</span>
    </span>
  )
}

function Bar({ value, marker, thin }: { value: number; marker?: number; thin?: boolean }) {
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <div className={`track relative ${thin ? 'h-[6px]' : 'h-[10px]'} rounded-full mt-3`} role="presentation">
      <div className={`absolute inset-y-0 left-0 rounded-full ${value > 1 ? 'fill-bad' : 'fill'}`} style={{ width: `${Math.max(pct, value > 0 ? 3 : 0)}%`, transition: 'width 700ms cubic-bezier(0.16,1,0.3,1)' }} />
      {marker !== undefined && (
        <div className="absolute -top-[6px] -bottom-[6px] w-[3px] rounded-full bg-ink ring-2 ring-[var(--bg)]" style={{ left: `calc(${Math.min(1, marker) * 100}% - 1.5px)` }} title="Dónde deberías ir hoy" />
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
  const glow = d ? STATUS[d.status].color : 'var(--acc)'
  const short = (c: number) => money(c, 'EUR', { decimals: false })

  return (
    <div className="pb-40">
      {/* ---------- Encabezado editorial ---------- */}
      <header className="pt-safe px-6 flex items-start justify-between">
        <div className="pt-4 anim-rise">
          <p className="label-up">{longDay(today)}</p>
          <p className="serif text-[40px] leading-none mt-2.5">{greeting()}.</p>
          <p className="text-[15px] text-soft mt-2">
            {preParis
              ? <>Faltan <b className="text-ink font-semibold tnum">{daysToParis}</b> {daysToParis === 1 ? 'día' : 'días'} para París</>
              : d ? <>Día <b className="text-ink font-semibold tnum">{d.daysElapsed}</b> de {d.period.days} de {monthName} · París</> : 'París'}
          </p>
        </div>
        <div className="pt-4"><HelpButton onClick={onHelp} /></div>
      </header>

      {/* ---------- El protagonista ---------- */}
      <section className="relative px-6 mt-10 isolate">
        <div className="status-glow" style={{ background: glow, width: 300, height: 190, left: -30, top: 0 }} />
        {d ? (
          <button onClick={() => setExplain(true)} className="text-left block w-full anim-rise" aria-label={`${d.available < 0 ? 'Te pasaste por' : 'Disponible hoy'} ${money(Math.abs(d.available))}. Toca para ver cómo se calcula.`}>
            <p className="label-up">{d.available < 0 ? 'Hoy te pasaste por' : 'Disponible hoy'}</p>
            <p className="mt-3"><HeroMoney cents={Math.abs(d.available)} money={money} color={d.status === 'ok' ? undefined : STATUS[d.status].color} /></p>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              <span className="glass rounded-full h-9 pl-3 pr-3.5 inline-flex items-center gap-2 text-[14px] font-medium">
                <span className="h-2 w-2 rounded-full" style={{ background: STATUS[d.status].color, boxShadow: `0 0 10px ${STATUS[d.status].color}` }} />
                {STATUS[d.status].label}
              </span>
              <span className="glass rounded-full h-9 px-3.5 inline-flex items-center text-[14px] text-soft">
                Hoy llevas&nbsp;<b className="text-ink font-semibold tnum">{money(d.spentToday)}</b>
              </span>
              <span className="text-[14px] text-acc font-medium inline-flex items-center gap-0.5 ml-1">Cómo se calcula <Icon.chevron /></span>
            </div>
          </button>
        ) : preParis ? (
          <div className="anim-rise">
            <p className="label-up">Gastado antes de París</p>
            <p className="mt-3"><HeroMoney cents={beforeOwn + beforeOthers} money={money} /></p>
            {beforeOthers > 0 ? (
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="glass rounded-full h-9 px-3.5 inline-flex items-center text-[14px] text-soft">Tu dinero&nbsp;<b className="text-ink font-semibold tnum">{short(beforeOwn)}</b></span>
                <span className="glass rounded-full h-9 px-3.5 inline-flex items-center text-[14px] text-soft">Tus papás&nbsp;<b className="text-ink font-semibold tnum">{short(beforeOthers)}</b></span>
              </div>
            ) : (
              <p className="text-[15px] text-soft mt-4">{before.length} {before.length === 1 ? 'gasto' : 'gastos'} para el viaje</p>
            )}
          </div>
        ) : (
          <div className="anim-rise">
            <p className="label-up">Gastado en {monthName}</p>
            <p className="mt-3"><HeroMoney cents={m.expense} money={money} /></p>
          </div>
        )}
      </section>

      <div className="px-4 mt-9 space-y-3">
        {/* ---------- Sin presupuesto: invitación ---------- */}
        {!cfg.monthlyVariable && (
          <button onClick={onGoBudget} className="liquid press w-full text-left rounded-[26px] px-5 py-5">
            <p className="text-[17px] font-semibold">Configura tu presupuesto</p>
            <p className="text-[14px] opacity-85 mt-1 leading-snug">Con él, la app te dice cuánto puedes gastar hoy sin arruinar el mes.</p>
          </button>
        )}

        {/* ---------- Vista previa antes de llegar ---------- */}
        {preParis && cfg.monthlyVariable > 0 && firstPeriod && (
          <button onClick={onGoBudget} className="glass press w-full text-left rounded-[26px] px-5 py-5">
            <div className="flex items-center justify-between">
              <p className="label-up">Tu presupuesto arranca el {shortDate(cfg.start).slice(0, 5)}</p>
              <span className="text-soft opacity-70"><Icon.chevron /></span>
            </div>
            <div className="flex items-end justify-between mt-3 gap-4">
              <div>
                <p className="display tnum text-[38px] leading-none">{short(monthBase(firstPeriod.month, cfg))}</p>
                <p className="text-[14px] text-soft mt-1.5">para {MONTHS[Number(firstPeriod.month.slice(5)) - 1]} · {firstPeriod.days} días</p>
              </div>
              <div className="text-right">
                <p className="serif text-[26px] leading-none tnum">{money(Math.round(monthBase(firstPeriod.month, cfg) / firstPeriod.days))}</p>
                <p className="text-[13px] text-soft mt-1.5">al día</p>
              </div>
            </div>
          </button>
        )}

        {/* ---------- ¿Qué hago con lo que sobró? ---------- */}
        {carry && (
          <div className="glass rounded-[26px] p-5">
            <p className="serif text-[24px] leading-tight">En {MONTHS[Number(carry.month.slice(5)) - 1]} te sobraron <span className="tnum not-italic font-sans font-semibold text-[21px] tracking-[-0.02em]">{money(carry.amount)}</span> 🎉</p>
            <p className="text-[14px] text-soft mt-1">¿Qué hacemos con ellos?</p>
            <div className="flex gap-2 mt-4">
              <button className="liquid press h-12 flex-1 rounded-full text-[15px] font-semibold" onClick={async () => { await setCfg({ carry: { ...cfg.carry, [carry.month]: 'next' } }); toast('Lo sumé a este mes ✓') }}>
                Pasarlo a este mes
              </button>
              <button className="glass press h-12 flex-1 rounded-full text-[15px] font-medium" onClick={async () => { await setCfg({ carry: { ...cfg.carry, [carry.month]: 'cushion' } }); toast('Guardado en tu colchón ✓') }}>
                Al colchón
              </button>
            </div>
          </div>
        )}

        {/* ---------- Mes y semestre ---------- */}
        {(d || (s && !preParis)) && (
          <div className="glass rounded-[26px] rows overflow-hidden">
            {d && (
              <button onClick={onGoBudget} className="block w-full text-left px-5 py-5 active:bg-[var(--track)] transition-colors">
                <div className="flex justify-between items-baseline">
                  <span className="label-up">{monthName}</span>
                  <span className="text-[15px] tnum"><b className="font-semibold">{short(d.spentMonth)}</b> <span className="text-soft">/ {short(d.monthBudget)}</span></span>
                </div>
                <Bar value={d.spentMonth / d.monthBudget} marker={d.expectedByToday / d.monthBudget} />
                <p className="text-[13.5px] text-soft mt-3">
                  A este ritmo cierras en <b className="text-ink font-semibold tnum">{short(d.projection)}</b>
                  {' · '}
                  {d.projection <= d.monthBudget
                    ? <>te sobran <span className="tnum" style={{ color: 'var(--ok)' }}>{short(d.monthBudget - d.projection)}</span></>
                    : <>te faltan <span className="tnum" style={{ color: 'var(--bad)' }}>{short(d.projection - d.monthBudget)}</span></>}
                </p>
              </button>
            )}
            {s && !preParis && (
              <button onClick={onGoBudget} className="block w-full text-left px-5 py-5 active:bg-[var(--track)] transition-colors">
                <div className="flex justify-between items-baseline">
                  <span className="label-up">Semestre</span>
                  <span className="text-[15px] tnum"><b className="font-semibold">{short(s.spent)}</b> <span className="text-soft">/ {short(s.total)}</span></span>
                </div>
                <Bar thin value={s.spent / s.total} marker={s.elapsedFraction} />
                <p className="text-[13.5px] text-soft mt-3">
                  {s.remaining >= 0
                    ? <>Te quedan <b className="text-ink font-semibold tnum">{short(s.remaining)}</b> para {s.daysLeft} {s.daysLeft === 1 ? 'día' : 'días'}</>
                    : <span style={{ color: 'var(--bad)' }}>Te pasaste del semestre por <span className="tnum">{short(-s.remaining)}</span></span>}
                </p>
              </button>
            )}
          </div>
        )}

        {needsBackup && (
          <button onClick={onGoBackup} className="glass press w-full text-left rounded-[26px] px-4 py-4 flex items-center gap-4">
            <span className="h-12 w-12 shrink-0 rounded-[16px] grid place-items-center text-[22px] bg-[var(--track)]" aria-hidden>💾</span>
            <span className="flex-1">
              <span className="block text-[15px] font-semibold">{lastBackup ? 'Hace más de 7 días que no respaldas' : 'Aún no tienes respaldo'}</span>
              <span className="block text-[13px] text-soft mt-0.5 leading-snug">Guarda una copia en iCloud o WhatsApp. Son 10 segundos.</span>
            </span>
            <span className="text-soft opacity-70"><Icon.chevron /></span>
          </button>
        )}
      </div>

      {/* ---------- Últimos movimientos ---------- */}
      <section className="mt-10">
        <div className="flex items-baseline justify-between px-6">
          <h2 className="serif text-[28px] leading-none">Últimos movimientos</h2>
          {last5.length > 0 && <button onClick={onGoMovements} className="text-[14px] text-acc font-medium h-11 -my-3 inline-flex items-center">Ver todos <Icon.chevron /></button>}
        </div>
        {last5.length === 0 ? (
          <Empty emoji="☕" title="Aún no hay gastos" text="Toca el + de abajo para registrar el primero. Toma menos de 5 segundos." />
        ) : (
          <div className="glass mx-4 mt-4 rounded-[26px] rows overflow-hidden">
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
  const Line = ({ op, label, value, strong, sub }: { op?: string; label: string; value: string; strong?: boolean; sub?: string }) => (
    <div className={`flex justify-between items-baseline gap-3 px-4 py-3 ${strong ? 'bg-[var(--track)]' : ''}`}>
      <span className="text-[15px] flex gap-2">
        <span className="w-4 text-soft tnum">{op}</span>
        <span>{label}{sub && <span className="block text-[12px] text-soft">{sub}</span>}</span>
      </span>
      <span className={`tnum text-[16px] ${strong ? 'font-semibold' : ''}`}>{value}</span>
    </div>
  )
  return (
    <Sheet open={open} onClose={onClose} label="Cómo se calcula el Disponible hoy">
      <div className="overflow-y-auto px-5 pt-4 pb-8">
        <p className="label-up px-1">Así sale tu número</p>
        <h2 className="serif text-[34px] leading-tight mt-1 px-1">Disponible hoy, <span className="font-sans not-italic font-semibold tracking-[-0.03em] tnum">{money(d.available)}</span></h2>
        <div className="glass rounded-[22px] rows overflow-hidden mt-5">
          <Line label={`Presupuesto de ${mName}`} value={money(d.monthBudget)}
            sub={d.period.days < d.period.monthDays ? `prorrateado: ${d.period.days} de ${d.period.monthDays} días${d.carryIn ? ` · incluye ${money(d.carryIn)} del mes pasado` : ''}` : d.carryIn ? `incluye ${money(d.carryIn)} del mes pasado` : undefined} />
          <Line op="−" label="Gastado antes de hoy" value={money(d.spentBefore)} />
          <Line op="=" label="Queda del mes" value={money(d.monthBudget - d.spentBefore)} />
          <Line op="÷" label="Días que quedan, con hoy" value={String(d.daysLeft)} />
          <Line op="=" label="Te toca para hoy" value={money(d.allowance)} strong />
          <Line op="−" label="Ya gastaste hoy" value={money(d.spentToday)} />
          <Line op="=" label="Disponible hoy" value={money(d.available)} strong />
        </div>
        <div className="space-y-3 mt-5 px-1 text-[14px] text-soft leading-relaxed">
          <p>Si hoy gastas menos, mañana te toca más; si gastas de más, se reparte entre los días que quedan. Hay días de más y días de menos, y está bien.</p>
          <p><b className="text-ink">No cuentan aquí:</b> los gastos fijos (Navigo, teléfono){external.length ? `, lo pagado con “${external.join('”, “')}”` : ''} y lo de antes de París. Sí cuentan en el semestre cuando salen de tu dinero.</p>
          <p><b className="text-ink">Colores:</b> verde si vas bien; ámbar si hoy te queda menos de la mitad de tu día ideal ({money(d.ideal)}); rojo si te pasaste.</p>
        </div>
        <SecondaryButton onClick={onClose} className="mt-7">Entendido</SecondaryButton>
      </div>
    </Sheet>
  )
}
