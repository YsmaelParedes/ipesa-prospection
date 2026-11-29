import Link from 'next/link'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { helpDoc, helpHref, helpNeighbors } from '@/lib/helpDocs'
import { HelpToc } from './HelpToc'
import type { DocContent } from './_parts'
import a from './ayuda.module.css'

/** Una página del Centro de ayuda: título, bajada, secciones, Anterior / Siguiente y «En esta página» (sin subtítulo chico arriba, como todo el sitio). */
export function DocArticle({ slug, content }: { slug: string; content: DocContent }) {
  const doc = helpDoc(slug)
  const { prev, next } = helpNeighbors(slug)
  return (
    <>
      <article className={a.article}>
        <h1 className={a.h1}>{slug ? doc?.title : 'Centro de ayuda de Matices'}</h1>
        <p className={a.lead}>{content.lead}</p>
        {content.sections.map(sec => (
          <section key={sec.id} id={sec.id} className={a.section}>
            <h2>{sec.title}</h2>
            {sec.body}
          </section>
        ))}

        <nav className={a.pager} aria-label="Más páginas de ayuda">
          {prev ? (
            <Link href={helpHref(prev.slug)} className={a.pagerPrev}>
              <small><ArrowLeft aria-hidden="true" />Anterior</small>{prev.title}
            </Link>
          ) : <span />}
          {next && (
            <Link href={helpHref(next.slug)} className={a.pagerNext}>
              <small>Siguiente<ArrowRight aria-hidden="true" /></small>{next.title}
            </Link>
          )}
        </nav>
        <p className={a.foot}>
          ¿No encontraste lo que buscabas? <Link href="/inicio/contacto">Escríbenos</Link> y te responde una persona del equipo de Matices.
        </p>
      </article>
      <HelpToc items={content.sections.map(s => ({ id: s.id, title: s.title }))} />
    </>
  )
}
