/**
 * La pantalla anterior dentro de la app (solo navegador). Una ficha abierta
 * desde Oportunidades o la Agenda regresa con «Atrás» si esa pantalla es la de
 * antes en el historial (así vuelve a donde iba); si no, la abre.
 * AppShell anota cada pantalla con trackPath().
 */
let current: string | null = null
let previous: string | null = null

export function trackPath(path: string) {
  if (path === current) return
  previous = current
  current = path
}
/** Cambia la dirección actual sin agregar otra pantalla al historial ni perder la anterior. */
export function replacePath(path: string) {
  current = path
  window.history.replaceState(null, '', path)
}
export const previousPath = (): string | null => previous
