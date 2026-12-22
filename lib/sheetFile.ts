/**
 * Leer un Excel o CSV que se sube para importar (Contactos y Productos): los
 * encabezados y las filas con algo escrito. Solo navegador para leer el
 * archivo; `sheetFromGrid` y `headerRowIndex` son puros (pruebas).
 */

type Row = Record<string, unknown>

/** Lo más que se acepta subir. */
export const SHEET_MAX_BYTES = 10 * 1024 * 1024

/**
 * Fila de los encabezados en una hoja: la primera con al menos dos celdas
 * llenas. El Excel de Pulpos deja las dos primeras filas vacías y otros
 * archivos traen un título arriba de la tabla.
 */
export function headerRowIndex(grid: unknown[][]): number {
  const filled = (row: unknown[] | undefined) => (row ?? []).filter(v => String(v ?? '').trim() !== '').length
  const i = grid.findIndex(row => filled(row) >= 2)
  return i >= 0 ? i : grid.findIndex(row => filled(row) >= 1)
}

const hasData = (r: Row) => Object.values(r).some(v => String(v ?? '').trim() !== '')

/** De las celdas de una hoja a encabezados y filas (cada fila, por encabezado). */
export function sheetFromGrid(grid: unknown[][]): { headers: string[]; rows: Row[] } {
  const at = Math.max(0, headerRowIndex(grid))
  const all = (grid[at] ?? []).map(h => String(h ?? '').trim())
  const rows = grid.slice(at + 1).map(r => Object.fromEntries(all.map((h, i) => [h, r[i] ?? '']))).filter(hasData)
  return { headers: all.filter(Boolean), rows }
}

/**
 * La hoja que se lee: la que se llama como lo que se importa (así la copia de
 * toda la información se puede volver a subir) o, si no hay, la primera.
 */
export const pickSheet = (names: readonly string[], wanted: string) =>
  names.find(n => n.trim().toLowerCase() === wanted.toLowerCase()) ?? names[0]

/**
 * Lee el archivo (Excel por su extensión; si no, CSV). `wanted`: el nombre de
 * la hoja que se busca; `sheet`: el de la que se leyó ('' en un CSV). Lanza un
 * error si no se puede leer.
 */
export async function readSheet(file: File, wanted: string): Promise<{ headers: string[]; rows: Row[]; sheet: string }> {
  if (/\.(xlsx|xls)$/i.test(file.name)) {
    const XLSX = await import('xlsx')
    const wb = XLSX.read(await file.arrayBuffer())
    const sheet = pickSheet(wb.SheetNames, wanted)
    const grid = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '' }) as unknown[][]
    return { ...sheetFromGrid(grid), sheet }
  }
  const Papa = (await import('papaparse')).default
  const parsed = await new Promise<{ data: Row[]; fields: string[] }>((resolve, reject) => Papa.parse<Row>(file, {
    header: true, skipEmptyLines: true, transformHeader: h => h.trim(),
    complete: res => resolve({ data: res.data, fields: res.meta.fields ?? [] }), error: reject,
  }))
  return { headers: parsed.fields.filter(Boolean), rows: parsed.data.filter(hasData), sheet: '' }
}
