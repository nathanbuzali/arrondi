import { ScreenHeader } from '../components/ui'

const PLANNED = [
  ['🏔️', 'Esquí en los Alpes', '21–25 ene · CHF o EUR'],
  ['🎻', 'Viena', 'febrero · EUR'],
  ['🏛️', 'Roma', 'febrero · EUR'],
  ['🌊', 'Portugal', 'marzo · EUR'],
  ['💂', 'Londres', 'abril · GBP'],
  ['🧱', 'Berlín', 'abril · EUR'],
  ['🌲', 'Copenhague · Oslo · Estocolmo', 'mayo · DKK, NOK, SEK'],
  ['🌸', 'Excursiones de un día', 'Giverny, Honfleur, Cassel, Deauville'],
]

export function Trips({ onHelp }: { onHelp: () => void }) {
  return (
    <div className="pb-36">
      <ScreenHeader title="Viajes" subtitle="Llega en la próxima fase, antes del esquí" onHelp={onHelp} />
      <p className="px-6 mt-5 text-[15px] text-soft leading-relaxed">
        Cada viaje tendrá su moneda, su presupuesto y sus cuentas con el grupo. Por ahora, los gastos de viaje regístralos con su categoría (✈️ Vuelos, 🛏️ Hospedaje) y una nota.
      </p>
      <div className="mx-6 mt-5 border-t border-line">
        {PLANNED.map(([e, name, meta]) => (
          <div key={name} className="flex items-center gap-3 py-3.5 border-b border-line">
            <span className="w-7 text-center text-[20px]" aria-hidden>{e}</span>
            <span className="flex-1">
              <span className="block text-[16px]">{name}</span>
              <span className="block text-[13px] text-soft">{meta}</span>
            </span>
            <span className="text-[12px] text-soft border border-line rounded-full px-2.5 py-1">borrador</span>
          </div>
        ))}
      </div>
    </div>
  )
}
