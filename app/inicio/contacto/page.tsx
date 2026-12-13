import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, BookOpen, CircleHelp, Tag } from 'lucide-react'
import { breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { TRIAL_DAYS } from '@/lib/planCatalog'
import { requestInviteLinks } from '@/lib/legal'
import { PageHero } from '../_ui'
import { ContactPanel } from './ContactPanel'
import s from '../inicio.module.css'
import c from './contacto.module.css'

export const metadata: Metadata = pageMeta({
  title: `Contacto · ${APP_NAME}`,
  description: 'Escríbenos sobre planes y precios, soporte, WhatsApp o tu factura. Te responde una persona del equipo de Matices, en español.',
  path: '/inicio/contacto',
})

const ELSEWHERE = [
  { href: '/inicio/ayuda', icon: BookOpen, title: 'Centro de ayuda', text: 'Guías paso a paso de cada sección de Matices.' },
  { href: '/inicio/ayuda/preguntas-frecuentes', icon: CircleHelp, title: 'Preguntas frecuentes', text: 'Planes, pagos, cotizaciones, WhatsApp y tu información.' },
  { href: '/inicio/precios', icon: Tag, title: 'Precios', text: `Litro gratis y Cubeta para tu tienda, con ${TRIAL_DAYS} días de prueba.` },
]

const GOOD_TO_KNOW = [
  { title: 'Tu información es de tu tienda', text: 'Cada tienda tiene su propia información y solo la ve su equipo. La descargas en Excel cuando quieras.' },
  { title: 'Funciona en tu navegador', text: 'En la computadora o el celular, sin instalar nada. Agrégala a tu pantalla de inicio para recibir avisos.' },
  { title: 'Te ayudamos a empezar', text: 'En Cubeta te ayudamos a importar tu base de clientes y a capacitar a tu equipo.' },
  { title: 'Precios en pesos, con factura', text: 'Pagas con tarjeta, cada mes o cada año, a través de Stripe. Sin plazos forzosos.' },
]

export default function ContactoPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd('Contacto', '/inicio/contacto')} />
      <PageHero
        title={<>¿Cómo podemos <span className={s.spectrumText}>ayudarte</span>?</>}
        lead="Escríbenos sobre planes, soporte, WhatsApp o tu factura. Elige un tema y cuéntanos qué necesitas."
      />

      <section className={c.section}>
        <div className={s.wrap}>
          <ContactPanel whatsapp={requestInviteLinks().whatsapp} />

          <div className={c.below}>
            <h2 className={c.h2}>¿Buscas otra cosa?</h2>
            <div className={c.elsewhere}>
              {ELSEWHERE.map(e => (
                <Link key={e.href} href={e.href} className={c.elseCard}>
                  <e.icon aria-hidden="true" className={c.elseIcon} />
                  <span><strong>{e.title}</strong><small>{e.text}</small></span>
                  <ArrowRight aria-hidden="true" className={c.elseArrow} />
                </Link>
              ))}
            </div>

            <div className={c.know}>
              <h2 className={c.knowTitle}>Para tener en cuenta</h2>
              <div className={c.knowGrid}>
                {GOOD_TO_KNOW.map(k => (
                  <div key={k.title}>
                    <h3>{k.title}</h3>
                    <p>{k.text}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
