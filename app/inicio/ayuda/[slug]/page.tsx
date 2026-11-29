import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { breadcrumbJsonLd, faqJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { HELP_BASE, HELP_DOCS, helpDoc, helpHref } from '@/lib/helpDocs'
import { DocArticle } from '../DocArticle'
import { HELP_CONTENT } from '../content'
import { FAQ_GROUPS } from '../content/faq'

type Props = { params: Promise<{ slug: string }> }

// Solo las páginas del índice: cualquier otra dirección da 404
export const dynamicParams = false
export const generateStaticParams = () => HELP_DOCS.filter(d => d.slug && HELP_CONTENT[d.slug]).map(d => ({ slug: d.slug }))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const doc = helpDoc(slug)
  const content = HELP_CONTENT[slug]
  if (!doc || !content) return {}
  return pageMeta({ title: `${doc.title} · Ayuda de ${APP_NAME}`, description: content.lead, path: helpHref(slug) })
}

export default async function AyudaDocPage({ params }: Props) {
  const { slug } = await params
  const doc = helpDoc(slug)
  const content = HELP_CONTENT[slug]
  if (!doc || !content) notFound()
  const crumbs = breadcrumbJsonLd(doc.title, helpHref(slug), { name: 'Centro de ayuda', path: HELP_BASE })
  return (
    <>
      {/* Preguntas frecuentes: las mismas que se ven en la página */}
      <JsonLd data={slug === 'preguntas-frecuentes' ? [faqJsonLd(FAQ_GROUPS.flatMap(g => g.items)), crumbs] : crumbs} />
      <DocArticle slug={slug} content={content} />
    </>
  )
}
