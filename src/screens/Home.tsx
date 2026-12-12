import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Tx } from '../db'
import { longDay, monthKey, MONTHS } from '../lib/dates'
import { totals, isBeforeParis } from '../lib/tx'
import { EXCHANGE_START } from '../lib/seed'
import { useCategories, useMoney, usePaymentMethods, useSetting, useToday } from '../lib/hooks'
import { Empty, HelpButton } from '../components/ui'
import { TxRow } from '../components/TxRow'

const DAY = 86_400_000

export function Home({ onHelp, onEdit, onGoBackup, onGoMovements }: { onHelp: () => void; onEdit: (t: Tx) => void; onGoBackup: () => void; onGoMovements: () => void }) {
  const today = useToday()
  const money = useMoney()
  const cats = useCategories()
  const pms = usePaymentMethods()
  const [lastBackup] = useSetting<number | null>('lastBackupAt', null)
  const all = useLiveQuery(() => db.transactions.toArray(), [])
  const latest = useLiveQuery(() => db.transactions.orderBy('date').reverse().limit(40).toArray(), []) ?? []

  const mk = monthKey(today)
  const month = (all ?? []).filter((t) => monthKey(t.date) === mk && !isBeforeParis(t))
  const before = (all ?? []).filter(isBeforeParis)
  const m = totals(month)
  const fixed = month.filter((t) => t.kind === 'expense' && t.isFixed).reduce((s, t) => s + t.eurAmount, 0)
  const todaySpent = month.filter((t) => t.kind === 'expense' && t.date === today).reduce((s, t) => s + t.eurAmount, 0)
  const b = totals(before)
  const preParis = today < EXCHANGE_START
  const last5 = [...latest].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 5)
  const daysToParis = Math.round((Date.parse(EXCHANGE_START) - Date.parse(today)) / DAY)
  const needsBackup = (all?.length ?? 0) > 0 && (!lastBackup || Date.now() - lastBackup > 7 * DAY)

  const bigValue = preParis ? b.expense : m.expense
  // Separa la parte decimal para dibujarla más chica (funciona con formato mexicano y europeo).
  const [, ent, dec, tail] = money(bigValue).match(/^(.*?)([.,]\d{2})(\D*)$/) ?? ['', money(bigValue), '', '']
  const catOf = (id: string) => cats.find((c) => c.id === id)
  const pmOf = (id?: string) => pms.find((p) => p.id === id)

  return (
    <div className="pb-36">
      <header className="pt-safe px-6 flex items-start justify-between">
        <div className="pt-2">
          <p className="text-[16px] font-medium">{longDay(today)}</p>
          <p className="text-[14px] text-soft mt-0.5">
            {preParis ? `Faltan ${daysToParis} ${daysToParis === 1 ? 'día' : 'días'} para París ✈️` : 'París'}
          </p>
        </div>
        <div className="pt-2"><HelpButton onClick={onHelp} /></div>
      </header>

      <section className="px-6 mt-8">
        <p className="label-up">{preParis ? 'Gastado antes de París' : `Gastado en ${MONTHS[Number(mk.slice(5)) - 1]}`}</p>
        <p className="tnum font-semibold tracking-[-0.045em] leading-[0.95] mt-2" aria-label={money(bigValue)}>
          <span className="text-[76px]">{ent}</span>
          <span className="text-[34px] text-soft">{dec}{tail}</span>
        </p>
        <p className="text-[15px] text-soft mt-3">
          {preParis
            ? `${b.count} ${b.count === 1 ? 'movimiento' : 'movimientos'} · el “Disponible hoy” se activa al configurar tu presupuesto`
            : `Hoy: ${money(todaySpent)}${fixed ? ` · fijos del mes: ${money(fixed)}` : ''}`}
        </p>
      </section>

      <section className="px-6 mt-7 grid grid-cols-2 gap-3">
        <div className="rounded-2xl border border-line bg-card p-4">
          <p className="label-up">Ingresos {preParis ? '' : 'del mes'}</p>
          <p className="tnum text-[20px] mt-1.5 text-ok">{money(preParis ? b.income : m.income)}</p>
        </div>
        {preParis ? (
          <div className="rounded-2xl border border-line bg-card p-4">
            <p className="label-up">Llegas</p>
            <p className="text-[20px] mt-1.5">30 dic</p>
          </div>
        ) : (
          <div className="rounded-2xl border border-line bg-card p-4">
            <p className="label-up">Antes de París</p>
            <p className="tnum text-[20px] mt-1.5">{money(b.expense)}</p>
          </div>
        )}
      </section>

      {needsBackup && (
        <button onClick={onGoBackup} className="mx-6 mt-4 w-[calc(100%-3rem)] text-left rounded-2xl border border-line bg-card px-4 py-3.5 active:bg-line/40">
          <p className="text-[15px] font-medium">💾 {lastBackup ? 'Hace más de 7 días que no respaldas' : 'Aún no tienes respaldo'}</p>
          <p className="text-[13px] text-soft mt-0.5">Toca aquí y guarda una copia en iCloud o WhatsApp. Son 10 segundos.</p>
        </button>
      )}

      <section className="px-6 mt-8">
        <div className="flex items-baseline justify-between">
          <h2 className="label-up">Últimos movimientos</h2>
          {last5.length > 0 && <button onClick={onGoMovements} className="text-[14px] text-acc h-11 -my-3">Ver todos</button>}
        </div>
        {all === undefined ? null : last5.length === 0 ? (
          <Empty emoji="☕" title="Aún no hay gastos" text="Toca el + de abajo para registrar el primero. Toma menos de 5 segundos." />
        ) : (
          <div className="mt-2 border-t border-line">
            {last5.map((t) => (
              <TxRow key={t.id} t={t} cat={catOf(t.categoryId)} pm={pmOf(t.paymentMethodId)} onClick={() => onEdit(t)} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
