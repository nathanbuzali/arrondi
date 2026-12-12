import type { ReactNode } from 'react'
import { Sheet } from './ui'

export type HelpTopic = 'home' | 'movements' | 'trips' | 'more' | 'backup'

const H = ({ children }: { children: ReactNode }) => <h3 className="text-[17px] font-semibold mt-6 mb-1.5 tracking-[-0.01em]">{children}</h3>
const Pp = ({ children }: { children: ReactNode }) => <p className="text-[15px] leading-relaxed text-ink/85 mt-2">{children}</p>

export const HELP: Record<HelpTopic, { title: string; body: ReactNode }> = {
  home: {
    title: 'Inicio',
    body: (
      <>
        <Pp>Aquí ves de un vistazo cómo vas.</Pp>
        <H>“Gastado en este mes”</H>
        <Pp>Es la suma de todos tus <b>gastos</b> con fecha de este mes, en euros. Los ingresos (lo que te depositan) no se restan aquí: se muestran aparte.</Pp>
        <H>“Antes de París”</H>
        <Pp>Todo lo que tenga fecha anterior al 30 de diciembre de 2026 (vuelo, visa, compras para el viaje) se junta en su propio apartado. Cuenta en lo que te costó el intercambio, pero no en el mes de enero.</Pp>
        <H>¿Y el “Disponible hoy”?</H>
        <Pp>Llega en la siguiente versión, cuando configures tu presupuesto. Te dirá cuánto puedes gastar hoy sin arruinar el mes.</Pp>
      </>
    ),
  },
  movements: {
    title: 'Movimientos',
    body: (
      <>
        <Pp>Todos tus gastos e ingresos, del más nuevo al más viejo, agrupados por día. Junto a cada día aparece lo que gastaste ese día.</Pp>
        <H>Editar, borrar o repetir</H>
        <Pp>Toca cualquier movimiento para cambiarlo. Ahí mismo puedes <b>borrarlo</b> o <b>repetirlo hoy</b> (ideal para el café de diario). Si borras algo sin querer, toca <b>Deshacer</b> en el aviso de abajo.</Pp>
        <H>Buscar y filtrar</H>
        <Pp>Escribe en el buscador (busca en notas y categorías) o usa los filtros. Arriba ves cuánto suman los movimientos que estás viendo.</Pp>
      </>
    ),
  },
  trips: {
    title: 'Viajes',
    body: (
      <>
        <Pp>Aquí vivirán tus viajes: Alpes, Viena, Roma, Portugal, Londres, Berlín, Escandinavia y las excursiones de un día.</Pp>
        <Pp>Cada viaje tendrá su moneda y su propio presupuesto. Cuando la fecha de hoy caiga dentro de un viaje, la app cambiará sola a la moneda de ese país y etiquetará tus gastos con el viaje.</Pp>
        <Pp>Llega en la Fase 3, justo antes del esquí del 21 de enero.</Pp>
      </>
    ),
  },
  more: {
    title: 'Más',
    body: (
      <>
        <Pp>Ajustes, respaldos y ayuda.</Pp>
        <H>Respaldo</H>
        <Pp>Tus datos viven solo en este teléfono. Un respaldo es una copia en un archivo que tú guardas donde quieras (iCloud, Archivos, WhatsApp). Si pierdes el teléfono, con ese archivo recuperas todo.</Pp>
        <H>Exportar a Excel</H>
        <Pp>Genera un archivo .csv que se abre en Excel, Numbers o Google Sheets.</Pp>
      </>
    ),
  },
  backup: {
    title: '¿Por qué respaldar?',
    body: (
      <>
        <Pp>Arrondi no tiene servidor ni cuenta: tus gastos <b>nunca salen de tu teléfono</b>. Eso es bueno para tu privacidad, pero significa que nadie más tiene una copia.</Pp>
        <H>¿Cuándo podría perder datos?</H>
        <Pp>Si pierdes o cambias el teléfono, si borras la app de la pantalla de inicio, o si borras los “datos de sitios web” de Safari. Es raro, pero puede pasar.</Pp>
        <H>Cómo protegerte</H>
        <Pp>Una vez por semana toca <b>Exportar respaldo</b> y guarda el archivo en iCloud Drive o mándatelo por WhatsApp. Te toma 10 segundos. La app te recuerda si pasan más de 7 días.</Pp>
        <H>Cómo restaurar</H>
        <Pp>En el teléfono nuevo, instala Arrondi, ve a Más → Restaurar respaldo y elige el archivo. Te muestra qué contiene antes de reemplazar nada.</Pp>
      </>
    ),
  },
}

export function HelpSheet({ topic, onClose }: { topic: HelpTopic | null; onClose: () => void }) {
  const h = topic ? HELP[topic] : null
  return (
    <Sheet open={!!h} onClose={onClose} label={h ? `Ayuda: ${h.title}` : 'Ayuda'}>
      {h && (
        <div className="overflow-y-auto px-6 pt-4 pb-8">
          <p className="label-up">Ayuda</p>
          <h2 className="text-[26px] font-semibold tracking-[-0.02em] mt-1">{h.title}</h2>
          {h.body}
          <button onClick={onClose} className="mt-8 h-12 w-full rounded-2xl border border-line text-[16px]">Entendido</button>
        </div>
      )}
    </Sheet>
  )
}
