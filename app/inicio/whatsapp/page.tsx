import type { Metadata } from 'next'
import { breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import Link from 'next/link'
import { APP_NAME } from '@/lib/brand'
import { EVENTS, trackAttrs } from '@/lib/analytics'
import { CtaBand, Ic, MoreLink, PageHero, SectionHead } from '../_ui'
import { SingleDemo } from '../demos/DemoTabs'
import s from '../inicio.module.css'

export const metadata: Metadata = pageMeta({
  title: `WhatsApp Business para varios usuarios · ${APP_NAME}`,
  description: 'Varios usuarios en el mismo WhatsApp de tu tienda: una bandeja para tu equipo y cada chat ligado a su cliente. Lo conectas tú, en unos clics.',
  path: '/inicio/whatsapp',
})

const POINTS = [
  { icon: Ic.chat, tone: s.tWa, title: 'Una bandeja para todo el equipo', text: 'Los chats del número de tu tienda en el CRM, sin pasarse el celular.' },
  { icon: Ic.link, tone: s.tBrand, title: 'Cada chat con su cliente', text: 'Mientras respondes ves su historial, sus cotizaciones y su siguiente paso.' },
  { icon: Ic.store, tone: s.tCyan, title: 'Lo conectas tú, en unos clics', text: 'Vinculas el número de tu tienda desde Configuración, sin trámites técnicos. Si usas la app WhatsApp Business, puedes seguir usándola en tu celular.' },
  { icon: Ic.megaphone, tone: s.tMagenta, title: 'Y campañas a tus grupos de clientes', text: 'Manda promociones en 3 pasos con tus propias plantillas y ve quién leyó y quién respondió.' },
]

export default function WhatsAppPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd('WhatsApp', '/inicio/whatsapp')} />
      <PageHero
        title={<><span className={s.waText}>WhatsApp</span> en tu CRM, <span className={s.spectrumText}>con todo tu equipo</span></>}
        lead="Varios usuarios en el mismo número de tu tienda: una sola bandeja para tu equipo, con cada chat ligado a su cliente, su historial y sus cotizaciones."
      >
        <div className={s.heroCtas}>
          <Link href="/registro" className={`${s.btn} ${s.btnPrimary} ${s.btnLg}`} {...trackAttrs(EVENTS.signupClick, { donde: 'whatsapp' })}>Crear cuenta gratis <Ic.arrow className={s.btnArrow} /></Link>
          <Link href="/inicio/precios" className={`${s.btn} ${s.btnLight} ${s.btnLg}`}>Ver el plan Cubeta</Link>
        </div>
      </PageHero>

      <section className={`${s.section} ${s.sectionAlt}`}>
        <div className={s.wrap}>
          <SectionHead title="Contesta un chat aquí mismo" sub="La bandeja de tu tienda con clientes de ejemplo. Escribe, manda la cotización y mira cómo cambia su ficha." />
          <div className={s.demoWrap}><SingleDemo k="chat" /></div>
        </div>
      </section>

      <section className={s.section}>
        <div className={s.wrap}>
          <SectionHead title="Lo que te da" />
          <div className={s.pointGrid}>
            {POINTS.map(p => (
              <div key={p.title} className={s.point}>
                <span className={`${s.featureIcon} ${p.tone}`}><p.icon /></span>
                <div><h3>{p.title}</h3><p>{p.text}</p></div>
              </div>
            ))}
          </div>
          <div className={s.centerLink}><MoreLink href="/inicio/campanas">Conoce Campañas</MoreLink></div>
          <div className={s.centerLink}><MoreLink href="/inicio/guias/whatsapp-business-varios-usuarios">Guía: WhatsApp Business con varios usuarios</MoreLink></div>
          <p className={s.finePrint}>
            Incluido en el plan Cubeta. WhatsApp Business Platform es de Meta y está sujeto a sus políticas;
            responderle a tus clientes no cuesta, y Meta puede cobrar por los mensajes que envías tú primero según sus tarifas vigentes.
          </p>
        </div>
      </section>

      <CtaBand />
    </>
  )
}
