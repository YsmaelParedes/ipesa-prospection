/**
 * Cotizaciones mientras carga: la lista (vistas, filtros y renglones) y el
 * editor (formulario y hoja), con las mismas clases que las pantallas.
 */
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { BarSkeleton, ViewTabsSkeleton } from '@/components/list/parts'
import { QUOTE_VIEWS } from '@/lib/quoteList'
import { QuoteHead } from './QuoteTable'
import l from '@/components/list/list.module.css'
import s from './cotizaciones.module.css'

export function QuoteTableSkeleton({ rows = 10, owner = true }: { rows?: number; owner?: boolean }) {
  return (
    <Loading label="Cargando cotizaciones…">
      <table className={`${l.t} ${l.two}`}>
        <QuoteHead owner={owner} />
        <tbody>
          {skRows(rows, i => (
            <tr key={i}>
              <td className={l.cMeta}><SkText w={34} inline /><span className={l.onlyNarrow}> <SkText w={90} inline /></span></td>
              <td className={`${l.cMain} ${l.skMain}`}><span className={l.name}><SkText w={skWidth(i, 0.8)} style={{ maxWidth: 220 }} /></span><span className={l.sub}><SkText w={skWidth(i + 2, 0.5)} style={{ maxWidth: 150 }} /></span></td>
              <td className={l.hide820}><SkText w={46} /></td>
              <td><SkText w={52} /></td>
              <td className={`${l.right} ${l.cSide}`}><SkText w={72} inline /></td>
              <td className={l.cTag}><Sk w={78} h={22} r={4} style={{ display: 'inline-block' }} /></td>
              {owner && <td className={l.hide940}><SkText w={skWidth(i + 4)} style={{ maxWidth: 110 }} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </Loading>
  )
}

export function QuotesPageSkeleton() {
  return (
    <>
      <div className={l.head}><h2>Cotizaciones</h2><div className={l.headTools}><Sk w={40} h={40} r={6} /></div></div>
      <p className={l.headNote}><SkText w={220} inline /></p>
      <section className={l.card}>
        <ViewTabsSkeleton labels={QUOTE_VIEWS.map(v => v.label)} />
        <BarSkeleton placeholder="Buscar cliente o folio" filters={[134, 134]} />
        <QuoteTableSkeleton />
        <div className={l.foot}><SkText w={150} inline /></div>
      </section>
    </>
  )
}

function CardSkeleton({ title, rows }: { title: string; rows: number }) {
  return (
    <div className={s.card}>
      <div className={s.cardHead}><h3>{title}</h3></div>
      {skRows(rows, i => <div key={i} style={{ marginBottom: 12 }}><SkText w={70} /><Sk h={36} r={6} style={{ marginTop: 6 }} /></div>)}
    </div>
  )
}

export function QuoteEditorSkeleton() {
  return (
    <Loading label="Abriendo la cotización…">
      <div className={s.editorHead}>
        <span className={s.back}><Sk w={17} h={17} r={4} /></span>
        <div className={s.titleBlock}><h2><SkText w={150} /></h2></div>
        <div className={s.headActions}><Sk w={96} h={36} r={8} /><Sk w={92} h={36} r={8} /><Sk w={36} h={36} r={8} /></div>
      </div>
      <div className={s.editor} data-tab="editar">
        <div className={s.form}>
          <CardSkeleton title="Cliente" rows={2} />
          <CardSkeleton title="Productos" rows={3} />
          <CardSkeleton title="Totales y condiciones" rows={2} />
        </div>
        <div className={s.previewCol}>
          <div className={s.previewBox} style={{ aspectRatio: '612 / 792', padding: '7%' }}>
            <Sk w="40%" h={22} r={4} />
            <div style={{ marginTop: '12%' }}><SkText w="55%" /></div>
            {skRows(5, i => <div key={i} style={{ marginTop: 10 }}><SkText w={skWidth(i, 0.6)} /></div>)}
            <div style={{ marginTop: '12%' }}>{skRows(4, i => <div key={i} style={{ marginTop: 14 }}><Sk h={12} r={3} /></div>)}</div>
          </div>
        </div>
      </div>
    </Loading>
  )
}
