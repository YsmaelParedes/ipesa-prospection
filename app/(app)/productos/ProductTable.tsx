'use client'

/* La lista de Productos: qué es, sus códigos, cómo se vende, cuánto hay y sus
   precios. En el celular, dos renglones por producto. */

import Link from 'next/link'
import { Package } from 'lucide-react'
import { fmtMoney } from '@/lib/quotes'
import { priceIn, type PriceList, type Product } from '@/lib/products'
import { StockTag } from './ui'
import l from '@/components/list/list.module.css'

/** Encabezados (también los usa el skeleton). `lists`: la lista principal y, si hay, la que sigue. */
export function ProductHead({ lists, check }: { lists: readonly (Pick<PriceList, 'id' | 'name'> | null)[]; check?: React.ReactNode }) {
  return (
    <thead>
      <tr>
        {check}
        <th scope="col">Producto</th>
        <th scope="col">SKU</th>
        <th scope="col" className={l.hide820}>Categoría</th>
        <th scope="col" className={l.hide1080}>Presentación</th>
        <th scope="col">Existencias</th>
        {lists.map((p, i) => <th key={p?.id ?? i} scope="col" className={`${l.right} ${i ? l.hide940 : ''}`}>{p?.name ?? 'Precio'}</th>)}
      </tr>
    </thead>
  )
}

export function ProductTable({ list, lists, mainId, selected, onToggle, onToggleAll, onOpen }: {
  list: readonly Product[]
  lists: readonly PriceList[]
  mainId: string | undefined
  /** Lo marcado; null si no se puede borrar (vendedor o cuenta en consulta). */
  selected: ReadonlySet<string> | null
  onToggle: (id: string) => void
  onToggleAll: () => void
  onOpen: (id: string) => void
}) {
  const none = <span className={l.muted}>—</span>
  const all = !!selected && list.every(p => selected.has(p.id))
  const price = (p: Product, id: string) => {
    const own = id === mainId ? priceIn(p, id, mainId).price : p.prices[id] ?? null
    return typeof own === 'number' ? <b>{fmtMoney(own)}</b> : <span className={l.muted}>Sin precio</span>
  }
  return (
    <table className={`${l.t} ${l.two} ${selected ? l.manage : ''}`}>
      <ProductHead lists={lists.length ? lists : [null]} check={selected && (
        <th className={l.check} onClick={onToggleAll}>
          <input type="checkbox" checked={all} onChange={onToggleAll} onClick={e => e.stopPropagation()} aria-label="Seleccionar los que se ven"
            ref={el => { if (el) el.indeterminate = !all && selected.size > 0 }} />
        </th>
      )} />
      <tbody>
        {list.map(p => (
          <tr key={p.id} className={selected?.has(p.id) ? l.sel : undefined} onClick={() => onOpen(p.id)}>
            {selected && (
              <td className={l.check} onClick={e => { e.stopPropagation(); onToggle(p.id) }}>
                <input type="checkbox" checked={selected.has(p.id)} onChange={() => onToggle(p.id)} onClick={e => e.stopPropagation()} aria-label={`Seleccionar ${p.name}`} />
              </td>
            )}
            <td className={l.cMain}>
              <div className={l.who}>
                <span className={l.ico} aria-hidden="true"><Package /></span>
                <div className={l.whoText}>
                  <Link href={`/productos/${p.id}`} className={l.name} onClick={e => e.stopPropagation()}>{p.name}</Link>
                  {p.barcode && <span className={l.sub}>{p.barcode}</span>}
                </div>
              </div>
            </td>
            <td className={`${l.nowrap} ${l.cMeta}`}>{p.sku ?? <span className={l.muted}>Sin SKU</span>}</td>
            <td className={l.hide820}>{p.category ?? none}</td>
            <td className={l.hide1080}>{p.unit ?? none}</td>
            <td className={`${l.nowrap} ${l.cTag}`}><StockTag p={p} /></td>
            {lists.length
              ? lists.map((pl, i) => <td key={pl.id} className={`${l.right} ${l.money} ${i ? l.hide940 : l.cSide}`}>{price(p, pl.id)}</td>)
              : <td className={`${l.right} ${l.cSide}`}><span className={l.muted}>Sin precio</span></td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
