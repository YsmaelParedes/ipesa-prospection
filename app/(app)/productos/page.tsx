'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Download, Package, Tag, Trash2, Upload, X } from 'lucide-react'
import { apiFetch } from '@/lib/apiClient'
import { useSession } from '@/lib/profile'
import { notifyDataChanged } from '@/lib/crmEvents'
import { useCachedQuery } from '@/lib/useCachedQuery'
import { stillListed, usePagedList } from '@/lib/usePagedList'
import { PRODUCT_ORDERS, mainListOf, productViews, shownLists, type PriceList, type Product, type ProductFacets } from '@/lib/products'
import { downloadProductsWorkbook } from '@/lib/exportData'
import { LoadFailed } from '@/components/LoadFailed'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { PlanLimitHint } from '@/components/PlanLimitHint'
import { PageCount } from '@/components/PageCount'
import { SkText } from '@/components/Skeleton'
import { MoreMenu, PageTools } from '@/components/list/PageTools'
import { ListEmpty, ListFoot, ListSearch, OrderPicker, PickFilter, ViewTabs } from '@/components/list/parts'
import { ProductTableSkeleton } from './Skeletons'
import { ProductTable } from './ProductTable'
import { ImportProductsModal } from './ImportProductsModal'
import { PriceListsModal } from './PriceListsModal'
import { fmtCount } from './ui'
import l from '@/components/list/list.module.css'

type ListData = { products: Product[]; total: number; lists: PriceList[] }
type ListsData = { lists: (PriceList & { count: number })[]; total: number }

const NO_LISTS: PriceList[] = []

/**
 * Productos: el catálogo de la tienda por categoría, con buscador y filtros.
 * Todo el equipo lo consulta; los administradores importan, agregan, editan,
 * borran, descargan y administran las listas de precios.
 */
export default function ProductosPage() {
  const router = useRouter()
  const session = useSession()
  const readonly = session?.store?.access === 'readonly'
  const canEdit = !!session?.isAdmin && !readonly
  const [q, setQ] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [brand, setBrand] = useState('')
  const [order, setOrder] = useState<string>('name')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [dialog, setDialog] = useState<null | 'import' | 'lists' | 'delete'>(null)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const [toast, setToast] = useState('')

  // Busca cuando dejas de escribir (no una petición por letra)
  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 280)
    return () => clearTimeout(t)
  }, [q])
  // Otra búsqueda o filtro empieza sin selección
  useEffect(() => { setSelected(new Set()) }, [query, category, brand, order])

  const params = new URLSearchParams()
  if (query) params.set('q', query)
  if (category) params.set('category', category)
  if (brand) params.set('brand', brand)
  if (order !== 'name') params.set('order', order)
  const list = usePagedList<Product, ListData>(`/api/data/products${params.size ? `?${params}` : ''}`, d => d.products)
  // Al guardar algo se actualizan solos (lib/queryPolicy), sin quitar los filtros ni las categorías mientras llegan
  const { data: facets } = useCachedQuery<ProductFacets>('/api/data/products/facets', { keep: true })
  const { data: listsData, error: listsError } = useCachedQuery<ListsData>('/api/data/products/lists', { keep: true })

  const { data, rows } = list
  // «Borrar 5» siempre son 5 que se ven: el que ya no está en la lista se suelta
  const listed = stillListed(selected, rows)
  if (listed !== selected) setSelected(listed)
  if (dialog === 'delete' && !listed.size && !busy) setDialog(null)
  const filtered = !!(query || category || brand)
  const total = listsData?.total

  const showToast = (text: string) => { setToast(text); setTimeout(() => setToast(''), 2600) }
  const toggle = (id: string) => setSelected(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })

  const toggleAll = () => setSelected(prev => {
    const all = rows.every(p => prev.has(p.id))
    const next = new Set(prev)
    rows.forEach(p => (all ? next.delete(p.id) : next.add(p.id)))
    return next
  })

  async function remove() {
    setBusy(true); setActionError('')
    try {
      const r = await apiFetch('/api/data/products', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [...selected] }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setActionError(d.error || 'No se pudieron borrar'); return }
      list.edit(shown => ({ ...shown, products: shown.products.filter(p => !selected.has(p.id)), total: shown.total - (d.deleted ?? 0) }))
      setDialog(null); setSelected(new Set())
      notifyDataChanged('product')
      showToast(d.deleted === 1 ? 'Producto borrado' : `${fmtCount(d.deleted ?? 0)} productos borrados`)
    } catch {
      setActionError('Sin conexión. Intenta de nuevo.')
    } finally {
      setBusy(false)
    }
  }

  async function download() {
    if (!session?.store) return
    setDownloading(true)
    try {
      const n = await downloadProductsWorkbook(session.store.slug, { withCost: true })
      showToast(`Descargaste ${fmtCount(n)} producto${n === 1 ? '' : 's'}`)
    } catch (e) {
      showToast((e as Error).message || 'No se pudo descargar')
    } finally {
      setDownloading(false)
    }
  }

  const allLists = data?.lists ?? NO_LISTS
  const clear = () => { setCategory(''); setBrand(''); setQ(''); setQuery('') }
  const menu = (
    <MoreMenu actions={[
      canEdit && { label: 'Listas de precios', icon: Tag, onSelect: () => setDialog('lists') },
      canEdit && { label: 'Importar productos', icon: Upload, onSelect: () => setDialog('import') },
      !!session?.isAdmin && !!total && { label: 'Descargar Excel', icon: Download, onSelect: download, disabled: downloading },
    ]} />
  )
  const countText = total === undefined ? (listsError ? '' : null) : total ? `${fmtCount(total)} producto${total === 1 ? '' : 's'}` : ''

  return (
    <>
      <PageCount>{countText ?? <SkText w={96} inline />}</PageCount>
      <PageTools>{menu}</PageTools>
      {canEdit && total !== undefined && <PlanLimitHint kind="products" used={total} />}
      {/* Celular: el título con su total y su menú. En computadora van en el renglón del título */}
      <div className={l.head}>
        <h2>Productos</h2>
        <span className={l.headCount}>{countText ?? <SkText w={80} inline />}</span>
        <div className={l.headTools}>{menu}</div>
      </div>

      <section className={l.card} aria-label="Lista de productos">
        {total !== 0 && <ViewTabs value={category} onChange={setCategory} views={productViews(facets, category).map(c => ({
          key: c, label: c || 'Todos', count: c ? (facets ? facets.category_counts?.[c] ?? null : undefined) : total ?? (listsError ? null : undefined),
        }))} />}
        {selected.size > 0 ? (
          <div className={l.selBar}>
            <strong aria-live="polite">{selected.size === 1 ? '1 producto seleccionado' : `${fmtCount(selected.size)} productos seleccionados`}</strong>
            <button type="button" className={`btn ${l.selCancel}`} onClick={() => setSelected(new Set())}><X size={14} aria-hidden="true" /> Cancelar</button>
            <div className={l.selActions}>
              <button type="button" className={`btn ${l.selDelete}`} onClick={() => { setActionError(''); setDialog('delete') }}><Trash2 size={14} aria-hidden="true" /> Borrar</button>
            </div>
          </div>
        ) : total !== 0 && (
          <div className={l.bar}>
            <ListSearch value={q} onChange={setQ} placeholder="Buscar por nombre o SKU" label="Buscar productos: nombre, SKU o código de barras" />
            <div className={l.filters}>
              {!!facets?.categories.length && (
                <PickFilter value={category} onChange={setCategory} label="Categoría" options={[{ value: '', label: 'Todas las categorías' }, ...facets.categories.map(c => ({ value: c, label: c }))]} />
              )}
              {!!facets?.brands.length && (
                <PickFilter value={brand} onChange={setBrand} label="Marca" options={[{ value: '', label: 'Todas las marcas' }, ...facets.brands.map(b => ({ value: b, label: b }))]} />
              )}
              {filtered && <button type="button" className={l.clear} onClick={clear}>Limpiar</button>}
            </div>
            <OrderPicker value={order} onChange={setOrder} options={PRODUCT_ORDERS} />
          </div>
        )}

        {list.loading ? (
          <ProductTableSkeleton check={canEdit} />
        ) : !data ? (
          <LoadFailed message={list.error?.message || 'No se pudieron cargar los productos'} onRetry={list.reload} />
        ) : !rows.length && !filtered ? (
          <ListEmpty icon={<Package />} title="Todavía no hay productos" actions={canEdit && (
            <button type="button" className="btn btn-ghost" onClick={() => setDialog('import')}><Upload aria-hidden="true" /> Importar tu Excel</button>
          )}>
            {canEdit
              ? 'Importa el Excel de tu punto de venta (con tus listas de precios) o agrega tus productos uno por uno. Después los eliges al hacer una cotización.'
              : 'Cuando tu administrador cargue los productos de la tienda, aquí los verás con sus precios y los podrás elegir al cotizar.'}
          </ListEmpty>
        ) : !rows.length ? (
          <div className="empty-state">Ningún producto coincide. Prueba con otra palabra, el SKU o el código de barras. <button type="button" className="link-btn" onClick={clear}>Quitar filtros</button></div>
        ) : (
          <ProductTable list={rows} lists={shownLists(allLists)} mainId={mainListOf(allLists)?.id} selected={canEdit ? selected : null}
            onToggle={toggle} onToggleAll={toggleAll} onOpen={id => router.push(`/productos/${id}`)} />
        )}
        {data && rows.length > 0 && (
          <ListFoot shown={rows.length} total={data.total} more={list.more} full={list.full} busy={list.loadingMore} failed={list.moreFailed} onMore={list.loadMore}>
            {session?.isAdmin && (
              <>
                {canEdit && <button type="button" className="btn btn-ghost" onClick={() => setDialog('import')}><Upload size={14} aria-hidden="true" /> Importar</button>}
                <button type="button" className="btn btn-ghost" onClick={download} disabled={downloading}><Download size={14} aria-hidden="true" /> {downloading ? 'Preparando…' : 'Exportar'}</button>
              </>
            )}
          </ListFoot>
        )}
      </section>

      {dialog === 'import' && <ImportProductsModal onClose={() => setDialog(null)} />}
      {dialog === 'lists' && <PriceListsModal onClose={() => setDialog(null)} onSaved={() => { setDialog(null); notifyDataChanged('product'); showToast('Listas de precios guardadas') }} />}
      <ConfirmDialog open={dialog === 'delete'} busy={busy} error={actionError}
        title={selected.size === 1 ? '¿Borrar 1 producto?' : `¿Borrar ${fmtCount(selected.size)} productos?`}
        confirmLabel="Borrar" busyLabel="Borrando…"
        onConfirm={remove} onCancel={() => { setDialog(null); setActionError('') }}>
        Las cotizaciones que ya los usaron no cambian. No se puede deshacer.
      </ConfirmDialog>

      {toast && <div className="toast-fixed" role="status"><Check size={14} strokeWidth={2.4} style={{ color: 'var(--warning-fill)' }} />{toast}</div>}
    </>
  )
}
