import fs from 'node:fs'
import path from 'node:path'

export type Colourant = {
  code: string
  shotsPerLiter: number | null
  mlPerLiter: number | null
  needsReview: boolean
  raw: { '1L': number | null; '4L': number | null; '19L': number | null }
}

export type FormulaColor = {
  code: string
  name: string
  base: string
  colourants: Colourant[]
  /** Muestra de color extraída del PDF original, en formato "#rrggbb". */
  swatch?: string
}

export type FormulaCatalog = {
  id: string
  productLine: string
  fandeck: string
  unit: 'ml'
  sourceUnit: string
  colorCount: number
  colors: FormulaColor[]
}

export type CatalogManifestEntry = {
  id: string
  productLine: string
  fandeck: string
  file: string
}

const DATA_DIR = path.join(process.cwd(), 'data', 'formulas')

let manifestCache: CatalogManifestEntry[] | null = null

export function loadManifest(): CatalogManifestEntry[] {
  if (manifestCache) return manifestCache
  const raw = fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8')
  manifestCache = JSON.parse(raw)
  return manifestCache!
}

const catalogCache = new Map<string, FormulaCatalog>()

/**
 * Carga un catálogo por id. El id SIEMPRE se valida contra el manifiesto
 * antes de tocar el sistema de archivos — nunca se arma una ruta a partir
 * del parámetro de la URL directamente (evita path traversal).
 */
export function loadCatalog(catalogId: string): FormulaCatalog | null {
  const entry = loadManifest().find(c => c.id === catalogId)
  if (!entry) return null

  const cached = catalogCache.get(catalogId)
  if (cached) return cached

  const raw = fs.readFileSync(path.join(DATA_DIR, entry.file), 'utf8')
  const catalog = JSON.parse(raw) as FormulaCatalog
  catalogCache.set(catalogId, catalog)
  return catalog
}

export function normalize(s: string): string {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
}

/** Tarjeta del abanico de un color: "N185-5" → "N185", "001-3" → "001". */
export function familyCode(colorCode: string): string {
  const i = colorCode.lastIndexOf('-')
  return i > 0 ? colorCode.slice(0, i) : colorCode
}

type Family = { code: string; colors: FormulaColor[] }

const familiesCache = new Map<string, Family[]>()

/** Las tarjetas del catálogo en el orden del PDF (los tonos de una tarjeta vienen juntos). */
function familiesOf(catalog: FormulaCatalog): Family[] {
  const cached = familiesCache.get(catalog.id)
  if (cached) return cached
  const families: Family[] = []
  const byCode = new Map<string, Family>()
  for (const color of catalog.colors) {
    const code = familyCode(color.code)
    let family = byCode.get(code)
    if (!family) {
      family = { code, colors: [] }
      byCode.set(code, family)
      families.push(family)
    }
    family.colors.push(color)
  }
  familiesCache.set(catalog.id, families)
  return families
}

export type FamilyMatch = { code: string; colors: (FormulaColor & { match: boolean })[] }

/**
 * Tarjetas con al menos un tono que coincide con la búsqueda, cada una completa:
 * `match` dice qué tonos coinciden (la pantalla deja tenues los demás).
 * `total` cuenta todas las tarjetas que coinciden, aunque solo vengan `limit`.
 */
export function searchFamilies(catalog: FormulaCatalog, query: string, limit = 12): { total: number; families: FamilyMatch[] } {
  const q = normalize(query)
  const families: FamilyMatch[] = []
  let total = 0
  for (const family of familiesOf(catalog)) {
    const matches = family.colors.map(c => !q || normalize(`${c.code} ${c.name}`).includes(q))
    if (!matches.includes(true)) continue
    total++
    if (families.length < limit) {
      families.push({ code: family.code, colors: family.colors.map((c, i) => ({ ...c, match: matches[i] })) })
    }
  }
  return { total, families }
}
