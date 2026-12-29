import type { Metadata } from 'next'
import Link from 'next/link'
import { articleJsonLd, breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { IPESA_CASE } from '@/lib/cases'
import { TRIAL_DAYS } from '@/lib/planCatalog'
import { CtaBand, Ic, PageHero, SectionHead } from '../../_ui'
import s from '../../inicio.module.css'
import { CaseQuote } from '../CaseQuote'
import c from '../casos.module.css'

/* Caso de cliente (reglas y fechas en lib/cases.ts). Las cifras salen de sus Reportes con «Este año». */
const PATH = IPESA_CASE.path
const TITLE = `${IPESA_CASE.store}: de Excel a Matices`
const DESCRIPTION = 'Cómo una tienda de pintura de Puebla pasó sus clientes y cotizaciones de Excel a Matices, con sus números de 2026.'

export const metadata: Metadata = pageMeta({ title: `${TITLE} · ${APP_NAME}`, description: DESCRIPTION, path: PATH })

const NUMBERS = [
  { value: '3,958', label: 'contactos en una sola base' },
  { value: '192', label: 'llamadas registradas' },
  { value: '34', label: 'cotizaciones registradas' },
  { value: '4', label: 'personas usan Matices' },
]

const USES = [
  { href: '/inicio/contactos', icon: Ic.contacts, tone: s.tAmber, title: 'Contactos', text: 'Ferreterías, herreros, escuelas y hoteles en la misma base, por zona y tipo de cliente.' },
  { href: '/inicio/sistema-comercial', icon: Ic.phone, tone: s.tBrand, title: 'Sistema Comercial', text: 'Cada llamada queda registrada con su resultado y la fecha en que toca volver a llamar.' },
  { href: '/inicio/cotizaciones', icon: Ic.quote, tone: s.tCyan, title: 'Cotizaciones', text: 'Se sabe cuáles se vendieron, cuáles siguen abiertas y cuáles se perdieron.' },
]

export default function CasoIpesaPage() {
  return (
    <>
      <JsonLd data={[
        breadcrumbJsonLd('Caso IPESA', PATH),
        articleJsonLd({ headline: TITLE, description: DESCRIPTION, path: PATH, published: IPESA_CASE.published, updated: IPESA_CASE.updated }),
      ]} />
      <PageHero
        title={<>IPESA pasó de Excel <span className={s.spectrumText}>a Matices</span></>}
        lead="IPESA Lomas de Angelópolis es una tienda de pintura en Puebla y la primera que usó Matices. Antes llevaba a sus clientes y cotizaciones en Excel."
      />

      <section className={s.section}>
        <div className={s.wrap}>
          <dl className={c.numbers}>
            {NUMBERS.map(n => (
              <div key={n.label}><dd>{n.value}</dd><dt>{n.label}</dt></div>
            ))}
          </dl>
          <p className={`${s.finePrint} ${c.numbersNote}`}>Totales de la tienda en 2026, al {IPESA_CASE.cutoff}.</p>
          <CaseQuote />
        </div>
      </section>

      <section className={`${s.section} ${s.sectionAlt}`}>
        <div className={s.wrap}>
          <SectionHead title="Lo que usan en la tienda" />
          <div className={s.features}>
            {USES.map(u => (
              <Link key={u.href} href={u.href} className={s.feature}>
                <span className={`${s.featureIcon} ${u.tone}`}><u.icon /></span>
                <h3>{u.title}</h3>
                <p>{u.text}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <CtaBand title="Pasa tu Excel a Matices" text={`Sube tu lista de clientes y pruébalo ${TRIAL_DAYS} días gratis, sin tarjeta.`} />
    </>
  )
}
