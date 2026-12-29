import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowRight, Download } from 'lucide-react'
import { JsonLd } from '@/components/JsonLd'
import { EVENTS, trackAttrs } from '@/lib/analytics'
import { APP_NAME } from '@/lib/brand'
import { DOWNLOADS_BASE, GUIDES, GUIDES_BASE, guideBySlug, guideDate, guideHref } from '@/lib/guides'
import { articleJsonLd, breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { HelpToc } from '../../ayuda/HelpToc'
import { GUIDE_CONTENT } from '../content'
import s from '../../inicio.module.css'
import a from '../../ayuda/ayuda.module.css'
import g from '../guias.module.css'

type Props = { params: Promise<{ slug: string }> }

// Solo las guías del índice: cualquier otra dirección da 404
export const dynamicParams = false
export const generateStaticParams = () => GUIDES.map(x => ({ slug: x.slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = guideBySlug((await params).slug)
  if (!guide) return {}
  return pageMeta({ title: `${guide.seoTitle} · ${APP_NAME}`, description: guide.desc, path: guideHref(guide.slug) })
}

/** Una guía: título, bajada, plantilla para descargar, secciones y lo que Matices hace por ti en ese tema. */
export default async function GuiaPage({ params }: Props) {
  const guide = guideBySlug((await params).slug)
  const content = guide && GUIDE_CONTENT[guide.slug]
  if (!guide || !content) notFound()
  const { file } = guide
  const { cta } = content
  const others = GUIDES.filter(x => x.slug !== guide.slug)
  return (
    <div className={a.shell}>
      <JsonLd data={[
        articleJsonLd({ headline: guide.title, description: guide.desc, path: guideHref(guide.slug), published: guide.published, updated: guide.updated }),
        breadcrumbJsonLd(guide.title, guideHref(guide.slug), { name: 'Guías', path: GUIDES_BASE }),
      ]} />
      <div className={`${s.wrap} ${g.grid}`}>
        <article className={a.article}>
          <h1 className={a.h1}>{guide.title}</h1>
          <p className={a.lead}>{content.lead}</p>
          <p className={g.date}>Actualizada el <time dateTime={guide.updated}>{guideDate(guide.updated)}</time></p>

          {file && (
            <div className={g.download}>
              <a
                href={`${DOWNLOADS_BASE}/${file.name}`} download
                className={`${s.btn} ${s.btnPrimary} ${s.btnLg}`}
                {...trackAttrs(EVENTS.templateDownloaded, { guia: guide.slug })}
              >
                <Download aria-hidden="true" className={g.downloadIcon} />{file.label}
              </a>
              <span>{file.note}</span>
            </div>
          )}

          {content.sections.map(sec => (
            <section key={sec.id} id={sec.id} className={a.section}>
              <h2>{sec.title}</h2>
              {sec.body}
            </section>
          ))}

          <aside className={g.cta}>
            <h2>{cta.title}</h2>
            <p>{cta.text}</p>
            <div className={g.ctaLinks}>
              <Link href="/registro" className={`${s.btn} ${s.btnPrimary}`} {...trackAttrs(EVENTS.signupClick, { donde: `guia-${guide.slug}` })}>Crear cuenta gratis</Link>
              <Link href={cta.href} className={`${s.btn} ${s.btnLight}`}>{cta.link}</Link>
            </div>
          </aside>

          <nav className={g.more} aria-label="Más guías">
            <h2>Más guías</h2>
            <div className={a.cards}>
              {others.map(x => (
                <Link key={x.slug} href={guideHref(x.slug)} className={a.card}>
                  <strong>{x.title}<ArrowRight aria-hidden="true" /></strong>
                  <span>{x.desc}</span>
                </Link>
              ))}
            </div>
          </nav>
        </article>
        <HelpToc items={content.sections.map(x => ({ id: x.id, title: x.title }))} />
      </div>
    </div>
  )
}
