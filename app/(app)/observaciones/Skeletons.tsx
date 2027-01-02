/** Observaciones mientras carga: la lista y la ficha, con las mismas clases que la pantalla. */
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { ViewTabsSkeleton } from '@/components/list/parts'
import { OBSERVATION_STATUS_LABELS } from '@/lib/observations'
import { VIEWS } from './views'
import l from '@/components/list/list.module.css'
import s from './observaciones.module.css'

export function ObservationListSkeleton({ rows = 7 }: { rows?: number }) {
  return (
    <Loading label="Cargando observaciones…">
      {skRows(rows, i => (
        <div key={i} className={s.row}>
          <span className={s.rowTop}><Sk w={58} h={22} r={4} /><SkText w={60} /><SkText w={54} style={{ marginInlineStart: 'auto' }} /></span>
          <span className={s.rowText}><SkText w={skWidth(i, 1.2)} /></span>
          <span className={s.rowWho}><SkText w={skWidth(i + 3, .8)} /></span>
        </div>
      ))}
    </Loading>
  )
}

export function ObservationSkeleton() {
  return (
    <Loading label="Abriendo la observación…">
      <div className={s.states}>{Object.values(OBSERVATION_STATUS_LABELS).map(t => <Sk key={t} w={t.length * 7 + 32} h={40} r={6} />)}</div>
      <p className={s.body}><SkText w="82%" /><SkText w="46%" /></p>
      <div className={s.cols}>
        <div><Sk h={220} r={8} /></div>
        <dl className={s.facts}>{skRows(7, i => <div key={i}><dt><SkText w={48} /></dt><dd><SkText w={skWidth(i)} /></dd></div>)}</dl>
      </div>
    </Loading>
  )
}

export function ObservationsPageSkeleton() {
  return (
    <>
      <div className={l.head}><h2>Observaciones</h2></div>
      <section className={l.card}>
        <div className={s.top}>
          <ViewTabsSkeleton labels={VIEWS.map(v => v.label)} />
          <div className={s.filters} aria-hidden="true"><Sk w={152} h={34} r={6} /><Sk w={138} h={34} r={6} /></div>
        </div>
        <div className={s.split}>
          <div className={s.list}><ObservationListSkeleton /></div>
          <div className={s.detail}><ObservationSkeleton /></div>
        </div>
      </section>
    </>
  )
}
