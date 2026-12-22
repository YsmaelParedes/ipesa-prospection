/**
 * Sistema Comercial mientras carga: cada pestaña con las mismas clases que su
 * vista real (HoyView y OportunidadesView) para que al llegar los
 * datos nada cambie de lugar.
 */
import { ChevronRight, Search } from 'lucide-react'
import { Loading, Sk, SkCircle, SkText, skRows, skWidth } from '@/components/Skeleton'
import { STAGES, STAGE_INFO } from '@/lib/opportunities'
import { CardsSkeleton } from './OppBoard'
import { OppHead } from './OppTable'
import l from '../contactos/contactos.module.css'
import o from './oportunidades.module.css'
import s from './comercial.module.css'

/** Cuadro de iniciales (el avatar del sistema comercial es cuadrado). */
const Av = ({ size = 36 }: { size?: number }) => <Sk w={size} h={size} r={size > 40 ? 8 : 6} />

/** Buscador y filtros (zona, segmento) como los de <Filters>. */
export function FiltersSkeleton({ placeholder }: { placeholder: string }) {
  return (
    <div className={s.filters}>
      <Sk w={190} h={38} r={8} />
      <Sk w={190} h={38} r={8} />
      <label className={s.search}>
        <Search size={16} />
        <input type="search" placeholder={placeholder} aria-label={placeholder} disabled />
      </label>
    </div>
  )
}

/* ── Hoy ── */

function HoyRows({ rows = 8 }: { rows?: number }) {
  return (
    <>
      <div className={s.groupHead}><SkText w={90} /></div>
      {skRows(rows, i => (
        <div key={i} className={s.row}>
          <Av />
          <span style={{ minWidth: 0 }}>
            <span className={s.name}><SkText w={skWidth(i, 0.8)} /></span>
            <span className={s.meta}><SkText w={skWidth(i + 3, 0.5)} /></span>
          </span>
          <span className={s.when}><SkText w={44} /></span>
        </div>
      ))}
    </>
  )
}

function HoyCards({ rows = 5 }: { rows?: number }) {
  return (
    <div className={s.cards}>
      <div className={s.cardGroup}><SkText w={90} /></div>
      {skRows(rows, i => (
        <article key={i} className={`${s.elev} ${s.card}`}>
          <div className={s.cardTop}>
            <Av />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className={s.name}><SkText w={skWidth(i, 0.8)} /></span>
              <span className={s.meta}><SkText w={skWidth(i + 3, 0.55)} /></span>
              <span style={{ display: 'block', marginTop: 6 }}><Sk w={86} h={18} r={4} /></span>
            </span>
            <span className={s.when}><SkText w={50} /></span>
          </div>
          <div className={s.actions}><Sk w="auto" h={44} r={8} style={{ flex: 1 }} /><Sk w="auto" h={44} r={8} style={{ flex: 1 }} /></div>
        </article>
      ))}
    </div>
  )
}

/** Ficha del cliente (a la derecha en computadora, encima en celular). */
export function ContactPaneSkeleton() {
  return (
    <Loading label="Cargando la ficha del cliente…">
      <div className={s.paneHead}>
        <Av size={44} />
        <div className={s.paneWho}>
          <h2 className={s.paneTitle}><SkText w="70%" /></h2>
          <p className={s.paneSub}><SkText w="85%" /></p>
          <div className={s.tags}><Sk w={80} h={18} r={4} /><Sk w={44} h={18} r={4} /><Sk w={56} h={18} r={4} /></div>
        </div>
        <div className={s.headActs}>{skRows(3, i => <Sk key={i} w={i ? 104 : 168} h={40} r={8} style={{ flex: '1 1 auto' }} />)}</div>
      </div>
      <div className={s.paneBody}>
        <div className={s.paneMain}>
          <div className={s.section}>
            <div className={s.stepHead}><span className={s.stepN}>1</span>¿Qué hiciste?</div>
            <Sk h={48} r={8} />
            <div className={s.stepHead} style={{ marginTop: 14 }}><span className={s.stepN}>2</span>¿Cómo te fue?</div>
            <div className={s.results}>{skRows(6, i => <Sk key={i} h={52} r={8} />)}</div>
            <div className={s.stepHead} style={{ marginTop: 14 }}><span className={s.stepN}>3</span>Nota y siguiente paso</div>
            <Sk h={64} r={8} />
          </div>
        </div>
        <div className={s.paneSide}>
          <div className={s.section}>
            <div className={s.sectionTitle}>Datos</div>
            <dl className={s.kv}>
              <dt>Teléfono</dt><dd><SkText w={96} /></dd>
              <dt>Correo</dt><dd><SkText w={120} /></dd>
            </dl>
          </div>
          <div className={s.section}>
            <div className={s.sectionTitle}>Historial</div>
            <HistorySkeleton />
          </div>
        </div>
      </div>
    </Loading>
  )
}

/** Historial de actividades de un cliente. */
export function HistorySkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className={s.history} aria-hidden="true">
      {skRows(rows, i => (
        <div key={i} className={s.hItem}>
          <span><SkText w={44} /></span>
          <div><SkText w={skWidth(i, 0.8)} /><SkText w={skWidth(i + 4, 0.5)} /></div>
        </div>
      ))}
    </div>
  )
}

const STATS = ['Efectivos', 'Cotiz.', 'Seguim.', 'Ventas']
const SUBS: [string, string][] = [['Pendientes', 'var(--brand)'], ['Nuevos', 'var(--c-cyan-ink)'], ['Para visita', 'var(--ink-3)']]

/** Pestaña Hoy: avance del día, Pendientes / Nuevos / Para visita y la lista. */
export function HoySkeleton() {
  const subTabs = (
    <div className={s.subTabs}>
      {SUBS.map(([label, color]) => (
        <span key={label} className={s.subTab}><span className={s.dot} style={{ background: color }} />{label} <SkText w={22} inline /></span>
      ))}
    </div>
  )
  return (
    <Loading label="Cargando tu lista de hoy…">
      <div className={s.skWide}>
        <div className={s.dayBar}>
          {subTabs}
          <div className={`${s.elev} ${s.dayStats}`}>
            <span className={s.dayCalls}>Llamadas<span className={s.bar} style={{ display: 'block' }} /><SkText w={40} inline /></span>
            {STATS.map(label => <span key={label} className={s.dayStat}><SkText w={28} inline /> {label}</span>)}
          </div>
        </div>
        <div className={s.todayGrid}>
          <div className={`${s.elev} ${s.listCard}`}>
            <div className={s.listFilters}><FiltersSkeleton placeholder="Buscar en toda la base: negocio o teléfono" /></div>
            <HoyRows />
          </div>
          <aside className={`${s.elev} ${s.pane}`}><ContactPaneSkeleton /></aside>
        </div>
      </div>
      <div className={s.skNarrow}>
        <div className={`${s.elev} ${s.strip}`}>
          <div className={s.bigbar}>
            <span className={s.progressRow}><span>Llamadas de hoy</span><b className={s.num}><SkText w={52} /></b></span>
            <span className={s.bar} style={{ display: 'block' }} />
          </div>
          <div className={s.stats}>
            {STATS.map(label => <div key={label} className={s.stat}><b className={s.num}><SkText w={32} style={{ margin: '3px auto' }} /></b>{label}</div>)}
          </div>
        </div>
        {subTabs}
        <FiltersSkeleton placeholder="Buscar en toda la base: negocio o teléfono" />
        <HoyCards />
      </div>
    </Loading>
  )
}

/* ── Oportunidades ── */

/** La tabla mientras carga (la página ya muestra sus pestañas y sus filtros). */
export function OppTableSkeleton({ rows = 9, closed = null, owner = true }: { rows?: number; closed?: 'ganada' | 'perdida' | null; owner?: boolean }) {
  return (
    <Loading label="Cargando oportunidades…">
      <table className={`${l.t} ${o.table}`}>
        <OppHead closed={closed} owner={owner} />
        <tbody>
          {skRows(rows, i => (
            <tr key={i}>
              <td>
                <div className={l.who}>
                  <span className={l.ava} style={{ background: 'none' }}><SkCircle size={32} /></span>
                  <div className={l.whoText} style={{ flex: 1 }}>
                    <span className={l.name}><SkText w={skWidth(i, 1.4)} style={{ maxWidth: 180 }} /></span>
                    <span className={l.sub}><SkText w={skWidth(i + 4, 1.1)} style={{ maxWidth: 130 }} /></span>
                  </div>
                </div>
              </td>
              {!closed && <td><Sk w={76} h={20} r={5} /></td>}
              <td className={o.right}><SkText w={62} inline /></td>
              {!closed && <td className={`${o.right} ${o.colExpected}`}><SkText w={56} inline /></td>}
              <td className={o.nowrap}><SkText w={44} /></td>
              <td><SkText w={skWidth(i + 1)} style={{ maxWidth: 130 }} /></td>
              <td className={l.colActs}>{owner && <span className={l.owner}><SkText w={skWidth(i + 4)} style={{ maxWidth: 96 }} /></span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Loading>
  )
}

/** Oportunidades al entrar: el tablero (o la lista, si así la dejaste) y, en el celular, una etapa. */
export function OportunidadesSkeleton({ mode = 'tablero' }: { mode?: 'tablero' | 'lista' }) {
  const search = (
    <label className={`list-search ${l.search}`}>
      <Search size={16} style={{ color: 'var(--muted)', flexShrink: 0 }} />
      <input placeholder="Buscar oportunidad" disabled aria-label="Buscar oportunidad" />
    </label>
  )
  return (
    <Loading label="Cargando oportunidades…" className={mode === 'tablero' ? 'fill-page' : undefined}>
      <div className={mode === 'tablero' ? `${o.onlyWide} fill-page` : o.onlyWide}>
        <section className={mode === 'tablero' ? `${l.card} ${o.fill} fill-page` : l.card}>
          <div className={`status-tabs ${l.tabs}`} aria-hidden="true">
            {[118, 34, 164, 58, 60].map((w, i) => <span key={i} className={`status-tab ${i ? '' : 'active'}`}><SkText w={w} inline /><Sk w={22} h={18} r={4} /></span>)}
          </div>
          <div className={`${l.bar} ${mode === 'tablero' ? o.noLine : ''}`}>
            {search}
            <div className={l.filters} aria-hidden="true">{[112, 72, 98, 96].map((w, i) => <Sk key={i} w={w} h={32} r={6} />)}</div>
            <div className={o.seg} aria-hidden="true"><Sk w={92} h={28} r={4} /><Sk w={68} h={28} r={4} /></div>
          </div>
          {mode === 'lista' ? <OppTableSkeleton /> : (
            <div className={o.board}>
              {STAGES.map((stage, i) => (
                <div key={stage} className={o.col}>
                  <div className={o.colHead}><span className={o.chip} style={{ margin: 0, background: STAGE_INFO[stage].bg, color: STAGE_INFO[stage].color }}>{STAGE_INFO[stage].title}</span><SkText w={18} inline style={{ marginInlineStart: 'auto' }} /></div>
                  <div className={o.scroll}><CardsSkeleton stage={stage} rows={[5, 4, 3, 2][i]} /></div>
                  <div className={o.colFoot}><SkText w={56} inline /></div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
      <div className={o.onlyPhone}>
        <div className={`status-tabs ${o.stages}`} aria-hidden="true">
          {STAGES.map(stage => <span key={stage} className={`status-tab ${stage === 'cotizacion' ? 'active' : ''}`}>{STAGE_INFO[stage].tab}<Sk w={22} h={18} r={4} /></span>)}
        </div>
        <div className={o.sum} aria-hidden="true">
          <div><b><SkText w={104} /></b><span><SkText w={62} /></span></div>
          <div className={o.pickers}><Sk w={132} h={40} r={6} /></div>
        </div>
        <CardsSkeleton stage="cotizacion" rows={5} />
      </div>
    </Loading>
  )
}

/* ── Listas dentro de ventanas ── */

/** Clientes de lo cotizado o vendido en un periodo (AmountDetail). */
export function AmountRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Loading label="Cargando clientes…" className={s.detailList}>
      {skRows(rows, i => (
        <div key={i} className={s.detailRow}>
          <Sk w={34} h={34} r={6} />
          <span className={s.detailWho}><b><SkText w={skWidth(i, 0.8)} /></b><span><SkText w={skWidth(i + 3, 0.6)} /></span></span>
          <span className={s.detailAmt}><b className={s.num}><SkText w={64} /></b></span>
        </div>
      ))}
    </Loading>
  )
}

/** «Lo que hiciste hoy» (DoneToday). */
export function DoneRowsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Loading label="Cargando lo de hoy…">
      {skRows(rows, i => (
        <div key={i} className={s.doneRow}>
          <span className={`${s.num} ${s.doneHour}`}><SkText w={36} /></span>
          <span style={{ minWidth: 0 }}>
            <span className={s.name}><SkText w={skWidth(i, 0.7)} /></span>
            <span className={s.meta}><SkText w={skWidth(i + 4, 0.9)} /></span>
          </span>
          <ChevronRight size={16} style={{ color: 'var(--line-strong)' }} />
        </div>
      ))}
    </Loading>
  )
}

/** Sistema Comercial completo (al entrar, antes de que cargue la pantalla). Las pestañas, solo en el celular. */
export function ComercialPageSkeleton({ tab }: { tab?: string | null }) {
  const current = tab === 'oportunidades' ? tab : 'hoy'
  return (
    <>
      <div className={`${s.tabsRow} page-tabs`}>
        <div className={s.tabs}>
          <span className={s.tab} aria-selected={current === 'hoy'}>Hoy</span>
          <span className={s.tab} aria-selected={current === 'oportunidades'}>Oportunidades</span>
        </div>
      </div>
      {current === 'oportunidades' ? <OportunidadesSkeleton /> : <HoySkeleton />}
    </>
  )
}
