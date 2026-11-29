import type { DocContent } from '../_parts'
import { CLIENTES } from './clientes'
import { CUENTA } from './cuenta'
import { GUIAS } from './guias'
import { PRIMEROS_PASOS } from './primeros-pasos'
import { VENTAS } from './ventas'
import { WHATSAPP } from './whatsapp'

/** El texto de cada página de ayuda, por slug (el índice está en lib/helpDocs.ts). */
export const HELP_CONTENT: Record<string, DocContent> = {
  ...PRIMEROS_PASOS, ...GUIAS, ...VENTAS, ...CLIENTES, ...WHATSAPP, ...CUENTA,
}
