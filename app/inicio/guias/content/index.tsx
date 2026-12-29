import type { DocContent } from '../../ayuda/_parts'
import { CLIENTES_EXCEL } from './clientes-excel'
import { COTIZACIONES } from './cotizaciones'
import { WHATSAPP_EQUIPO } from './whatsapp-equipo'

/** Lo que Matices hace por ti en ese tema: el recuadro del final de cada guía. */
export type GuideContent = DocContent & { cta: { title: string; text: string; href: string; link: string } }

/** El texto de cada guía, por su dirección (ver lib/guides.ts). */
export const GUIDE_CONTENT: Record<string, GuideContent> = {
  'seguimiento-de-cotizaciones': COTIZACIONES,
  'base-de-datos-de-clientes-excel': CLIENTES_EXCEL,
  'whatsapp-business-varios-usuarios': WHATSAPP_EQUIPO,
}
