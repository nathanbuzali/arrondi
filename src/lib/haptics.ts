/**
 * Vibración ("háptica") al tocar ciertas cosas.
 *
 * - Android/Chrome: usa navigator.vibrate.
 * - iPhone: Safari no tiene navigator.vibrate, pero desde iOS 18 un interruptor
 *   nativo (<input type="checkbox" switch>) da un "tic" al cambiar. Se usa uno
 *   invisible: tocar su etiqueta produce el tic. Solo funciona dentro de un toque
 *   real del usuario, así que se llama desde los onClick.
 * - Si el teléfono no puede, no pasa nada (nunca da error).
 * - Se puede apagar en Más → Vibración (setting 'haptics' en localStorage, por rapidez).
 */
type Kind = 'tap' | 'success' | 'warning'

let label: HTMLLabelElement | null = null

function iosTick() {
  if (!label) {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    input.id = 'arrondi-haptic'
    input.tabIndex = -1
    input.setAttribute('aria-hidden', 'true')
    label = document.createElement('label')
    label.htmlFor = input.id
    label.setAttribute('aria-hidden', 'true')
    const box = document.createElement('div')
    box.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-10px;top:0'
    box.append(input, label)
    document.body.appendChild(box)
  }
  label.click()
}

export function hapticsEnabled(): boolean {
  try { return localStorage.getItem('arrondi-haptics') !== 'off' } catch { return true }
}
export function setHapticsEnabled(on: boolean) {
  try { localStorage.setItem('arrondi-haptics', on ? 'on' : 'off') } catch { /* sin almacenamiento */ }
}

export function haptic(kind: Kind = 'tap') {
  if (!hapticsEnabled()) return
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'tap' ? 8 : kind === 'success' ? [12, 60, 18] : [30, 50, 30])
      return
    }
    iosTick()
    // En iPhone, un segundo tic corto hace que "guardado" se sienta distinto a un toque normal.
    if (kind !== 'tap') setTimeout(iosTick, 90)
  } catch { /* nada */ }
}
