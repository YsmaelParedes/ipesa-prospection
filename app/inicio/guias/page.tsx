import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight, Download } from 'lucide-react'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { GUIDES, GUIDES_BASE, guideHref } from '@/lib/guides'
import { breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { CtaBand, PageHero } from '../_ui'
import s from '../inicio.module.css'
import g from './guias.module.css'

export const metadata: Metadata = pageMeta({
  title: `Guías y plantillas de Excel para vender más · ${APP_NAME}`,
  description: 'Guías cortas y plantillas de Excel gratis para tiendas de pintura y ferreterías: seguimiento de cotizaciones, base de datos de clientes y WhatsApp.',
  path: GUIDES_BASE,
})

/** Portada de Guías: una tarjeta por artículo (lib/guides.ts). */
export default function GuiasPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd('Guías', GUIDES_BASE)} />
      <PageHero
        title={<>Guías y plantillas <span className={s.spectrumText}>para vender más</span></>}
        lead="Lo que funciona en una tienda, explicado en corto y con plantillas de Excel gratis. Sirven aunque no uses Matices."
      />
      <section className={s.section}>
        <div className={`${s.wrap} ${g.list}`}>
          {GUIDES.map(guide => (
            <Link key={guide.slug} href={guideHref(guide.slug)} className={g.card}>
              <h2>{guide.title}</h2>
              <p>{guide.desc}</p>
              <span className={g.cardLink}>
                {guide.file ? <><Download aria-hidden="true" />Leer y descargar</> : <>Leer la guía<ArrowRight aria-hidden="true" /></>}
              </span>
            </Link>
          ))}
        </div>
      </section>
      <CtaBand />
    </>
  )
}
