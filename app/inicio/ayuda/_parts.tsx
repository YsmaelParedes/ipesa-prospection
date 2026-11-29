import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Info, Lightbulb, TriangleAlert } from 'lucide-react'
import { helpDoc, helpHref } from '@/lib/helpDocs'
import a from './ayuda.module.css'

/* Piezas para escribir las páginas de ayuda (sin estado: sirven en el servidor). */

/** Una sección de una página: su título sale en «En esta página». */
export type DocSection = { id: string; title: string; body: React.ReactNode }
/** Lo que trae una página de ayuda; el título y el grupo salen de lib/helpDocs.ts. */
export type DocContent = {
  lead: string
  sections: DocSection[]
}

/** Dónde está algo en la app: «Configuración › Equipo». */
export const Where = ({ children }: { children: React.ReactNode }) => <span className={a.where}>{children}</span>

/** Un botón o una opción tal como se ve en la pantalla. */
export const Btn = ({ children }: { children: React.ReactNode }) => <b className={a.btnName}>{children}</b>

/** Enlace a otra página de ayuda. */
export function DocLink({ to, hash, children }: { to: string; hash?: string; children?: React.ReactNode }) {
  return <Link href={`${helpHref(to)}${hash ? `#${hash}` : ''}`}>{children ?? helpDoc(to)?.title ?? to}</Link>
}

/** Pasos numerados. */
export function Steps({ items }: { items: React.ReactNode[] }) {
  return (
    <ol className={a.steps}>
      {items.map((it, i) => <li key={i}><span className={a.stepNum} aria-hidden="true">{i + 1}</span><div>{it}</div></li>)}
    </ol>
  )
}

/** Lista con su nombre en negrita: «**Hoy.** A quién contactar hoy». */
export function Terms({ items }: { items: [React.ReactNode, React.ReactNode][] }) {
  return (
    <ul className={a.terms}>
      {items.map(([t, d], i) => <li key={i}><b>{t}</b> {d}</li>)}
    </ul>
  )
}

const NOTE_ICON = { info: Info, tip: Lightbulb, warn: TriangleAlert }

/** Recuadro de aviso: info (dato), tip (consejo) o warn (cuidado). */
export function Note({ kind = 'info', title, children }: { kind?: keyof typeof NOTE_ICON; title?: string; children: React.ReactNode }) {
  const Icon = NOTE_ICON[kind]
  return (
    <div className={`${a.note} ${a[`note_${kind}`]}`}>
      <Icon aria-hidden="true" />
      <div>{title && <strong>{title}</strong>}{children}</div>
    </div>
  )
}

/** Solo en un plan: «Cubeta». */
export const PlanTag = ({ children = 'Cubeta' }: { children?: string }) => <span className={a.planTag}>Plan {children}</span>

/** Tarjetas a otras páginas de ayuda, de dos en dos. */
export function DocCards({ slugs }: { slugs: string[] }) {
  return (
    <div className={a.cards}>
      {slugs.map(slug => {
        const d = helpDoc(slug)
        if (!d) return null
        return (
          <Link key={slug} href={helpHref(slug)} className={a.card}>
            <strong>{d.title}<ArrowRight aria-hidden="true" /></strong>
            <span>{d.desc}</span>
          </Link>
        )
      })}
    </div>
  )
}

/** Enlace a otra parte del sitio, con flecha. */
export function SiteLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className={a.siteLink}>{children}<ArrowUpRight aria-hidden="true" /></Link>
}
