/**
 * Agenda mientras carga: la captura, los mismos grupos y renglones que page.tsx
 * y, al lado, el calendario del mes y los tipos, en gris.
 */
import { CalendarDays, Plus } from 'lucide-react'
import { Loading, Sk, SkCircle, SkText, skRows, skWidth } from '@/components/Skeleton'
import { WEEK_LETTERS } from '@/lib/agenda'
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
      <section className={`${s.panel} ${s.month}`} aria-hidden="true">
        <div className={s.monthHead}><h3><SkText w={128} /></h3><span className={s.icon} /></div>
        <div className={s.week}>{WEEK_LETTERS.map((l, i) => <span key={i}>{l}</span>)}</div>
        <div className={s.days}>{skRows(35, i => <span key={i} className={s.day}><SkText w={16} /><span className={s.dots} /></span>)}</div>
      </section>
      <section className={`${s.panel} ${s.types}`} aria-hidden="true">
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
      <div className={s.head}>
        <h2>Agenda</h2>
        <span className={s.headCount}><SkText w={110} inline /></span>
      </div>
      <div className={s.layout}>
        <div className={s.top}>
          <div className={s.capture} aria-hidden="true">
            <div className={s.capTop}>
              <span className={s.capField} style={{ fontSize: 14.5, color: 'var(--muted)' }}><Plus /> ¿Qué hay que hacer?</span>
              <Sk w={84} h={36} r={6} />
            </div>
            <div className={s.capRow}>
              {[82, 106, 84, 110, 98].map((w, i) => <Sk key={i} w={w} h={32} r={6} />)}
              <span className={s.capSide}><Sk w={84} h={32} r={6} /><Sk w={92} h={32} r={6} /></span>
            </div>
          </div>
          <div className={s.controls} aria-hidden="true">
            <div className={s.seg}>
              <span aria-pressed="true">Pendientes <SkText w={14} inline style={{ marginLeft: 5 }} /></span>
              <span>Completados <SkText w={14} inline style={{ marginLeft: 5 }} /></span>
            </div>
            <span className={`${s.chip} ${s.sideBtn}`}><CalendarDays /> Calendario</span>
          </div>
        </div>
        <aside className={s.side}><AgendaSideSkeleton /></aside>
        <AgendaListSkeleton />
      </div>
    </div>
  )
}
