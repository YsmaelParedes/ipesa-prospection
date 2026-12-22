/**
 * Descargar en Excel (solo navegador): pide la información que falte, arma el
 * archivo y lo guarda. Qué lleva cada archivo está en lib/exportSheets.
 *  · downloadStoreWorkbook: toda la información de la tienda, pedida por partes
 *    a /api/data/export.
 *  · downloadContactsWorkbook: los contactos que coinciden con los filtros, o todos.
 *  · downloadProductsWorkbook: los productos con las columnas que se importan.
 *  · downloadPerformanceWorkbook: el periodo que se ve en Reportes › Desempeño
 *    (o Mi avance), con cada cotización y cada venta.
 *  · downloadTeamTodayWorkbook: Reportes › Equipo hoy.
 *  · downloadOpportunitiesWorkbook: lo que se está viendo en Oportunidades.
 *  · downloadQuotesWorkbook: las cotizaciones de la vista y los filtros elegidos.
 *  · downloadCampaignsWorkbook: una campaña o los envíos que la forman.
 */
import { APP_NAME } from './brand'
import type { CampaignDetail } from './campaignKinds'
import { dayInZone } from './datetime'
import {
  campaignSheets, contactsSheet, opportunitySheets, performanceSheets, productsHelpSheet, productsSheet, quoteFilters, quoteSheets, storeSheets, teamTodaySheet,
  type AmountItem, type ExportStore, type PerformanceData,
} from './exportSheets'
import type { Opportunity } from './opportunities'
import { productFromRow, type PriceList, type ProductRow } from './products'
import { loadSession } from './profile'
import { parseFilters } from './reports'
import { XLSX_MIME, workbookBytes, type Sheet } from './workbook'

type Row = Record<string, any>

/** La tienda activa, para el encabezado y las fechas; si no se puede saber, el archivo sale sin su nombre. */
async function currentStore(): Promise<ExportStore> {
  const store = await loadSession().then(s => s?.store, () => null)
  return store ? { name: store.name, timezone: store.timezone } : {}
}
const todayIn = (store: ExportStore) => dayInZone(new Date().toISOString(), store.timezone)

function saveWorkbook(filename: string, title: string, store: ExportStore, sheets: Sheet[]) {
  const bytes = workbookBytes({ title, author: APP_NAME, footer: [store.name, title].filter(Boolean).join(' · '), sheets })
  const url = URL.createObjectURL(new Blob([bytes], { type: XLSX_MIME }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  // El navegador necesita un momento para guardarlo
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** Pide algo a la API; si falla, el error dice lo que contestó el servidor o `failed`. */
async function getJson<T>(url: string, failed: string): Promise<T> {
  const r = await fetch(url, { cache: 'no-store' })
  const d = await r.json().catch(() => null) as (T & { error?: string }) | null
  if (!r.ok || !d) throw new Error(d?.error || failed)
  return d
}

/* ── Reportes ─────────────────────────────────────────────────────────────── */

/** El periodo de Desempeño (o Mi avance) en un archivo; `query`: los filtros de la pantalla. */
export async function downloadPerformanceWorkbook(d: PerformanceData, query: string) {
  // Cada cotización o venta del periodo (lo mismo que «Ver clientes»)
  const items = async (kind: 'quoted' | 'sold') =>
    (await getJson<{ items?: AmountItem[] }>(`/api/data/commercial/summary/detail?${query ? `${query}&` : ''}kind=${kind}`, 'No se pudo preparar el detalle')).items ?? []
  const [quoted, sold, store] = await Promise.all([items('quoted'), items('sold'), currentStore()])
  const label = d.from === d.end ? d.from : `${d.from}-a-${d.end}`
  saveWorkbook(`reporte-${label}.xlsx`, d.scope === 'mine' ? 'Mi avance' : 'Reporte de desempeño', store,
    performanceSheets(d, { quoted, sold }, { store, filters: parseFilters(new URLSearchParams(query)) }))
}

export async function downloadTeamTodayWorkbook(d: Parameters<typeof teamTodaySheet>[0]) {
  const store = await currentStore()
  saveWorkbook(`equipo-hoy-${d.today}.xlsx`, 'Equipo hoy', store, [teamTodaySheet(d, store)])
}

/* ── Oportunidades, cotizaciones y campañas ───────────────────────────────── */

/** Lo que se ve en Oportunidades, con su vista y sus filtros. */
export async function downloadOpportunitiesWorkbook(list: readonly Opportunity[], today: string) {
  const store = await currentStore()
  saveWorkbook(`oportunidades-${today}.xlsx`, 'Oportunidades', store, opportunitySheets(list, store))
}

/** Cotizaciones → Exportar: todas las que coinciden con la vista y los filtros (`query`), no solo las que ya se ven. */
export async function downloadQuotesWorkbook(query: string) {
  const [d, store] = await Promise.all([
    getJson<{ quotes: Row[]; today: string }>(`/api/data/quotes?all=1${query ? `&${query}` : ''}`, 'No se pudieron exportar las cotizaciones'), currentStore(),
  ])
  const quotes = d.quotes.map((q): Row => ({ ...q, file_name: q.file?.name, user_name: q.seller_name }))
  saveWorkbook(`cotizaciones-${d.today}.xlsx`, 'Cotizaciones', store, quoteSheets(quotes, d.today, { store, report: true, filters: quoteFilters(query, quotes) }))
  return quotes.length
}

/** Los resultados de una campaña: un envío, o los que se mandaron juntos. */
export async function downloadCampaignsWorkbook(list: CampaignDetail[]) {
  const store = await currentStore()
  const day = dayInZone(list[0].startedAt, store.timezone)
  saveWorkbook(`campana-${list[0].template}-${day}.xlsx`, 'Resultados de campaña', store, campaignSheets(list, store))
}

/* ── Contactos, productos y toda la información ───────────────────────────── */

/** Contactos → Exportar. `filters`: los de la pantalla (vacío: toda la base). */
export async function downloadContactsWorkbook(filters: [string, string][], filtered: boolean) {
  const params = new URLSearchParams([...filters, ['all', '1']])
  const [d, store] = await Promise.all([
    getJson<{ contacts?: Row[] }>(`/api/data/contacts?${params}`, 'No se pudo preparar el archivo'), currentStore(),
  ])
  saveWorkbook(`contactos${filtered ? '-filtrados' : ''}-${todayIn(store)}.xlsx`, 'Contactos', store, [contactsSheet(d.contacts ?? [], { profile: 'list', timezone: store.timezone })])
}

async function fetchPart(part: string): Promise<Row[]> {
  const out: Row[] = []
  let from: number | null = 0
  while (from !== null) {
    const d: { rows?: Row[]; next?: number | null } = await getJson(`/api/data/export?part=${part}&from=${from}`, 'No se pudo exportar la información')
    out.push(...(d.rows ?? []))
    from = d.next ?? null
  }
  return out
}

/** La principal primero, como en la app. */
const priceListsOf = (rows: Row[]): PriceList[] =>
  rows.map(l => ({ id: l.id, name: l.name, is_main: !!l.is_main })).sort((a, b) => Number(b.is_main) - Number(a.is_main))

/**
 * Todos los productos (Productos → Exportar), con las mismas columnas que se
 * importan: se edita en Excel y se vuelve a subir. El costo, solo si `withCost`.
 */
export async function downloadProductsWorkbook(slug: string, opts: { withCost: boolean }) {
  const [products, lists, store] = await Promise.all([fetchPart('products'), fetchPart('price_lists'), currentStore()])
  saveWorkbook(`${slug}-productos-${todayIn(store)}.xlsx`, 'Productos', store, [
    productsSheet(products.map(p => productFromRow(p as ProductRow, opts.withCost)), priceListsOf(lists), opts), productsHelpSheet(),
  ])
  return products.length
}

/** Todo lo de la tienda en un archivo. `onStep` avisa qué parte se está descargando. */
export async function downloadStoreWorkbook(slug: string, store: ExportStore, onStep?: (label: string) => void) {
  onStep?.('Contactos'); const contacts = await fetchPart('contacts')
  onStep?.('Historial comercial'); const activities = await fetchPart('activities')
  onStep?.('Agenda'); const reminders = await fetchPart('reminders')
  onStep?.('Cotizaciones'); const quotes = await fetchPart('quotes')
  onStep?.('Productos'); const products = (await fetchPart('products')).map(p => productFromRow(p as ProductRow, true)); const lists = priceListsOf(await fetchPart('price_lists'))
  onStep?.('Catálogos'); const catalogs = await fetchPart('catalogs')
  const today = todayIn(store)
  saveWorkbook(`${slug}-informacion-${today}.xlsx`, 'Toda tu información', store,
    storeSheets({ contacts, activities, reminders, quotes, products, lists, catalogs }, today, store))
  return { contacts: contacts.length, activities: activities.length, reminders: reminders.length, quotes: quotes.length, products: products.length }
}
