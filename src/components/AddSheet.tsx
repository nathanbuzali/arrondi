import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Tx, type TxKind } from '../db'
import { parseAmount } from '../lib/money'
import { addDays, relativeDay } from '../lib/dates'
import { addTx, deleteTx, rankCategoriesByUse, repeatTx, restoreTx, updateTx } from '../lib/tx'
import { useCategories, useMoney, usePaymentMethods, useSetting, useToday } from '../lib/hooks'
import { Chip, Icon, PrimaryButton, Sheet, useToast } from './ui'

/** Convierte céntimos a lo que se ve en el teclado ("4,5" → "4,50"). */
function centsToTyped(c: number): string {
  const u = Math.floor(c / 100)
  const d = c % 100
  return d === 0 ? String(u) : `${u},${String(d).padStart(2, '0')}`
}

export function AddSheet({ open, onClose, editing }: { open: boolean; onClose: () => void; editing?: Tx | null }) {
  const today = useToday()
  const money = useMoney()
  const toast = useToast()
  const cats = useCategories()
  const pms = usePaymentMethods().filter((p) => !p.hidden)
  const [lastPm] = useSetting<string | undefined>('lastPaymentMethodId', undefined)
  const recent = useLiveQuery(() => db.transactions.orderBy('createdAt').reverse().limit(200).toArray(), []) ?? []

  const [kind, setKind] = useState<TxKind>('expense')
  const [typed, setTyped] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [date, setDate] = useState(today)
  const [pmId, setPmId] = useState<string | undefined>(undefined)
  const [isFixed, setIsFixed] = useState(false)
  const [more, setMore] = useState(false)

  // Al abrir: limpiar o precargar el movimiento a editar.
  useEffect(() => {
    if (!open) return
    if (editing) {
      setKind(editing.kind)
      setTyped(centsToTyped(editing.amount))
      setCategoryId(editing.categoryId)
      setNote(editing.note)
      setDate(editing.date)
      setPmId(editing.paymentMethodId)
      setIsFixed(editing.isFixed)
      setMore(true)
    } else {
      setKind('expense')
      setTyped('')
      setCategoryId(null)
      setNote('')
      setDate(today)
      setPmId(undefined)
      setIsFixed(false)
      setMore(false)
    }
  }, [open, editing]) // eslint-disable-line react-hooks/exhaustive-deps

  // Forma de pago: la última usada, por defecto.
  const effectivePm = pmId ?? (editing ? undefined : lastPm ?? pms[0]?.id)

  const visibleCats = useMemo(
    () => rankCategoriesByUse(cats.filter((c) => c.kind === kind && !c.hidden), recent.filter((t) => t.kind === kind)),
    [cats, kind, recent],
  )
  const cents = parseAmount(typed) ?? 0
  const canSave = cents > 0 && !!categoryId

  const press = (k: string) => {
    if (k === 'del') return setTyped((s) => s.slice(0, -1))
    setTyped((s) => {
      if (k === ',') return s.includes(',') ? s : (s || '0') + ','
      const [i, d] = s.split(',')
      if (d !== undefined && d.length >= 2) return s
      if (d === undefined && i.replace(/^0+/, '').length >= 6) return s
      const next = s + k
      return next.replace(/^0+(?=\d)/, '')
    })
  }

  const save = async () => {
    if (!canSave || !categoryId) return
    const input = { kind, amount: cents, currency: 'EUR' as const, categoryId, note, date, paymentMethodId: effectivePm, isFixed }
    const cat = cats.find((c) => c.id === categoryId)
    if (editing) {
      const { before } = await updateTx(editing.id, input)
      onClose()
      toast('Cambios guardados', () => restoreTx(before))
    } else {
      const t = await addTx(input)
      onClose()
      toast(`${cat?.emoji ?? ''} ${money(t.amount)} guardado`, () => void deleteTx(t.id))
    }
  }

  const remove = async () => {
    if (!editing) return
    const t = await deleteTx(editing.id)
    onClose()
    if (t) toast('Movimiento borrado', () => restoreTx(t))
  }

  const repeat = async () => {
    if (!editing) return
    const t = await repeatTx(editing, today)
    onClose()
    toast(`Repetido hoy · ${money(t.amount)}`, () => void deleteTx(t.id))
  }

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del']
  const [intShown, decShown] = (typed || '0').split(',')

  return (
    <Sheet open={open} onClose={onClose} label={editing ? 'Editar movimiento' : 'Registrar movimiento'}>
      {/* Encabezado: gasto / ingreso */}
      <div className="flex items-center justify-between px-4 pt-2">
        <div className="relative grid grid-cols-2 rounded-full p-1 bg-[var(--track)]" role="tablist" aria-label="Tipo">
          <span aria-hidden className="absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[var(--glass-strong)] shadow-[inset_0_1px_0_var(--glass-hi),0_2px_8px_-2px_rgba(0,0,0,0.18)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]" style={{ transform: kind === 'income' ? 'translateX(100%)' : 'none' }} />
          {(['expense', 'income'] as const).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={kind === k}
              onClick={() => {
                setKind(k)
                if (cats.find((c) => c.id === categoryId)?.kind !== k) setCategoryId(null)
              }}
              className={`relative h-10 px-5 rounded-full text-[15px] font-semibold transition-colors ${kind === k ? 'text-ink' : 'text-soft'}`}
            >
              {k === 'expense' ? 'Gasto' : 'Ingreso'}
            </button>
          ))}
        </div>
        <button onClick={onClose} aria-label="Cerrar" className="glass press h-11 w-11 rounded-full grid place-items-center text-soft">
          <Icon.close />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pb-2">
        {/* Monto */}
        <div className="relative isolate px-6 pt-6 flex items-end justify-between gap-3" aria-live="polite">
          <div className="status-glow" style={{ background: kind === 'income' ? 'var(--ok)' : 'var(--acc)', width: 240, height: 120, left: 0, top: 10, opacity: typed ? 0.32 : 0.12 }} />
          <div className={`display tnum leading-[0.9] flex items-start transition-opacity ${typed ? '' : 'opacity-25'}`} style={kind === 'income' && typed ? { color: 'var(--ok)' } : undefined}>
            <span className="text-[36px] mt-2 mr-1 opacity-50">{kind === 'income' ? '+€' : '€'}</span>
            <span className={intShown.length > 4 ? 'text-[66px]' : 'text-[84px]'}>{intShown || '0'}</span>
            {decShown !== undefined && <span className="text-[36px] self-end mb-2 opacity-50">,{decShown}</span>}
          </div>
          <span className="glass mb-3 h-9 px-3.5 grid place-items-center rounded-full text-[13px] font-semibold tracking-[0.04em] text-soft" title="Más monedas en la Fase 3">
            EUR
          </span>
        </div>

        {/* Categorías: las más usadas primero */}
        <div className="mt-5">
          <p className="label-up px-6 mb-2">Categoría</p>
          <div className="grid grid-flow-col grid-rows-2 auto-cols-max gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none]">
            {visibleCats.map((c) => (
              <Chip key={c.id} active={categoryId === c.id} onClick={() => setCategoryId(c.id)}>
                <span className="mr-1.5" aria-hidden>{c.emoji}</span>
                {c.name}
              </Chip>
            ))}
          </div>
        </div>

        {/* Opcionales */}
        <div className="px-6 mt-3">
          <button onClick={() => setMore((m) => !m)} className="h-11 text-[15px] text-acc font-medium" aria-expanded={more}>
            {more ? 'Menos opciones' : 'Más opciones · nota, fecha, forma de pago'}
          </button>
          {more && (
            <div className="space-y-4 pb-2 anim-fade">
              <label className="block">
                <span className="label-up">Nota</span>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={kind === 'expense' ? 'Ej. Café Ten Belles' : 'Ej. Depósito de enero'}
                  className="field mt-1.5 w-full h-12 rounded-2xl px-4"
                  enterKeyHint="done"
                />
              </label>
              <div>
                <span className="label-up">Fecha · {relativeDay(date, today)}</span>
                <div className="mt-1.5 flex gap-2 items-center">
                  <Chip active={date === today} onClick={() => setDate(today)}>Hoy</Chip>
                  <Chip active={date === addDays(today, -1)} onClick={() => setDate(addDays(today, -1))}>Ayer</Chip>
                  <input
                    type="date"
                    aria-label="Otra fecha"
                    value={date}
                    max={addDays(today, 366)}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                    className="field h-11 flex-1 min-w-0 rounded-full px-3"
                  />
                </div>
              </div>
              {pms.length > 0 && (
                <div>
                  <span className="label-up">Forma de pago</span>
                  <div className="mt-1.5 flex gap-2 overflow-x-auto [scrollbar-width:none]">
                    {pms.map((p) => (
                      <Chip key={p.id} active={effectivePm === p.id} onClick={() => setPmId(p.id)}>{p.name}</Chip>
                    ))}
                  </div>
                </div>
              )}
              {kind === 'expense' && (
                <label className="flex items-center justify-between min-h-[48px] gap-4">
                  <span>
                    <span className="block text-[16px]">Es un gasto fijo</span>
                    <span className="block text-[13px] text-soft">Renta, Navigo, plan del teléfono… No cuenta contra tu gasto del día.</span>
                  </span>
                  <input type="checkbox" checked={isFixed} onChange={(e) => setIsFixed(e.target.checked)} className="h-6 w-6 accent-[var(--acc)] shrink-0" />
                </label>
              )}
              {editing && (
                <div className="flex gap-2 pt-1">
                  <button onClick={repeat} className="glass press h-12 flex-1 rounded-full flex items-center justify-center gap-2 text-[15px] font-medium">
                    <Icon.repeat /> Repetir hoy
                  </button>
                  <button onClick={remove} className="glass press h-12 flex-1 rounded-full text-bad text-[15px] font-medium">
                    Borrar
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Teclado numérico propio: siempre abierto, grande, con coma */}
      <div className="px-3 pt-3">
        <div className="grid grid-cols-3 gap-1.5">
          {keys.map((k) => (
            <button
              key={k}
              onClick={() => press(k)}
              aria-label={k === 'del' ? 'Borrar último número' : k === ',' ? 'Coma decimal' : k}
              className="key press h-[54px] rounded-[18px] text-[27px] font-[450] tnum grid place-items-center"
            >
              {k === 'del' ? <Icon.del /> : k}
            </button>
          ))}
        </div>
        <div className="px-0.5 pt-3 pb-3">
          <PrimaryButton onClick={save} disabled={!canSave}>
            {!cents ? 'Escribe el monto' : !categoryId ? 'Elige una categoría' : editing ? 'Guardar cambios' : `Guardar ${money(cents)}`}
          </PrimaryButton>
        </div>
      </div>
    </Sheet>
  )
}
