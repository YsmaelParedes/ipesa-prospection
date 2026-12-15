/**
 * Correo mientras carga: la forma de la vista como Gmail (barra de búsqueda,
 * carpetas y lista), con las mismas clases que la pantalla real.
 */
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import s from './correo.module.css'

export function MailRowsSkeleton() {
  return (
    <Loading label="Cargando correos…" as="div" className={s.rows}>
      {skRows(12, i => (
        <div key={i} className={`${s.row} ${i < 3 ? s.rowUnread : ''}`}>
          <span className={s.rowCell}><Sk w={16} h={16} r={4} /></span>
          <span className={s.rowCell}><Sk w={16} h={16} r={4} /></span>
          <span className={s.sender}><SkText w={skWidth(i, 0.9)} /></span>
          <div className={s.mid}><div className={s.line} style={{ fontSize: 14 }}><SkText w={skWidth(i + 3)} /></div></div>
          <span className={s.end}><SkText w={44} style={{ marginLeft: 'auto' }} /></span>
        </div>
      ))}
    </Loading>
  )
}

export function CorreoPageSkeleton() {
  return (
    <div className={s.page}>
      <div className={s.bar}>
        <div className={s.searchWrap}><div className={s.search}><Sk w={20} h={20} r={4} /><SkText w="30%" /></div></div>
        <div className={s.barRight}><span className={s.ownWindow}><Sk w={42} h={42} r={6} /></span><Sk w={36} h={36} r={8} /><Sk w={180} h={42} r={8} /></div>
      </div>
      <div className={s.body}>
        <nav className={s.nav} aria-hidden="true">
          <Sk w={150} h={54} r={12} style={{ margin: '2px 0 14px' }} />
          {skRows(8, i => <div key={i} className={s.folder}><Sk w={18} h={18} r={4} /><SkText w={skWidth(i, 0.7)} /></div>)}
        </nav>
        <section className={s.panel}>
          <div className={s.toolbar}><Sk w={30} h={20} r={4} /><Sk w={20} h={20} r={4} style={{ marginLeft: 12 }} /></div>
          <MailRowsSkeleton />
        </section>
      </div>
    </div>
  )
}
