'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronDown, Mail } from 'lucide-react'
import { HELP_DOCS, HELP_GROUPS, helpHref } from '@/lib/helpDocs'
import a from './ayuda.module.css'

/**
 * Menú del Centro de ayuda: los grupos con sus páginas y la actual marcada.
 * En la computadora va fijo a la izquierda; en el celular se despliega con el
 * botón «Temas de ayuda» y se cierra al elegir una página.
 */
export function HelpSidebar() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const current = HELP_DOCS.find(d => helpHref(d.slug) === pathname)

  // Al cambiar de página se cierra en el celular
  useEffect(() => { setOpen(false) }, [pathname])

  return (
    <aside className={a.side}>
      <button type="button" className={a.sideToggle} aria-expanded={open} aria-controls="ayuda-temas" onClick={() => setOpen(o => !o)}>
        <span><small>Temas de ayuda</small>{current?.title ?? 'Ayuda'}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      <nav id="ayuda-temas" className={`${a.sideNav} ${open ? a.sideNavOpen : ''}`} aria-label="Centro de ayuda">
        {HELP_GROUPS.map(g => (
          <div key={g.title} className={a.sideGroup}>
            <p className={a.sideTitle}>{g.title}</p>
            <ul>
              {g.docs.map(d => {
                const href = helpHref(d.slug)
                const on = href === pathname
                return (
                  <li key={d.slug}>
                    <Link href={href} className={on ? a.sideOn : undefined} aria-current={on ? 'page' : undefined}>{d.title}</Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
        <Link href="/inicio/contacto" className={a.sideContact}><Mail aria-hidden="true" />Escríbenos</Link>
      </nav>
    </aside>
  )
}
