/**
 * Lee todas las páginas de una consulta: la API de la base (PostgREST) devuelve
 * como máximo 1000 filas por petición, así que una tienda con más contactos o
 * leads se quedaría corta sin esto. La consulta debe tener un orden estable
 * (p. ej. created_at + id) para que las páginas no se repitan ni salten filas.
 */
export async function fetchPaged<T>(
  query: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
  maxRows = 20000, pageSize = 1000,
): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; from < maxRows; from += pageSize) {
    const { data, error } = await query(from, from + pageSize - 1)
    if (error) throw error
    out.push(...((data ?? []) as T[]))
    if (!data || data.length < pageSize) break
  }
  return out
}

/**
 * Las listas de .in() van en la dirección de la consulta, y el cortafuegos de
 * la base rechaza (403) las de más de 2 KB, contando columnas y demás filtros.
 */
const LIST_BYTES = 1200
/** Cuántas consultas se hacen a la vez. */
const AT_A_TIME = 6

/** Parte una lista en trozos que caben en la dirección (cada coma ocupa 3 letras: %2C). */
export function listParts(values: Iterable<string>, maxBytes = LIST_BYTES): string[][] {
  const parts: string[][] = []
  let size = Infinity
  for (const v of new Set(values)) {
    const bytes = encodeURIComponent(v).length + 3
    if (size + bytes > maxBytes) { parts.push([]); size = 0 }
    parts[parts.length - 1].push(v)
    size += bytes
  }
  return parts
}

/**
 * Consulta (o cambia, o borra) por una lista larga de ids, teléfonos…: la
 * parte en trozos, los pide de a pocos y junta las filas en el orden de la
 * lista. Cada trozo puede ser una consulta o un fetchPaged. Toda lista que
 * pueda pasar de unos 20 valores va por aquí.
 */
export async function byList<T = never>(
  values: Iterable<string>,
  query: (part: string[]) => PromiseLike<T[] | { data: unknown; error: { message: string } | null }>,
): Promise<T[]> {
  const rows = await fewAtATime(listParts(values), async part => {
    const result = await query(part)
    if (Array.isArray(result)) return result
    if (result.error) throw result.error
    return (result.data ?? []) as T[]
  })
  return rows.flat()
}

/**
 * Hace `work` con cada elemento, unos pocos a la vez, y devuelve los
 * resultados en orden. Con un error se detiene. Cientos de consultas juntas
 * saturan la base, que las rechaza y hay que repetirlas.
 */
export async function fewAtATime<A, B>(items: readonly A[], work: (item: A) => Promise<B>): Promise<B[]> {
  const out = new Array<B>(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(AT_A_TIME, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      try { out[i] = await work(items[i]) } catch (error) { next = items.length; throw error }
    }
  }))
  return out
}

/** Lo más que se ve de una lista sin filtrarla ni buscar. */
export const LIST_MAX = 500

/** ?limit= de una lista: su página o, si ya se veían más, todos los que se veían (lib/usePagedList). */
export const listLimit = (params: URLSearchParams, page: number) =>
  Math.max(1, Math.min(Math.trunc(Number(params.get('limit'))) || page, LIST_MAX))
