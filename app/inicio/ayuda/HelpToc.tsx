'use client'

import { useEffect, useState } from 'react'
import a from './ayuda.module.css'

/** «En esta página»: las secciones de la página, con la que estás leyendo marcada. */
export function HelpToc({ items }: { items: { id: string; title: string }[] }) {
  const [active, setActive] = useState(items[0]?.id ?? '')

  useEffect(() => {
    const els = items.map(i => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e)
    if (!els.length) return
    let frame = 0
    // La marcada es la última cuyo título ya pasó por arriba; al llegar al final de la página, la última
    const update = () => {
      frame = 0
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      let id = els[0].id
      if (atEnd) id = els[els.length - 1].id
      else for (const el of els) if (el.getBoundingClientRect().top < 140) id = el.id
      setActive(id)
    }
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [items])

  if (items.length < 2) return <div className={a.toc} aria-hidden="true" />
  return (
    <aside className={a.toc}>
      <nav aria-label="En esta página">
        <p className={a.tocTitle}>En esta página</p>
        <ul>
          {items.map(i => (
            <li key={i.id}>
              <a href={`#${i.id}`} className={i.id === active ? a.tocOn : undefined} aria-current={i.id === active ? 'location' : undefined}>{i.title}</a>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  )
}
