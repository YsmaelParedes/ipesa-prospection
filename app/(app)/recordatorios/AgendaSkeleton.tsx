/**
 * Agenda mientras carga: las vistas, la captura, los mismos grupos y renglones que page.tsx
 * y, al lado, el calendario del mes y los tipos, en gris.
 */
import { Plus } from 'lucide-react'
import { Loading, Sk, SkCircle, SkText, skRows, skWidth } from '@/components/Skeleton'
import { AGENDA_VIEWS, WEEK_LETTERS } from '@/lib/agenda'
import { ViewTabsSkeleton } from '@/components/list/parts'
import l from '@/components/list/list.module.css'
import s from './agenda.module.css'

function GroupSkeleton({ rows, first = 0 }: { rows: number; first?: number }) {
  return (
    <section>
      <div className={s.groupHead}><h3><SkText w={92} /></h3></div>
      <div className={s.list}>
        {skRows(rows, j => {
          const i = first + j
          return (
            <div key={i} className={s.row}>
              <span className={s.mark}><SkCircle size={22} /></span>
              <div className={s.main}>
                <span className={s.title}><SkText w={skWidth(i, 0.75)} /></span>
                <span className={s.meta}><SkText w={skWidth(i + 3, 0.45)} /></span>
              </div>
              <span className={s.when}><SkText w={62} /></span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

/** La lista (debajo de la captura y las pestañas, que ya se ven). */
export function AgendaListSkeleton() {
  return (
    <Loading label="Cargando tu agenda…" className={s.lists}>
      <GroupSkeleton rows={2} />
      <GroupSkeleton rows={3} first={2} />
      <GroupSkeleton rows={2} first={5} />
    </Loading>
  )
}

/** El calendario y los tipos. */
export function AgendaSideSkeleton() {
  return (
    <>
      <section className={s.month} aria-hidden="true">
        <div className={s.monthHead}><h3><SkText w={128} /></h3><span className={s.icon} /></div>
        <div className={s.week}>{WEEK_LETTERS.map((l, i) => <span key={i}>{l}</span>)}</div>
        <div className={s.days}>{skRows(35, i => <span key={i} className={s.day}><SkText w={16} /><span className={s.dots} /></span>)}</div>
      </section>
      <section className={s.types} aria-hidden="true">
        <h3>Por tipo</h3>
        {skRows(4, i => <div key={i} className={s.typeRow}><SkCircle size={7} /><SkText w={skWidth(i, 0.7)} /></div>)}
      </section>
    </>
  )
}

/** La Agenda completa (al entrar, antes de que cargue la pantalla). */
export function AgendaPageSkeleton() {
  return (
    <div className={s.agenda}>
      <div className={l.head}>
        <h2>Agenda</h2>
        <span className={`${l.headCount} ${s.headCount}`}><SkText w={110} inline /></span>
      </div>
      <section className={l.card}>
        <ViewTabsSkeleton labels={AGENDA_VIEWS.map(v => v.label)} />
        <div className={s.layout}>
          <div className={s.top}>
            <div className={s.capture} aria-hidden="true">
              <span className={s.capField}><Plus /><input placeholder="¿Qué hay que hacer?" disabled aria-label="¿Qué hay que hacer?" /></span>
              {[104, 100, 92, 84].map(w => <Sk key={w} w={w} h={38} r={6} />)}
            </div>
          </div>
          <aside className={s.side}><div className={s.sideIn}><AgendaSideSkeleton /></div></aside>
          <AgendaListSkeleton />
        </div>
      </section>
    </div>
  )
}
