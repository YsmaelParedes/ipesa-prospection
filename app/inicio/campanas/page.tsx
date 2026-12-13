import type { Metadata } from 'next'
import { breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { TRIAL_DAYS } from '@/lib/planCatalog'
import { Bullets, CtaBand, Ic, MoreLink, PageHero, SectionHead } from '../_ui'
import { SingleDemo } from '../demos/DemoTabs'
import { QuotaMock, ResultsMock, TemplatesMock } from './mocks'
import s from '../inicio.module.css'

export const metadata: Metadata = pageMeta({
  title: `Campañas de WhatsApp para tu tienda · ${APP_NAME}`,
  description: 'Manda promociones por WhatsApp a tus grupos de clientes en 3 pasos, crea tus plantillas sin salir de Matices y ve quién leyó y quién respondió. Incluido en el plan Cubeta.',
  path: '/inicio/campanas',
})

const JUMPS = [['#campana', 'Nueva campaña'], ['#plantillas', 'Plantillas'], ['#resultados', 'Resultados'], ['#tu-numero', 'Cuida tu número']]

const POINTS = [
  { icon: Ic.contacts, tone: s.tCyan, title: 'Varios grupos a la vez', text: 'Pintores, constructoras, hogar…: elige uno, varios o todos tus clientes, y agrega o quita personas sueltas.' },
  { icon: Ic.users, tone: s.tBrand, title: 'Con el nombre de cada cliente', text: '«Hola José», «Hola Karen»: cada mensaje sale con el nombre de quien lo recibe.' },
  { icon: Ic.calendar, tone: s.tAmber, title: 'Lo que no cabe hoy, después', text: 'Si eliges a más personas de las que WhatsApp deja escribir en un día, salen las que caben y las demás te esperan para enviarlas con un toque.' },
  { icon: Ic.phone, tone: s.tTeal, title: 'Solo a quien tiene WhatsApp', text: 'Los teléfonos fijos y los números sin WhatsApp no entran, y quien pidió no recibir promociones se queda fuera.' },
  { icon: Ic.chat, tone: s.tWa, title: 'Las respuestas, en tu bandeja', text: 'Lo que te contestan llega a Conversaciones, con su cliente al lado, para que tu equipo responda ahí mismo.' },
  { icon: Ic.layers, tone: s.tMagenta, title: 'Incluido en Cubeta', text: `Con el WhatsApp de tu tienda conectado. También en los ${TRIAL_DAYS} días de prueba.` },
]

export default function CampanasPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd('Campañas', '/inicio/campanas')} />
      <PageHero
        title={<>Promociones por <span className={s.waText}>WhatsApp</span>, <span className={s.spectrumText}>a cada grupo de clientes</span></>}
        lead="Elige a quién, escoge la plantilla y envía. Matices pone el nombre de cada cliente, respeta el límite de WhatsApp y te dice quién leyó y quién respondió."
      >
        <nav className={s.jumps} aria-label="Ir a una sección">
          {JUMPS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
      </PageHero>

      {/* Nueva campaña */}
      <section id="campana" className={`${s.section} ${s.sectionAlt}`}>
        <div className={s.wrap}>
          <SectionHead
            title="Una campaña en 3 pasos"
            sub="A quién, qué plantilla y enviar. Cada plantilla se ve tal como le llega a tu cliente y nada sale hasta que lo confirmas. Pruébalo:"
          />
          <div className={s.demoWrap}><SingleDemo k="campaign" /></div>
        </div>
      </section>

      <section className={s.section}>
        <div className={s.wrap}>
          <SectionHead title="Hecho para promociones de tienda" />
          <div className={s.features}>
            {POINTS.map(p => (
              <div key={p.title} className={s.feature}>
                <span className={`${s.featureIcon} ${p.tone}`}><p.icon /></span>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Plantillas */}
      <section id="plantillas" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Crea tus plantillas sin salir de Matices</h2>
            <p className={s.sub}>WhatsApp pide que cada promoción sea una plantilla aprobada. En Matices la escribes viendo cómo le llega a tu cliente y la mandas a revisión con un clic.</p>
            <Bullets items={[
              'Empieza con un modelo para tiendas de pintura: oferta, producto nuevo, invitación o pedido listo',
              'Foto o título arriba, el nombre del cliente, datos que cambian y botones para responder, abrir tu sitio web o llamarte',
              '«Antes de enviar» te avisa lo que WhatsApp rechazaría',
              'Ves si está Aprobada, En revisión o Rechazada y, si la rechazan, por qué; la corriges ahí mismo',
            ]} />
          </div>
          <TemplatesMock />
        </div>
      </section>

      {/* Resultados */}
      <section id="resultados" className={s.section}>
        <div className={`${s.wrap} ${s.split} ${s.splitRev}`}>
          <div>
            <h2 className={s.h2}>Sabes quién leyó y quién respondió</h2>
            <p className={s.sub}>Abre una campaña y ves cuántas se enviaron, cuántas se leyeron y quién te contestó, con lo que te dijo. Así sabes a quién llamar primero.</p>
            <Bullets items={[
              'Respondieron, Leyeron, Sin leer y No llegó, con el nombre de cada persona',
              'Si la mandaste a varios grupos, ves todos juntos o cada grupo por separado',
              'Los envíos del mismo día con la misma plantilla se juntan en una sola campaña',
              'Lo que no llegó por un límite temporal de WhatsApp se reintenta desde ahí',
              'Descarga los resultados en Excel',
            ]} />
          </div>
          <ResultsMock />
        </div>
      </section>

      {/* Cuida tu número */}
      <section id="tu-numero" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Cuida tu número sin pensarlo</h2>
            <p className={s.sub}>WhatsApp limita a cuántas personas puedes escribir al día y puede frenar un número que manda de más. Matices se encarga de las reglas por ti.</p>
            <Bullets items={[
              'Nunca pasa del límite del día: lo que falta queda guardado para después',
              'Las promociones llevan «Responde BAJA…» y quien responde BAJA deja de recibirlas solo',
              'Antes de conectar tu número ves las reglas de Meta que conviene conocer',
              'Si WhatsApp limita tu número, Matices te dice el motivo',
            ]} />
            <MoreLink href="/inicio/whatsapp">Conoce WhatsApp en tu CRM</MoreLink>
          </div>
          <QuotaMock />
        </div>
        <p className={s.finePrint}>
          Incluido en el plan Cubeta, con el WhatsApp de tu tienda conectado. WhatsApp Business Platform es de Meta y está sujeto a sus políticas:
          las plantillas las aprueba Meta y cobra directamente a tu cuenta los mensajes que envías, según sus tarifas vigentes.
          Escribe solo a clientes que te dieron permiso.
        </p>
      </section>

      <CtaBand title="Manda tu primera campaña" />
    </>
  )
}
