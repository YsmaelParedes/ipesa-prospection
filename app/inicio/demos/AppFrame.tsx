import { BrandLogo } from '@/components/Brand'
import { MENU_ICONS } from '@/components/menuIcons'
import { menuFor, type MenuPageId } from '@/lib/menu'
import s from './demos.module.css'

/** El menú de una tienda con Cubeta: el mismo de la app (lib/menu.ts), para que las demos no se queden atrás. */
const MENU = menuFor({ isAdmin: true, modules: { whatsapp: true, campaigns: true, formulas: false }, reports: true, mail: true })

/**
 * El marco de la app alrededor de una demo: su menú, con la pantalla en la que
 * estás marcada, y la hoja blanca con su título. Es solo de vista. Va en puros
 * íconos (como con «Esconder menú»); con `names`, completo donde cabe. En el
 * celular no sale, igual que en la app.
 */
export function AppFrame({ at, title, names, children }: { at: MenuPageId; title: string; names?: boolean; children: React.ReactNode }) {
  return (
    <div className={`${s.frame} ${names ? s.frameNames : ''}`}>
      <div className={s.menu} aria-hidden="true">
        <span className={s.menuLogo}><BrandLogo /></span>
        {MENU.map(e => {
          if (e.kind === 'divider') return <i key={e.id} className={s.menuLine} />
          const pages = e.kind === 'page' ? [e.page] : e.pages
          return (
            <div key={e.kind === 'page' ? e.page.id : e.id} className={e.kind === 'group' ? s.menuGroup : undefined}>
              {e.kind === 'group' && <small>{e.label}</small>}
              {pages.map(p => {
                const Icon = MENU_ICONS[p.id]
                return <span key={p.id} className={`${s.menuItem} ${p.id === at ? s.menuOn : ''}`}><Icon /><b>{p.label}</b></span>
              })}
            </div>
          )
        })}
      </div>
      <div className={s.screen}>
        <div className={s.screenTitle}>{title}</div>
        {children}
      </div>
    </div>
  )
}
