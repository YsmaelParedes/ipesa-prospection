/**
 * Sistema Comercial mientras carga: cada pestaña con las mismas clases que su
 * vista real (HoyView, CarteraView, OportunidadesView) para que al llegar los
 * datos nada cambie de lugar.
 */
import { ArrowLeft, ChevronRight, Search } from 'lucide-react'
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { STAGES } from './stages'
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

/** Cifras de arriba (los nombres de cada una ya se ven). */
export function KpisSkeleton({ labels }: { labels: string[] }) {
  return (
    <div className={s.kpis}>
      {labels.map(label => (
        <div key={label} className={`${s.elev} ${s.kpi}`}>
          <small>{label}</small>
          <b className={s.num}><SkText w={64} /></b>
        </div>
      ))}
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
            <div className={s.stepHead}><span className={s.stepN}>1</span>Tipo de actividad</div>
            <Sk h={48} r={8} />
            <div className={s.stepHead} style={{ marginTop: 14 }}><span className={s.stepN}>2</span>Resultado</div>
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

/** Página del cliente (ContactPanel variant="page"): encabezado, Registrar e Historial. */
export function ClientPageSkeleton({ backLabel, onBack }: { backLabel?: string; onBack?: () => void }) {
  return (
    <div className={s.cPage}>
      <button type="button" className={`link-btn muted ${s.cBack}`} onClick={onBack}><ArrowLeft size={14} aria-hidden="true" /> {backLabel ?? 'Regresar'}</button>
      <Loading label="Cargando la ficha del cliente…" className={s.cPage}>
        <section className={s.cHead}>
          <div className={s.cTop}>
            <Av size={52} />
            <div className={s.cWho}>
              <h2 className={s.cName}><SkText w="40%" /></h2>
              <div className={s.tags}><Sk w={80} h={18} r={4} /><Sk w={44} h={18} r={4} /><Sk w={64} h={18} r={4} /></div>
            </div>
            <div className={s.headActs}>{skRows(3, i => <Sk key={i} w={i ? 112 : 96} h={40} r={8} />)}</div>
          </div>
          <dl className={s.cData}>
            {['Teléfono', 'Correo', 'Zona'].map(k => <div key={k}><dt>{k}</dt><dd><SkText w={96} /></dd></div>)}
          </dl>
        </section>
        <div className={s.cCols}>
          <div className={`${s.elev} ${s.cReg}`}>
            <div className={s.cRegHead}><h3 className={s.sectionTitle}>Registrar actividad</h3></div>
            <div className={s.step}>
              <div className={s.stepHead}><span className={s.stepN}>1</span>Tipo de actividad</div>
              <Sk h={48} r={8} />
            </div>
            <div className={s.step}>
              <div className={s.stepHead}><span className={s.stepN}>2</span>Resultado</div>
              <div className={s.results}>{skRows(6, i => <Sk key={i} h={52} r={8} />)}</div>
            </div>
            <div className={s.step}>
              <div className={s.stepHead}><span className={s.stepN}>3</span>Nota y siguiente paso</div>
              <Sk h={64} r={8} />
            </div>
          </div>
          <div className={s.cSide}>
            <section className={`${s.elev} ${s.cCard}`}>
              <div className={s.sectionTitle}>Historial</div>
              <HistorySkeleton />
            </section>
            <section className={`${s.elev} ${s.cCard}`}>
              <div className={s.sectionTitle}>Cotizaciones</div>
              <Sk h={56} r={8} />
            </section>
          </div>
        </div>
      </Loading>
    </div>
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

/* ── Cartera ── */

/** Filas de la cartera (con su encabezado de columnas). */
export function CarteraRowsSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <Loading label="Cargando la cartera…">
      <div className={`${s.pRow} ${s.pHead}`} aria-hidden="true">
        <span /><span>Cliente</span><span className={s.optional}>Próximo paso</span>
        <span className={s.optional}>Responsable</span><span className={s.optional}>Cuándo</span><span>Avance</span>
      </div>
      {skRows(rows, i => (
        <div key={i} className={s.pRow}>
          <Av />
          <span style={{ minWidth: 0 }}>
            <span className={s.name}><SkText w={skWidth(i, 0.9)} /></span>
            <span className={s.meta}><SkText w={skWidth(i + 4, 0.6)} /></span>
          </span>
          <span className={`${s.optional} ${s.meta}`} style={{ margin: 0 }}><SkText w={skWidth(i + 2, 0.8)} /></span>
          <span className={`${s.optional} ${s.meta}`} style={{ margin: 0 }}><SkText w={70} /></span>
          <span className={`${s.optional} ${s.when}`}><SkText w={56} /></span>
          <span><Sk w={86} h={20} r={6} /></span>
        </div>
      ))}
    </Loading>
  )
}

export function CarteraSkeleton() {
  return (
    <>
      <div className={s.funnel}>
        {STAGES.map(([key, label, color]) => (
          <div key={key} className={s.fbox}>
            <small>{label}</small>
            <b className={s.num}><SkText w={48} /></b>
            <i style={{ background: color }} />
          </div>
        ))}
      </div>
      <FiltersSkeleton placeholder="Buscar en la cartera: negocio o teléfono" />
      <div className={`${s.elev} ${s.listCard}`}><CarteraRowsSkeleton /></div>
    </>
  )
}

/* ── Oportunidades ── */

export function OportunidadesRowsSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <>
      <div className={`${s.oppRow} ${s.oppHead}`} aria-hidden="true">
        <span>Cliente</span><span className={s.optional}>Zona</span><span className={s.optional}>Cotizado el</span>
        <span className={s.optional}>Sin contacto</span><span className={`${s.right} ${s.optional}`}>Monto</span>
        <span className={`${s.right} ${s.optional}`}>Prob.</span><span />
      </div>
      {skRows(rows, i => (
        <div key={i} className={s.oppRow}>
          <span style={{ minWidth: 0 }}>
            <span className={s.name}><SkText w={skWidth(i, 0.9)} /></span>
            <span className={s.meta}><SkText w={skWidth(i + 3, 0.6)} /></span>
          </span>
          <span className={s.optional}><SkText w={70} /></span>
          <span className={s.optional}><SkText w={52} /></span>
          <span className={s.optional}><SkText w={48} /></span>
          <span className={`${s.right} ${s.optional}`}><SkText w={70} style={{ marginLeft: 'auto' }} /></span>
          <span className={`${s.right} ${s.optional}`}><SkText w={36} style={{ marginLeft: 'auto' }} /></span>
          <span className={s.oppActs}><Sk w={74} h={30} r={6} /><Sk w={64} h={30} r={6} /><Sk w={92} h={30} r={6} /></span>
        </div>
      ))}
    </>
  )
}

/** «filters»: la fila de «Mías / De todo el equipo» y el segmento (solo si la vista los va a mostrar). */
export function OportunidadesSkeleton({ filters = false }: { filters?: boolean }) {
  return (
    <Loading label="Cargando oportunidades…">
      <KpisSkeleton labels={['Cotizaciones abiertas', 'Cotizado', 'Esperado (monto × probabilidad)', 'Más de 7 días sin contacto']} />
      {filters && <div className={s.filters}><Sk w={64} h={33} r={6} /><Sk w={150} h={33} r={6} /><Sk w={190} h={38} r={8} /></div>}
      <div className={`${s.elev} ${s.listCard}`}><OportunidadesRowsSkeleton /></div>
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
  const current = tab === 'cartera' || tab === 'oportunidades' ? tab : 'hoy'
  return (
    <>
      <div className={`${s.tabsRow} page-tabs`}>
        <div className={s.tabs}>
          <span className={s.tab} aria-selected={current === 'hoy'}>Hoy</span>
          <span className={s.tab} aria-selected={current === 'cartera'}>Cartera</span>
          <span className={s.tab} aria-selected={current === 'oportunidades'}>Oportunidades</span>
        </div>
      </div>
      {current === 'cartera' ? <CarteraSkeleton /> : current === 'oportunidades' ? <OportunidadesSkeleton /> : <HoySkeleton />}
    </>
  )
}
