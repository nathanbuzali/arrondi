import type { ReactNode } from 'react'
import { Sheet } from './ui'

export type HelpTopic = 'home' | 'movements' | 'trips' | 'more' | 'backup' | 'budget'

const H = ({ children }: { children: ReactNode }) => <h3 className="text-[17px] font-semibold mt-6 mb-1.5 tracking-[-0.01em]">{children}</h3>
const Pp = ({ children }: { children: ReactNode }) => <p className="text-[15px] leading-relaxed text-ink/85 mt-2">{children}</p>

export const HELP: Record<HelpTopic, { title: string; body: ReactNode }> = {
  home: {
    title: 'Inicio',
    body: (
      <>
        <Pp>Aquí ves en 3 segundos cómo vas.</Pp>
        <H>Disponible hoy</H>
        <Pp>Lo que puedes gastar hoy en el día a día sin arruinar el mes. Se calcula así: <b>(presupuesto del mes − lo que gastaste antes de hoy) ÷ días que quedan del mes contando hoy</b>, y a eso se le resta lo que ya gastaste hoy.</Pp>
        <Pp>Ejemplo: en febrero tienes €1,000. Al 10 llevas €320 gastados. Quedan €680 para 19 días: te tocan €35.79 hoy. Si ya gastaste €6 en un café, tu Disponible hoy es €29.79.</Pp>
        <Pp>Toca el número para ver la cuenta con tus cifras reales. Verde = vas bien; ámbar = hoy te queda poco; rojo = te pasaste (y mañana se reparte entre los días que quedan).</Pp>
        <H>Barra del mes</H>
        <Pp>Lo azul es lo que llevas gastado. La rayita negra marca dónde “deberías” ir hoy si gastaras parejo. Si lo azul pasa la rayita, vas más rápido de lo planeado.</Pp>
        <H>Proyección</H>
        <Pp>(Lo que llevas ÷ días transcurridos) × días del mes. Te dice cómo cerrarías el mes si sigues a este ritmo.</Pp>
        <H>Semestre</H>
        <Pp>Todo lo que sale de TU dinero durante el intercambio (día a día, fijos y viajes) contra tu total del semestre. Lo que pagan tus papás directo no se resta.</Pp>
        <H>Qué NO cuenta en el Disponible hoy</H>
        <Pp>Gastos fijos (Navigo, teléfono), lo “Pagado por mis papás” y lo de antes de París.</Pp>
      </>
    ),
  },
  budget: {
    title: 'Presupuesto',
    body: (
      <>
        <Pp><b>Al mes, en el día a día:</b> lo que puedes gastar en comida, cafés, salidas, compras y transporte suelto. Es lo que alimenta tu Disponible hoy.</Pp>
        <Pp><b>Total del semestre:</b> todo lo que sale de tu dinero durante el intercambio, viajes incluidos.</Pp>
        <H>Meses incompletos</H>
        <Pp>Llegas el 2 de enero y te vas el 15 de mayo: esos meses reciben solo la parte de los días que estás (enero 30/31, mayo 15/31).</Pp>
        <H>Fijos y recurrentes</H>
        <Pp>Defínelos una vez y se registran solos el día que toca. Si borras uno que se registró solo, no vuelve a aparecer ese mes.</Pp>
        <H>Lo que sobra</H>
        <Pp>Al empezar cada mes, si te sobró dinero, eliges: pasarlo al mes nuevo (más Disponible hoy) o guardarlo en tu colchón.</Pp>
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
