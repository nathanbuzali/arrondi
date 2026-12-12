import { haptic } from '../lib/haptics'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

/* ---------- Íconos de línea, dibujados a mano (sin librerías) ---------- */
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
export const Icon = {
  home: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" {...P}><path d="M4 10.5 12 4l8 6.5V20H4z" /><path d="M10 20v-5h4v5" /></svg>
  ),
  list: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" {...P}><path d="M8 6h12M8 12h12M8 18h12" /><circle cx="4" cy="6" r=".6" /><circle cx="4" cy="12" r=".6" /><circle cx="4" cy="18" r=".6" /></svg>
  ),
  trip: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="8.5" /><path d="m15.5 8.5-2 5-5 2 2-5z" /></svg>
  ),
  more: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" {...P}><circle cx="5.5" cy="12" r="1.2" /><circle cx="12" cy="12" r="1.2" /><circle cx="18.5" cy="12" r="1.2" /></svg>
  ),
  plus: () => (
    <svg width="28" height="28" viewBox="0 0 24 24" {...P} strokeWidth={2}><path d="M12 5v14M5 12h14" /></svg>
  ),
  back: () => (
    <svg width="22" height="22" viewBox="0 0 24 24" {...P}><path d="M15 5l-7 7 7 7" /></svg>
  ),
  chevron: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...P}><path d="m9 6 6 6-6 6" /></svg>
  ),
  search: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...P}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
  ),
  del: () => (
    <svg width="26" height="26" viewBox="0 0 24 24" {...P}><path d="M9 6h11v12H9l-6-6z" /><path d="m12 9.5 5 5M17 9.5l-5 5" /></svg>
  ),
  close: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" {...P}><path d="M6 6l12 12M18 6 6 18" /></svg>
  ),
  repeat: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...P}><path d="M4 12a8 8 0 0 1 14-5.3L20 9" /><path d="M20 4v5h-5" /><path d="M20 12a8 8 0 0 1-14 5.3L4 15" /><path d="M4 20v-5h5" /></svg>
  ),
}

/* ---------- Botón "?" de ayuda ---------- */
export function HelpButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="¿Qué estoy viendo?"
      className="h-11 w-11 shrink-0 grid place-items-center rounded-full border border-line text-soft text-[15px] active:bg-line"
    >
      ?
    </button>
  )
}

/* ---------- Encabezado de pantalla ---------- */
export function ScreenHeader({ title, subtitle, onHelp, onBack }: { title: string; subtitle?: string; onHelp?: () => void; onBack?: () => void }) {
  return (
    <header className="pt-safe px-6 flex items-start justify-between gap-3">
      <div className="flex items-start gap-1 min-w-0 pt-2">
        {onBack && (
          <button onClick={onBack} aria-label="Regresar" className="-ml-3 h-11 w-11 grid place-items-center text-ink">
            <Icon.back />
          </button>
        )}
        <div className="min-w-0 pt-[7px]">
          <h1 className="text-[22px] leading-tight font-semibold tracking-[-0.02em]">{title}</h1>
          {subtitle && <p className="text-[14px] text-soft mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {onHelp && <div className="pt-2"><HelpButton onClick={onHelp} /></div>}
    </header>
  )
}

/* ---------- Hoja que sube desde abajo ---------- */
export function Sheet({ open, onClose, children, label, tall }: { open: boolean; onClose: () => void; children: ReactNode; label: string; tall?: boolean }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Con una hoja abierta, los avisos se mueven arriba para no tapar el teclado.
    document.body.dataset.sheet = '1'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      delete document.body.dataset.sheet
    }
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label={label}>
      <div className="absolute inset-0 bg-[var(--scrim)] anim-fade" onClick={onClose} />
      <div
        className={`absolute inset-x-0 bottom-0 bg-bg rounded-t-[28px] anim-sheet flex flex-col pb-safe ${tall ? 'top-[max(env(safe-area-inset-top),16px)]' : 'max-h-[92dvh]'}`}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-line shrink-0" />
        {children}
      </div>
    </div>
  )
}

/* ---------- Avisos con "Deshacer" ---------- */
interface ToastMsg { id: number; text: string; undo?: () => void | Promise<void> }
const ToastCtx = createContext<(text: string, undo?: ToastMsg['undo']) => void>(() => {})
export const useToast = () => useContext(ToastCtx)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const show = useCallback((text: string, undo?: ToastMsg['undo']) => {
    window.clearTimeout(timer.current)
    setMsg({ id: Date.now(), text, undo })
    timer.current = window.setTimeout(() => setMsg(null), undo ? 6000 : 2600)
  }, [])
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <div key={msg.id} className="toast-wrap fixed inset-x-0 z-50 flex justify-center px-4 pointer-events-none">
          <div role="status" className="anim-toast pointer-events-auto flex items-center gap-4 rounded-2xl bg-ink text-bg pl-5 pr-2 py-2 min-h-[52px] shadow-lg max-w-md w-full">
            <span className="flex-1 text-[15px]">{msg.text}</span>
            {msg.undo && (
              <button
                className="h-11 px-4 rounded-xl font-semibold text-[15px] active:opacity-60"
                style={{ color: 'var(--bg)' }}
                onClick={async () => {
                  haptic('success')
                  await msg.undo?.()
                  setMsg({ id: Date.now(), text: 'Listo, se deshizo' })
                  window.clearTimeout(timer.current)
                  timer.current = window.setTimeout(() => setMsg(null), 2000)
                }}
              >
                <u>Deshacer</u>
              </button>
            )}
          </div>
        </div>
      )}
    </ToastCtx.Provider>
  )
}

/* ---------- Estado vacío que enseña qué hacer ---------- */
export function Empty({ emoji, title, text }: { emoji: string; title: string; text: string }) {
  return (
    <div className="px-8 py-14 text-center">
      <div className="text-[40px] mb-3" aria-hidden>{emoji}</div>
      <p className="text-[17px] font-medium">{title}</p>
      <p className="text-[15px] text-soft mt-1.5 leading-relaxed">{text}</p>
    </div>
  )
}

/* ---------- Filas de lista tipo ajustes ---------- */
export function Row({ children, onClick, danger }: { children: ReactNode; onClick?: () => void; danger?: boolean }) {
  const cls = `w-full min-h-[52px] flex items-center justify-between gap-3 px-4 py-3 text-left text-[16px] ${danger ? 'text-bad' : ''}`
  return onClick ? (
    <button className={`${cls} active:bg-line/50`} onClick={onClick}>{children}{!danger && <span className="text-soft"><Icon.chevron /></span>}</button>
  ) : (
    <div className={cls}>{children}</div>
  )
}

export function Group({ title, children, foot }: { title?: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <section className="mt-7">
      {title && <h2 className="label-up px-6 mb-2">{title}</h2>}
      <div className="mx-4 rounded-2xl border border-line bg-card divide-y divide-line overflow-hidden">{children}</div>
      {foot && <p className="px-6 mt-2 text-[13px] text-soft leading-relaxed">{foot}</p>}
    </section>
  )
}

export function Chip({ active, onClick, children, className = '' }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`h-11 shrink-0 rounded-full px-4 text-[15px] border transition-colors ${active ? 'bg-ink text-bg border-ink' : 'border-line bg-card text-ink active:bg-line'} ${className}`}
    >
      {children}
    </button>
  )
}

export function PrimaryButton({ children, onClick, disabled, className = '' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`h-14 w-full rounded-2xl bg-acc text-acc-ink text-[17px] font-semibold disabled:opacity-35 active:opacity-80 ${className}`}
    >
      {children}
    </button>
  )
}

/* ---------- Confirmación (en lugar del confirm() feo del navegador) ---------- */
export function Confirm({ open, title, text, confirmLabel, danger, onConfirm, onCancel }: {
  open: boolean; title: string; text: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center px-6" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-[var(--scrim)] anim-fade" onClick={onCancel} />
      <div className="relative w-full max-w-sm rounded-3xl bg-bg p-6 anim-fade">
        <h2 className="text-[19px] font-semibold tracking-[-0.01em]">{title}</h2>
        <div className="text-[15px] text-soft mt-2 leading-relaxed">{text}</div>
        <div className="mt-6 flex flex-col gap-2">
          <button onClick={onConfirm} className={`h-12 rounded-2xl font-semibold text-[16px] ${danger ? 'bg-bad text-white' : 'bg-acc text-acc-ink'}`}>{confirmLabel}</button>
          <button onClick={onCancel} className="h-12 rounded-2xl text-[16px] border border-line">Cancelar</button>
        </div>
      </div>
    </div>
  )
}
