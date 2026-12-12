import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

/* ---------- Íconos de línea, dibujados a mano (sin librerías) ---------- */
const P = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
type IP = { bold?: boolean }
const w = (bold?: boolean) => ({ ...P, strokeWidth: bold ? 2.1 : 1.7 })
export const Icon = {
  home: ({ bold }: IP = {}) => (
    <svg width="24" height="24" viewBox="0 0 24 24" {...w(bold)}><path d="M3.8 10.3 12 3.8l8.2 6.5v8.2a1.7 1.7 0 0 1-1.7 1.7H5.5a1.7 1.7 0 0 1-1.7-1.7z" /><path d="M9.6 20.2v-5.4h4.8v5.4" /></svg>
  ),
  list: ({ bold }: IP = {}) => (
    <svg width="24" height="24" viewBox="0 0 24 24" {...w(bold)}><path d="M9 6.5h11M9 12h11M9 17.5h11" /><circle cx="4.6" cy="6.5" r="1" fill="currentColor" stroke="none" /><circle cx="4.6" cy="12" r="1" fill="currentColor" stroke="none" /><circle cx="4.6" cy="17.5" r="1" fill="currentColor" stroke="none" /></svg>
  ),
  trip: ({ bold }: IP = {}) => (
    <svg width="24" height="24" viewBox="0 0 24 24" {...w(bold)}><circle cx="12" cy="12" r="8.6" /><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z" /></svg>
  ),
  more: ({ bold }: IP = {}) => (
    <svg width="24" height="24" viewBox="0 0 24 24" {...w(bold)}><circle cx="5.5" cy="12" r="1.25" fill="currentColor" /><circle cx="12" cy="12" r="1.25" fill="currentColor" /><circle cx="18.5" cy="12" r="1.25" fill="currentColor" /></svg>
  ),
  plus: () => (
    <svg width="28" height="28" viewBox="0 0 24 24" {...P} strokeWidth={2.2}><path d="M12 5v14M5 12h14" /></svg>
  ),
  back: () => (
    <svg width="22" height="22" viewBox="0 0 24 24" {...P} strokeWidth={2}><path d="M15 5l-7 7 7 7" /></svg>
  ),
  chevron: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" {...P} strokeWidth={2}><path d="m9 6 6 6-6 6" /></svg>
  ),
  search: () => (
    <svg width="19" height="19" viewBox="0 0 24 24" {...P} strokeWidth={2}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></svg>
  ),
  del: () => (
    <svg width="26" height="26" viewBox="0 0 24 24" {...P}><path d="M9 6h10.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H9l-6-6z" /><path d="m12.2 9.5 5 5M17.2 9.5l-5 5" /></svg>
  ),
  close: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...P} strokeWidth={2.2}><path d="M6 6l12 12M18 6 6 18" /></svg>
  ),
  repeat: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...P}><path d="M4 12a8 8 0 0 1 14-5.3L20 9" /><path d="M20 4v5h-5" /><path d="M20 12a8 8 0 0 1-14 5.3L4 15" /><path d="M4 20v-5h5" /></svg>
  ),
}

/* ---------- Botón "?" de ayuda ---------- */
export function HelpButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="¿Qué estoy viendo?" className="glass press h-11 w-11 shrink-0 grid place-items-center rounded-full text-soft text-[16px] font-medium">
      ?
    </button>
  )
}

/* ---------- Encabezado de pantalla ---------- */
export function ScreenHeader({ title, subtitle, onHelp, onBack }: { title: string; subtitle?: string; onHelp?: () => void; onBack?: () => void }) {
  return (
    <header className="pt-safe px-5">
      <div className="flex items-center justify-between h-12 mt-1">
        {onBack ? (
          <button onClick={onBack} aria-label="Regresar" className="glass press h-11 w-11 grid place-items-center rounded-full text-ink">
            <Icon.back />
          </button>
        ) : <span />}
        {onHelp && <HelpButton onClick={onHelp} />}
      </div>
      <div className="px-1 mt-3">
        <h1 className="display text-[40px] leading-[1.02]">{title}</h1>
        {subtitle && <p className="serif text-[19px] text-soft mt-1">{subtitle}</p>}
      </div>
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
      <div className="absolute inset-0 bg-[var(--scrim)] anim-fade backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={`glass-strong absolute inset-x-0 bottom-0 mx-auto max-w-[560px] rounded-t-[34px] anim-sheet flex flex-col pb-safe border-b-0 ${tall ? 'top-[max(env(safe-area-inset-top),16px)]' : 'max-h-[93dvh]'}`}
      >
        <div className="mx-auto mt-2.5 h-[5px] w-10 rounded-full bg-[var(--soft)] opacity-35 shrink-0" />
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
          <div role="status" className="glass-dark anim-toast pointer-events-auto flex items-center gap-3 rounded-full pl-5 pr-1.5 py-1.5 min-h-[52px] max-w-md w-full">
            <span className="flex-1 text-[15px] font-medium">{msg.text}</span>
            {msg.undo && (
              <button
                className="press h-10 px-4 rounded-full bg-white/14 font-semibold text-[14px]"
                onClick={async () => {
                  await msg.undo?.()
                  setMsg({ id: Date.now(), text: 'Listo, se deshizo' })
                  window.clearTimeout(timer.current)
                  timer.current = window.setTimeout(() => setMsg(null), 2000)
                }}
              >
                Deshacer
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
    <div className="px-8 py-12 text-center anim-rise">
      <div className="glass mx-auto h-20 w-20 rounded-[26px] grid place-items-center text-[38px] mb-5" aria-hidden>{emoji}</div>
      <p className="serif text-[26px] leading-tight">{title}</p>
      <p className="text-[15px] text-soft mt-2 leading-relaxed max-w-[300px] mx-auto">{text}</p>
    </div>
  )
}

/* ---------- Filas de lista tipo ajustes ---------- */
export function Row({ children, onClick, danger }: { children: ReactNode; onClick?: () => void; danger?: boolean }) {
  const cls = `w-full min-h-[54px] flex items-center justify-between gap-3 px-4 py-3 text-left text-[16px] ${danger ? 'text-bad font-medium' : ''}`
  return onClick ? (
    <button className={`${cls} active:bg-[var(--track)] transition-colors`} onClick={onClick}>{children}{!danger && <span className="text-soft opacity-70"><Icon.chevron /></span>}</button>
  ) : (
    <div className={cls}>{children}</div>
  )
}

export function Group({ title, children, foot }: { title?: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <section className="mt-8">
      {title && <h2 className="label-up px-6 mb-2.5">{title}</h2>}
      <div className="glass mx-4 rounded-[24px] rows overflow-hidden">{children}</div>
      {foot && <p className="px-6 mt-2.5 text-[13px] text-soft leading-relaxed">{foot}</p>}
    </section>
  )
}

export function Chip({ active, onClick, children, className = '' }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`press h-11 shrink-0 rounded-full px-4 text-[15px] transition-all ${active ? 'liquid font-medium' : 'glass text-ink'} ${className}`}
    >
      {children}
    </button>
  )
}

export function PrimaryButton({ children, onClick, disabled, className = '' }: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string }) {
  return (
    <button onClick={onClick} disabled={disabled} className={`liquid press h-[58px] w-full rounded-full text-[17px] font-semibold tracking-[-0.01em] ${className}`}>
      {children}
    </button>
  )
}

export function SecondaryButton({ children, onClick, className = '' }: { children: ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button onClick={onClick} className={`glass press h-12 w-full rounded-full text-[16px] font-medium ${className}`}>{children}</button>
  )
}

/* ---------- Confirmación (en lugar del confirm() feo del navegador) ---------- */
export function Confirm({ open, title, text, confirmLabel, danger, onConfirm, onCancel }: {
  open: boolean; title: string; text: ReactNode; confirmLabel: string; danger?: boolean; onConfirm: () => void; onCancel: () => void
}) {
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center px-6" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-[var(--scrim)] anim-fade backdrop-blur-[2px]" onClick={onCancel} />
      <div className="glass-strong relative w-full max-w-sm rounded-[32px] p-6 anim-pop">
        <h2 className="serif text-[28px] leading-tight">{title}</h2>
        <div className="text-[15px] text-soft mt-2 leading-relaxed">{text}</div>
        <div className="mt-6 flex flex-col gap-2">
          <button onClick={onConfirm} className={`press h-12 rounded-full font-semibold text-[16px] ${danger ? 'bg-bad text-white' : 'liquid'}`}>{confirmLabel}</button>
          <SecondaryButton onClick={onCancel}>Cancelar</SecondaryButton>
        </div>
      </div>
    </div>
  )
}

/* ---------- Número que "cuenta" hasta su valor (respeta reducir movimiento) ---------- */
export function useCountUp(target: number, ms = 700): number {
  const [v, setV] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const start = from.current
    if (reduce || start === target) { setV(target); from.current = target; return }
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms)
      const e = 1 - Math.pow(1 - k, 4)
      setV(Math.round(start + (target - start) * e))
      if (k < 1) raf = requestAnimationFrame(tick)
      else from.current = target
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); from.current = target }
  }, [target, ms])
  return v
}
