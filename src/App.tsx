import { haptic } from './lib/haptics'
import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { db, type Tx } from './db'
import { seedIfEmpty } from './lib/seed'
import { generateRecurring } from './lib/recurring'
import { useSetting, useToday } from './lib/hooks'
import { Icon, ToastProvider } from './components/ui'
import { AddSheet } from './components/AddSheet'
import { HelpSheet, type HelpTopic } from './components/Help'
import { Home } from './screens/Home'
import { Movements } from './screens/Movements'
import { Trips } from './screens/Trips'
import { More } from './screens/More'

type Tab = 'home' | 'movements' | 'trips' | 'more'

function UpdateBanner() {
  // Cuando publico una versión nueva, NO se cambia sola: te aviso y tú decides cuándo.
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW()
  if (!needRefresh) return null
  return (
    <div className="fixed inset-x-0 top-0 z-50 pt-safe px-4 anim-fade">
      <div className="mt-2 flex items-center gap-3 rounded-2xl bg-ink text-bg pl-4 pr-2 py-2 shadow-lg">
        <span className="flex-1 text-[15px]">Hay una versión nueva</span>
        <button onClick={() => setNeedRefresh(false)} className="h-10 px-3 text-[14px] opacity-70">Luego</button>
        <button onClick={() => updateServiceWorker(true)} className="h-10 px-4 rounded-xl bg-acc text-acc-ink font-semibold text-[15px]">Actualizar</button>
      </div>
    </div>
  )
}

export default function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [sheet, setSheet] = useState<{ open: boolean; editing: Tx | null }>({ open: false, editing: null })
  const [help, setHelp] = useState<HelpTopic | null>(null)
  const [theme] = useSetting<'auto' | 'light' | 'dark'>('theme', 'auto')
  const [moreKey, setMoreKey] = useState(0)
  const [morePage, setMorePage] = useState<'root' | 'budget'>('root')
  const today = useToday()

  // Registra los fijos e ingresos recurrentes que ya tocaban (al abrir y al cambiar de día).
  useEffect(() => {
    seedIfEmpty(db).then(() => generateRecurring(today)).catch(() => {})
  }, [today])

  useEffect(() => {
    // Pedimos al navegador que no borre los datos para liberar espacio (si lo permite, sin preguntarte).
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
  }, [theme])

  const edit = (t: Tx) => setSheet({ open: true, editing: t })
  const go = (t: Tab, page: 'root' | 'budget' = 'root') => {
    haptic()
    setMorePage(page)
    if (t === 'more') setMoreKey((k) => k + 1) // tocar "Más" otra vez regresa al menú
    setTab(t)
    window.scrollTo(0, 0)
  }

  const tabs: { id: Tab; label: string; icon: () => React.ReactNode }[] = [
    { id: 'home', label: 'Inicio', icon: Icon.home },
    { id: 'movements', label: 'Movimientos', icon: Icon.list },
    { id: 'trips', label: 'Viajes', icon: Icon.trip },
    { id: 'more', label: 'Más', icon: Icon.more },
  ]

  return (
    <ToastProvider>
      <UpdateBanner />
      <main className="mx-auto max-w-[520px] min-h-full">
        {tab === 'home' && <Home onHelp={() => setHelp('home')} onEdit={edit} onGoBackup={() => go('more')} onGoMovements={() => go('movements')} onGoBudget={() => go('more', 'budget')} />}
        {tab === 'movements' && <Movements onHelp={() => setHelp('movements')} onEdit={edit} />}
        {tab === 'trips' && <Trips onHelp={() => setHelp('trips')} />}
        {tab === 'more' && <More key={moreKey} initialPage={morePage} onHelp={() => setHelp('more')} onHelpTopic={setHelp} />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 bg-bg/95 backdrop-blur border-t border-line pb-safe" aria-label="Navegación principal">
        <div className="mx-auto max-w-[520px] grid grid-cols-5 items-start h-[64px]">
          {tabs.slice(0, 2).map((t) => <TabButton key={t.id} {...t} active={tab === t.id} onClick={() => go(t.id)} />)}
          <div className="grid place-items-center">
            <button
              onClick={() => { haptic(); setSheet({ open: true, editing: null }) }}
              aria-label="Registrar gasto o ingreso"
              className="-mt-6 h-[64px] w-[64px] rounded-full bg-acc text-acc-ink grid place-items-center shadow-[0_8px_24px_rgba(31,59,214,0.35)] active:scale-95 transition-transform"
            >
              <Icon.plus />
            </button>
          </div>
          {tabs.slice(2).map((t) => <TabButton key={t.id} {...t} active={tab === t.id} onClick={() => go(t.id)} />)}
        </div>
      </nav>

      <AddSheet open={sheet.open} editing={sheet.editing} onClose={() => setSheet({ open: false, editing: null })} />
      <HelpSheet topic={help} onClose={() => setHelp(null)} />
    </ToastProvider>
  )
}

function TabButton({ label, icon: I, active, onClick }: { label: string; icon: () => React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-current={active ? 'page' : undefined} className={`h-[64px] flex flex-col items-center justify-center gap-1 text-[11px] ${active ? 'text-ink font-semibold' : 'text-soft'}`}>
      <I />
      {label}
    </button>
  )
}
