import { useEffect, useRef, useState } from 'react'
import { db, uid, type Category, type PaymentMethod } from '../db'
import { backupFileName, BackupError, createBackup, parseBackup, restoreBackup, summarizeBackup, type Backup, type BackupSummary } from '../lib/backup'
import { toCSV } from '../lib/csv'
import { seedIfEmpty } from '../lib/seed'
import type { NumberStyle } from '../lib/money'
import { useCategories, usePaymentMethods, useSetting } from '../lib/hooks'
import { Confirm, Group, Icon, Row, ScreenHeader, useToast } from '../components/ui'
import { HELP, type HelpTopic } from '../components/Help'
import { BudgetPage } from './Budget'
import { haptic, hapticsEnabled, setHapticsEnabled } from '../lib/haptics'
import { applyConfig, ConfigError, parseConfig, summarizeConfig, type ConfigFile } from '../lib/config'
import { generateRecurring } from '../lib/recurring'
import { todayISO } from '../lib/dates'
import { useMoney } from '../lib/hooks'
import { Sheet } from '../components/ui'

type Page = 'root' | 'categories' | 'payments' | 'help' | 'budget'

/** Guarda un archivo: abre el menú de compartir del iPhone si se puede; si no, lo descarga. */
async function shareFile(name: string, content: string, type: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([content], name, { type })
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return 'downloaded'
}

export function More({ onHelp, onHelpTopic, initialPage = 'root' }: { onHelp: () => void; onHelpTopic: (t: HelpTopic) => void; initialPage?: Page }) {
  const [page, setPage] = useState<Page>(initialPage)
  if (page === 'budget') return <BudgetPage onBack={() => setPage('root')} onHelp={() => onHelpTopic('budget')} />
  if (page === 'categories') return <CategoriesPage onBack={() => setPage('root')} />
  if (page === 'payments') return <PaymentsPage onBack={() => setPage('root')} />
  if (page === 'help') return <HelpPage onBack={() => setPage('root')} onTopic={onHelpTopic} />
  return <MoreRoot onHelp={onHelp} go={setPage} onBackupHelp={() => onHelpTopic('backup')} />
}

function MoreRoot({ onHelp, go, onBackupHelp }: { onHelp: () => void; go: (p: Page) => void; onBackupHelp: () => void }) {
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [lastBackup, setLastBackup] = useSetting<number | null>('lastBackupAt', null)
  const [style, setStyle] = useSetting<NumberStyle>('numberStyle', 'mx')
  const [theme, setTheme] = useSetting<'auto' | 'light' | 'dark'>('theme', 'auto')
  const [vibra, setVibra] = useState(hapticsEnabled)
  const [pending, setPending] = useState<{ backup: Backup; summary: BackupSummary } | null>(null)
  const [wipeStep, setWipeStep] = useState(0)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [importOpen, setImportOpen] = useState(false)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  const exportBackup = async () => {
    const b = await createBackup(db)
    const res = await shareFile(backupFileName(), JSON.stringify(b, null, 1), 'application/json')
    if (res === 'cancelled') return
    await setLastBackup(Date.now())
    toast(res === 'shared' ? 'Respaldo listo ✓' : 'Respaldo descargado ✓')
  }

  const exportCSV = async () => {
    const csv = toCSV(await db.transactions.toArray(), await db.categories.toArray(), await db.paymentMethods.toArray())
    const res = await shareFile(backupFileName().replace('respaldo', 'movimientos').replace('.json', '.csv'), csv, 'text/csv')
    if (res !== 'cancelled') toast('Archivo para Excel listo ✓')
  }

  const pickFile = async (f?: File) => {
    if (!f) return
    try {
      const backup = parseBackup(await f.text())
      setPending({ backup, summary: summarizeBackup(backup) })
    } catch (e) {
      toast(e instanceof BackupError ? e.message : 'No se pudo leer el archivo.')
    } finally {
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const askPersist = async () => {
    const ok = await navigator.storage?.persist?.()
    setPersisted(!!ok)
    toast(ok ? 'Listo: el teléfono protegerá tus datos ✓' : 'El navegador no lo permitió; usa los respaldos')
  }

  const wipe = async () => {
    await db.transaction('rw', [db.transactions, db.categories, db.paymentMethods, db.settings, db.recurring], async () => {
      await Promise.all([db.transactions.clear(), db.categories.clear(), db.paymentMethods.clear(), db.settings.clear(), db.recurring.clear()])
    })
    await seedIfEmpty(db)
    setWipeStep(0)
    toast('Se borró todo. La app quedó como nueva.')
  }

  const s = pending?.summary
  const daysAgo = lastBackup ? Math.floor((Date.now() - lastBackup) / 86_400_000) : null

  return (
    <div className="pb-36">
      <ScreenHeader title="Más" onHelp={onHelp} />

      <Group title="Dinero">
        <Row onClick={() => go('budget')}>
          <span>
            <span className="block">Presupuesto y gastos fijos</span>
            <span className="block text-[13px] text-soft">Mensual, semestre, recurrentes, topes</span>
          </span>
        </Row>
        <Row onClick={() => setImportOpen(true)}>Importar configuración</Row>
      </Group>

      <Group
        title="Respaldo"
        foot={<>Tus datos viven solo en este teléfono. <button className="text-acc underline" onClick={onBackupHelp}>¿Por qué respaldar?</button></>}
      >
        <Row onClick={exportBackup}>
          <span>
            <span className="block">Exportar respaldo</span>
            <span className="block text-[13px] text-soft">
              {daysAgo === null ? 'Nunca has respaldado' : daysAgo === 0 ? 'Último: hoy' : `Último: hace ${daysAgo} ${daysAgo === 1 ? 'día' : 'días'}`}
            </span>
          </span>
        </Row>
        <Row onClick={() => fileRef.current?.click()}>Restaurar respaldo</Row>
        <Row onClick={exportCSV}>Exportar a Excel (CSV)</Row>
        {persisted === false && (
          <Row onClick={askPersist}>
            <span>
              <span className="block">Proteger mis datos</span>
              <span className="block text-[13px] text-soft">Pide al teléfono que no borre la app para liberar espacio</span>
            </span>
          </Row>
        )}
      </Group>
      <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />

      <Group title="Personalizar">
        <Row onClick={() => go('categories')}>Categorías</Row>
        <Row onClick={() => go('payments')}>Formas de pago</Row>
        <Row>
          <span>Formato de números</span>
          <select aria-label="Formato de números" value={style} onChange={(e) => setStyle(e.target.value as NumberStyle)} className="bg-transparent text-soft text-right h-11">
            <option value="mx">€1,234.50</option>
            <option value="eu">1 234,50 €</option>
          </select>
        </Row>
        <Row>
          <span>Apariencia</span>
          <select aria-label="Apariencia" value={theme} onChange={(e) => setTheme(e.target.value as 'auto' | 'light' | 'dark')} className="bg-transparent text-soft text-right h-11">
            <option value="auto">Automática</option>
            <option value="light">Clara</option>
            <option value="dark">Oscura</option>
          </select>
        </Row>
        <Row>
          <span>
            <span className="block">Vibración</span>
            <span className="block text-[13px] text-soft">Un toquecito al teclear, guardar o borrar</span>
          </span>
          <input
            type="checkbox"
            aria-label="Vibración"
            checked={vibra}
            onChange={(e) => { setHapticsEnabled(e.target.checked); setVibra(e.target.checked); if (e.target.checked) haptic('success') }}
            className="h-6 w-6 accent-[var(--acc)] shrink-0"
          />
        </Row>
      </Group>

      <Group title="Ayuda">
        <Row onClick={() => go('help')}>Preguntas frecuentes</Row>
      </Group>

      <Group foot="Borra gastos, ingresos y ajustes de este teléfono. No se puede deshacer: exporta un respaldo antes.">
        <Row danger onClick={() => setWipeStep(1)}>Borrar todos los datos</Row>
      </Group>

      <p className="text-center text-[12px] text-soft mt-10">Arrondi · versión {__APP_VERSION__} · sin servidor, sin cuentas, sin rastreadores</p>

      <ImportConfigSheet open={importOpen} onClose={() => setImportOpen(false)} />
      <Confirm
        open={!!pending}
        title="¿Restaurar este respaldo?"
        text={s && (
          <>
            Este respaldo tiene <b>{s.expenses} {s.expenses === 1 ? 'gasto' : 'gastos'}</b> y <b>{s.incomes} {s.incomes === 1 ? 'ingreso' : 'ingresos'}</b>
            {s.from ? <> del {s.from} al {s.to}</> : null}. Se creó el {new Date(s.exportedAt).toLocaleDateString('es-MX')}.<br /><br />
            <b>Reemplazará todo lo que hay ahora en la app.</b>
          </>
        )}
        confirmLabel="Reemplazar lo actual"
        danger
        onCancel={() => setPending(null)}
        onConfirm={async () => {
          if (!pending) return
          await restoreBackup(db, pending.backup)
          setPending(null)
          toast('Respaldo restaurado ✓')
        }}
      />
      <Confirm open={wipeStep === 1} title="¿Borrar todos los datos?" text="Se borrarán todos tus gastos, ingresos y ajustes de este teléfono." confirmLabel="Sí, continuar" danger onCancel={() => setWipeStep(0)} onConfirm={() => setWipeStep(2)} />
      <Confirm open={wipeStep === 2} title="Última confirmación" text="Esto NO se puede deshacer. ¿Seguro que ya exportaste un respaldo?" confirmLabel="Borrar todo para siempre" danger onCancel={() => setWipeStep(0)} onConfirm={wipe} />
    </div>
  )
}

/* ---------------- Importar configuración ---------------- */
function ImportConfigSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const money = useMoney()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [parsed, setParsed] = useState<ConfigFile | null>(null)
  const [error, setError] = useState('')
  const close = () => { setText(''); setParsed(null); setError(''); onClose() }
  const read = (t: string) => {
    try {
      setParsed(parseConfig(t))
      setError('')
    } catch (e) {
      setError(e instanceof ConfigError ? e.message : 'No se pudo leer.')
    }
  }
  return (
    <Sheet open={open} onClose={close} label="Importar configuración">
      <div className="overflow-y-auto px-6 pt-4 pb-8">
        <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Importar configuración</h2>
        <p className="text-[15px] text-soft mt-1.5 leading-relaxed">Agrega presupuesto, formas de pago, fijos y movimientos que te preparé. <b className="text-ink">No borra nada</b> de lo que ya tienes, y si lo importas dos veces no se duplica.</p>
        {!parsed ? (
          <>
            <button onClick={() => fileRef.current?.click()} className="mt-5 h-12 w-full rounded-2xl border border-line text-[16px]">Elegir archivo</button>
            <input ref={fileRef} type="file" accept="application/json,.json,text/plain" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (f) read(await f.text()) }} />
            <p className="text-center text-[13px] text-soft my-3">o pega el texto aquí</p>
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder='{"app":"arrondi-config", …}' className="w-full h-32 rounded-xl border border-line bg-card p-3 text-[14px] font-mono outline-none focus:border-acc" />
            {error && <p className="text-[14px] text-bad mt-2">{error}</p>}
            <button disabled={!text.trim()} onClick={() => read(text)} className="mt-3 h-12 w-full rounded-2xl bg-acc text-acc-ink font-semibold disabled:opacity-35">Revisar</button>
          </>
        ) : (
          <>
            <p className="label-up mt-5">Esto se va a agregar</p>
            <ul className="mt-2 border-t border-line">
              {summarizeConfig(parsed, (c) => money(c)).lines.map((l, i) => <li key={i} className="py-2.5 border-b border-line text-[15px]">{l}</li>)}
            </ul>
            <button
              className="mt-5 h-14 w-full rounded-2xl bg-acc text-acc-ink text-[17px] font-semibold"
              onClick={async () => {
                await applyConfig(parsed)
                const n = await generateRecurring(todayISO())
                close()
                toast(n ? `Configuración lista ✓ · ${n} movimientos registrados` : 'Configuración lista ✓')
              }}
            >
              Agregar a mi app
            </button>
            <button onClick={() => setParsed(null)} className="mt-2 h-12 w-full rounded-2xl border border-line">Cancelar</button>
          </>
        )}
      </div>
    </Sheet>
  )
}

/* ---------------- Categorías ---------------- */
function CategoriesPage({ onBack }: { onBack: () => void }) {
  const cats = useCategories()
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [edit, setEdit] = useState<Category | null>(null)
  const list = cats.filter((c) => c.kind === kind)

  const move = async (c: Category, dir: -1 | 1) => {
    const i = list.findIndex((x) => x.id === c.id)
    const other = list[i + dir]
    if (!other) return
    await db.transaction('rw', db.categories, async () => {
      await db.categories.update(c.id, { order: other.order })
      await db.categories.update(other.id, { order: c.order })
    })
  }

  return (
    <div className="pb-36">
      <ScreenHeader title="Categorías" subtitle="Toca una para cambiar su nombre o emoji" onBack={onBack} />
      <div className="px-6 mt-4 flex gap-2">
        {(['expense', 'income'] as const).map((k) => (
          <button key={k} onClick={() => setKind(k)} className={`h-11 px-4 rounded-full border text-[15px] ${kind === k ? 'bg-ink text-bg border-ink' : 'border-line'}`}>
            {k === 'expense' ? 'De gasto' : 'De ingreso'}
          </button>
        ))}
      </div>
      <div className="mx-4 mt-4 rounded-2xl border border-line bg-card divide-y divide-line overflow-hidden">
        {list.map((c, i) => (
          <div key={c.id} className={`flex items-center gap-2 pl-4 pr-1 min-h-[56px] ${c.hidden ? 'opacity-45' : ''}`}>
            <button className="flex-1 flex items-center gap-3 text-left py-3 min-w-0" onClick={() => setEdit(c)}>
              <span className="text-[20px] w-7 text-center">{c.emoji}</span>
              <span className="truncate">{c.name}</span>
            </button>
            <button aria-label={c.hidden ? 'Mostrar' : 'Ocultar'} onClick={() => db.categories.update(c.id, { hidden: !c.hidden })} className="h-11 px-2 text-[13px] text-soft">
              {c.hidden ? 'Mostrar' : 'Ocultar'}
            </button>
            <button aria-label="Subir" disabled={i === 0} onClick={() => move(c, -1)} className="h-11 w-9 text-soft disabled:opacity-20">↑</button>
            <button aria-label="Bajar" disabled={i === list.length - 1} onClick={() => move(c, 1)} className="h-11 w-9 text-soft disabled:opacity-20">↓</button>
          </div>
        ))}
      </div>
      <button
        className="mx-6 mt-4 h-12 w-[calc(100%-3rem)] rounded-2xl border border-dashed border-line text-[15px]"
        onClick={() => setEdit({ id: '', kind, name: '', emoji: '🏷️', color: '#8A8780', order: (list.at(-1)?.order ?? 0) + 1, hidden: false })}
      >
        + Nueva categoría
      </button>
      <p className="px-6 mt-3 text-[13px] text-soft leading-relaxed">Ocultar no borra nada: los movimientos de esa categoría se quedan, solo deja de aparecer al registrar.</p>
      {edit && <NameEditor
        title={edit.id ? 'Editar categoría' : 'Nueva categoría'}
        initialName={edit.name}
        initialEmoji={edit.emoji}
        onCancel={() => setEdit(null)}
        onSave={async (name, emoji) => {
          if (edit.id) await db.categories.update(edit.id, { name, emoji })
          else await db.categories.add({ ...edit, id: uid(), name, emoji })
          setEdit(null)
        }}
      />}
    </div>
  )
}

/* ---------------- Formas de pago ---------------- */
function PaymentsPage({ onBack }: { onBack: () => void }) {
  const pms = usePaymentMethods()
  const [edit, setEdit] = useState<PaymentMethod | null>(null)
  return (
    <div className="pb-36">
      <ScreenHeader title="Formas de pago" subtitle="Solo nombres. Nunca números de tarjeta." onBack={onBack} />
      <div className="mx-4 mt-5 rounded-2xl border border-line bg-card divide-y divide-line overflow-hidden">
        {pms.map((p) => (
          <div key={p.id} className={`flex items-center pl-4 pr-1 min-h-[56px] ${p.hidden ? 'opacity-45' : ''}`}>
            <button className="flex-1 text-left py-3" onClick={() => setEdit(p)}>{p.name}</button>
            <button onClick={() => db.paymentMethods.update(p.id, { hidden: !p.hidden })} className="h-11 px-3 text-[13px] text-soft">
              {p.hidden ? 'Mostrar' : 'Ocultar'}
            </button>
          </div>
        ))}
      </div>
      <button
        className="mx-6 mt-4 h-12 w-[calc(100%-3rem)] rounded-2xl border border-dashed border-line text-[15px]"
        onClick={() => setEdit({ id: '', name: '', order: (pms.at(-1)?.order ?? 0) + 1, hidden: false })}
      >
        + Nueva forma de pago
      </button>
      {edit && <NameEditor
        title={edit.id ? 'Editar forma de pago' : 'Nueva forma de pago'}
        initialName={edit.name}
        onCancel={() => setEdit(null)}
        onSave={async (name) => {
          if (/\d{6,}/.test(name.replace(/\s/g, ''))) return alert('Por seguridad, no escribas números de tarjeta. Usa un nombre como “Débito BBVA”.')
          if (edit.id) await db.paymentMethods.update(edit.id, { name })
          else await db.paymentMethods.add({ ...edit, id: uid(), name })
          setEdit(null)
        }}
      />}
    </div>
  )
}

function NameEditor({ title, initialName, initialEmoji, onSave, onCancel }: { title: string; initialName: string; initialEmoji?: string; onSave: (name: string, emoji: string) => void; onCancel: () => void }) {
  const [name, setName] = useState(initialName)
  const [emoji, setEmoji] = useState(initialEmoji ?? '')
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center px-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-[var(--scrim)]" onClick={onCancel} />
      <div className="relative w-full max-w-sm rounded-3xl bg-bg p-6">
        <h2 className="text-[19px] font-semibold">{title}</h2>
        <div className="flex gap-2 mt-4">
          {initialEmoji !== undefined && (
            <input aria-label="Emoji" value={emoji} onChange={(e) => setEmoji(e.target.value)} className="w-14 h-12 rounded-xl border border-line bg-card text-center text-[22px]" />
          )}
          <input aria-label="Nombre" autoFocus value={name} onChange={(e) => setName(e.target.value)} className="flex-1 min-w-0 h-12 rounded-xl border border-line bg-card px-4 outline-none focus:border-acc" />
        </div>
        <div className="mt-5 flex flex-col gap-2">
          <button disabled={!name.trim()} onClick={() => onSave(name.trim(), emoji.trim() || '🏷️')} className="h-12 rounded-2xl bg-acc text-acc-ink font-semibold disabled:opacity-35">Guardar</button>
          <button onClick={onCancel} className="h-12 rounded-2xl border border-line">Cancelar</button>
        </div>
      </div>
    </div>
  )
}

/* ---------------- Ayuda ---------------- */
const FAQ: { q: string; a: string }[] = [
  { q: '¿Cómo registro un gasto rápido?', a: 'Toca el + grande de abajo, escribe el monto en el teclado, toca una categoría y Guardar. Las categorías que más usas aparecen primero. La forma de pago se queda con la última que usaste.' },
  { q: '¿Me equivoqué, cómo lo arreglo?', a: 'Justo después de guardar aparece un aviso con “Deshacer”. Si ya pasó, ve a Movimientos, toca el gasto y cámbialo o bórralo.' },
  { q: '¿Qué es un gasto fijo?', a: 'Algo que pagas cada mes sí o sí: Navigo, plan del teléfono. Los defines una vez en Más → Presupuesto y se registran solos. No cuentan contra tu “Disponible hoy” (porque ya sabes que vienen), pero sí contra el total del semestre.' },
  { q: '¿Cómo se calcula el “Disponible hoy”?', a: 'Presupuesto del mes − lo que gastaste antes de hoy, dividido entre los días que quedan del mes (contando hoy), menos lo que ya gastaste hoy. Si un día gastas poco, los siguientes te toca más; si gastas mucho, se reparte. Toca el número en Inicio para verlo con tus cifras reales.' },
  { q: '¿Qué es “Antes de París”?', a: 'Todo lo que tenga fecha anterior a tu llegada (2 de enero): vuelo, escuela, compras para el viaje. Se suma aparte para que no te arruine el presupuesto de enero. Puedes cambiar la fecha en Más → Presupuesto.' },
  { q: '¿Por qué enero y mayo tienen menos presupuesto?', a: 'Porque no estás el mes completo: llegas el 2 de enero (30 de 31 días) y te vas el 15 de mayo (15 de 31). Cada uno recibe la parte proporcional de tu presupuesto mensual.' },
  { q: '¿Qué es “Pagado por mis papás”?', a: 'Una forma de pago para lo que pagan ellos directo (renta, vuelo, escuela). Se registra para que sepas cuánto cuesta tu intercambio, pero no se resta de tu presupuesto ni de tu “Disponible hoy”.' },
  { q: '¿Qué pasa si pierdo el teléfono?', a: 'Si exportaste un respaldo, no pasa nada: instalas Arrondi en el teléfono nuevo, vas a Más → Restaurar respaldo y eliges el archivo. Por eso conviene respaldar cada semana.' },
  { q: '¿Funciona sin internet?', a: 'Sí. Una vez instalada, abre y guarda gastos en modo avión, en el metro o en los Alpes. Lo único que usará internet (en la siguiente versión) es el tipo de cambio.' },
  { q: '¿Cómo actualizo la app?', a: 'Solo ábrela con internet. Si hay una versión nueva, verás un aviso arriba: “Hay una versión nueva — Actualizar”. Nunca se actualiza sola mientras registras algo.' },
  { q: '¿Alguien más ve mis datos?', a: 'No. No hay servidor, cuenta ni rastreadores. La dirección de la app es pública porque solo contiene el programa vacío, como una app en la App Store; tus gastos viven dentro de tu teléfono.' },
]

function HelpPage({ onBack, onTopic }: { onBack: () => void; onTopic: (t: HelpTopic) => void }) {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <div className="pb-36">
      <ScreenHeader title="Preguntas frecuentes" onBack={onBack} />
      <div className="mx-6 mt-4 border-t border-line">
        {FAQ.map((f, i) => (
          <div key={i} className="border-b border-line">
            <button onClick={() => setOpen(open === i ? null : i)} className="w-full min-h-[56px] py-3 flex items-center justify-between gap-3 text-left text-[16px]" aria-expanded={open === i}>
              <span>{f.q}</span>
              <span className={`text-soft transition-transform ${open === i ? 'rotate-90' : ''}`}><Icon.chevron /></span>
            </button>
            {open === i && <p className="pb-4 text-[15px] text-soft leading-relaxed anim-fade">{f.a}</p>}
          </div>
        ))}
      </div>
      <h2 className="label-up px-6 mt-8 mb-2">Ayuda de cada pantalla</h2>
      <div className="mx-4 rounded-2xl border border-line bg-card divide-y divide-line overflow-hidden">
        {(['home', 'budget', 'movements', 'trips', 'backup'] as const).map((t) => (
          <Row key={t} onClick={() => onTopic(t)}>{HELP[t].title}</Row>
        ))}
      </div>
    </div>
  )
}
