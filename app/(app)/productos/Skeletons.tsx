/**
 * Productos mientras carga: la lista (vistas, buscador y renglones) y la
 * ficha, con las mismas clases que las pantallas.
 */
import { Loading, Sk, SkText, skRows, skWidth } from '@/components/Skeleton'
import { BarSkeleton, ViewTabsSkeleton } from '@/components/list/parts'
import { ProductHead } from './ProductTable'
import l from '@/components/list/list.module.css'
import s from './productos.module.css'

export function ProductTableSkeleton({ rows = 10, check = false }: { rows?: number; check?: boolean }) {
  return (
    <Loading label="Cargando productos…">
      <table className={`${l.t} ${l.two} ${check ? l.manage : ''}`}>
        <ProductHead lists={[null]} check={check && <th className={l.check}><Sk w={16} h={16} r={4} /></th>} />
        <tbody>
          {skRows(rows, i => (
            <tr key={i}>
              {check && <td className={l.check}><Sk w={16} h={16} r={4} /></td>}
              <td className={`${l.cMain} ${l.skMain}`}>
                <div className={l.who}>
                  <Sk w={32} h={32} r={6} className={l.ico} />
                  <div className={l.whoText} style={{ flex: 1 }}><span className={l.name}><SkText w={skWidth(i, 1)} style={{ maxWidth: 260 }} /></span></div>
                </div>
              </td>
              <td className={l.cMeta}><SkText w={70} /></td>
              <td className={l.hide820}><SkText w={skWidth(i + 1)} style={{ maxWidth: 110 }} /></td>
              <td className={l.hide1080}><SkText w={56} /></td>
              <td className={l.cTag}><Sk w={64} h={22} r={4} style={{ display: 'inline-block' }} /></td>
              <td className={`${l.right} ${l.cSide}`}><SkText w={64} inline /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Loading>
  )
}

export function ProductsPageSkeleton() {
  return (
    <>
      <div className={l.head}>
        <h2>Productos</h2>
        <span className={l.headCount}><SkText w={80} inline /></span>
        <div className={l.headTools}><Sk w={40} h={40} r={6} /></div>
      </div>
      <section className={l.card}>
        <ViewTabsSkeleton labels={['Todos']} />
        <BarSkeleton placeholder="Buscar por nombre o SKU" filters={[164, 146]} />
        <ProductTableSkeleton />
        <div className={l.foot}><SkText w={150} inline /></div>
      </section>
    </>
  )
}

export function ProductSkeleton() {
  return (
    <Loading label="Abriendo el producto…">
      <div className={s.fichaHead}>
        <span className={s.back}><Sk w={17} h={17} r={4} /></span>
        <h2>Producto</h2>
      </div>
      <div className={s.ficha}>
        <div className={`${s.card} ${s.top}`}>
          <div>
            <SkText w={120} />
            <div className={s.name}><SkText w="80%" /></div>
            <SkText w={220} />
            <div className={s.figures}>
              {['Precio', 'Costo', 'Existencias'].map(l => <div key={l} className={s.figure}><small>{l}</small><strong><SkText w={90} /></strong></div>)}
            </div>
          </div>
          <div className={s.details}>{skRows(5, i => <SkText key={i} w={skWidth(i, 0.9)} />)}</div>
        </div>
        <div className={s.card}>
          <h3 className={s.cardTitle}>Listas de precios</h3>
          <div className={s.prices}>{skRows(4, i => <div key={i} className={s.priceRow}><span><SkText w={skWidth(i, 0.5)} /></span><span><SkText w={70} /></span><span><SkText w={40} /></span><span><SkText w={60} /></span></div>)}</div>
        </div>
      </div>
    </Loading>
  )
}
