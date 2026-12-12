import { ScreenHeader } from '../components/ui'

/** Borradores del semestre. En la Fase 3 se vuelven viajes de verdad (moneda, presupuesto, grupo). */
const PLANNED: [emoji: string, name: string, when: string, cur: string, hue: string][] = [
  ['🏔️', 'Esquí en los Alpes', '21–25 ene', 'CHF · EUR', '#5a8dee'],
  ['🎻', 'Viena', 'febrero', 'EUR', '#c9a24a'],
  ['🏛️', 'Roma', 'febrero', 'EUR', '#d0713f'],
  ['🌊', 'Portugal', 'marzo', 'EUR', '#2f9fb3'],
  ['💂', 'Londres', 'abril', 'GBP', '#c4413b'],
  ['🧱', 'Berlín', 'abril', 'EUR', '#7a7f8a'],
  ['🌲', 'Copenhague · Oslo · Estocolmo', 'mayo', 'DKK · NOK · SEK', '#3e8a68'],
  ['🌸', 'Excursiones de un día', 'Giverny, Honfleur, Cassel, Deauville', 'EUR', '#c26b9a'],
]

export function Trips({ onHelp }: { onHelp: () => void }) {
  return (
    <div className="pb-40">
      <ScreenHeader title="Viajes" subtitle="Tu semestre, en el mapa" onHelp={onHelp} />

      <div className="glass mx-4 mt-6 rounded-[26px] px-5 py-4">
        <p className="text-[14.5px] text-soft leading-relaxed">
          Cuando los tengas planeados, cada viaje tendrá <b className="text-ink font-semibold">su moneda, su presupuesto y sus cuentas con el grupo</b>, sin tocar tu Disponible de París. Mientras, registra lo de viaje con ✈️ Vuelos o 🛏️ Hospedaje y una nota.
        </p>
      </div>

      <ol className="mx-4 mt-6 relative">
        <span aria-hidden className="absolute left-[31px] top-6 bottom-6 w-px bg-[var(--line)]" />
        {PLANNED.map(([e, name, when, cur, hue], i) => (
          <li key={name} className="relative flex items-center gap-4 py-2 anim-rise" style={{ animationDelay: `${i * 40}ms` }}>
            <span
              className="relative z-10 h-[62px] w-[62px] shrink-0 rounded-[20px] grid place-items-center text-[28px] glass"
              style={{ background: `linear-gradient(150deg, color-mix(in srgb, ${hue} 30%, var(--glass)), color-mix(in srgb, ${hue} 8%, var(--glass)))` }}
              aria-hidden
            >
              {e}
            </span>
            <span className="flex-1 min-w-0">
              <span className="block label-up">{when}</span>
              <span className="block text-[17px] font-semibold tracking-[-0.02em] mt-1 leading-tight">{name}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="block text-[12px] font-semibold tracking-[0.04em] text-soft">{cur}</span>
              <span className="block serif text-[15px] text-soft mt-0.5">borrador</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
