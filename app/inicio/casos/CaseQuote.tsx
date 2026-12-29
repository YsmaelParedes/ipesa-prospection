import { IPESA_CASE } from '@/lib/cases'
import { MoreLink } from '../_ui'
import c from './casos.module.css'

/** La frase del dueño. Con `link`, lleva al caso completo (para las demás páginas del sitio). */
export function CaseQuote({ link = false }: { link?: boolean }) {
  return (
    <figure className={c.quote}>
      <blockquote>«{IPESA_CASE.quote}»</blockquote>
      <figcaption>Dueño de {IPESA_CASE.store}</figcaption>
      {link && <div className={c.quoteLink}><MoreLink href={IPESA_CASE.path}>Conoce el caso de IPESA</MoreLink></div>}
    </figure>
  )
}
