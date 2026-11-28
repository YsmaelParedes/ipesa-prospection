import type { WhatsAppTemplateDef } from '@/lib/whatsappTemplates'
import { BAJA_FOOTER } from '@/lib/templateBuilder'

/*
 * Datos de ejemplo de Campañas para el sitio (demo y pantallas de muestra).
 * Las plantillas son los mismos modelos con los que se empieza una plantilla
 * en la app (app/(app)/plantillas/models.ts). Nada de esto se envía.
 */

/** Grupos de clientes con WhatsApp (los fijos y quien pidió BAJA ya no cuentan). */
export const CAMPAIGN_GROUPS = [
  { id: 'pintor', label: 'Pintores', count: 48 },
  { id: 'constructora', label: 'Constructoras', count: 22 },
  { id: 'arquitecto', label: 'Arquitectos', count: 15 },
  { id: 'hogar', label: 'Hogar', count: 130 },
] as const
export type CampaignGroupId = typeof CAMPAIGN_GROUPS[number]['id']

/** A cuántas personas más deja escribir WhatsApp hoy: lo demás se queda para después. */
export const LEFT_TODAY = 120

/** El cliente con el que se ve la vista previa. */
export const SAMPLE_NAME = 'José'

/** Ilustración para la foto de la promoción: muestras de color de la paleta de Matices. */
const SWATCHES = ['#E2E415', '#A2CF6B', '#4EC39C', '#00BBD9', '#E51585', '#FD0B2B']
export const SAMPLE_PHOTO = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><rect width="600" height="300" fill="#EFE8DC"/>${
    SWATCHES.map((c, i) => {
      const x = 48 + i * 88
      return `<g transform="rotate(${(i - 2.5) * 3} ${x + 36} 300)"><rect x="${x}" y="58" width="72" height="200" rx="8" fill="#fff"/>`
        + `<rect x="${x + 6}" y="64" width="60" height="128" rx="4" fill="${c}"/>`
        + `<rect x="${x + 10}" y="208" width="44" height="7" rx="3.5" fill="#D9D2C6"/><rect x="${x + 10}" y="224" width="30" height="7" rx="3.5" fill="#E6E0D6"/></g>`
    }).join('')
  }</svg>`,
)}`

const template = (def: Omit<WhatsAppTemplateDef, 'language' | 'clientName' | 'footer'> & { footer?: string }): WhatsAppTemplateDef => ({
  language: 'es_MX', clientName: true, footer: BAJA_FOOTER, ...def,
})

export const CAMPAIGN_TEMPLATES: WhatsAppTemplateDef[] = [
  template({
    name: 'oferta_tiempo_limitado', label: 'Oferta por tiempo limitado', category: 'MARKETING', hasImageHeader: true,
    bodyPreview: 'Hola {{1}}, solo hasta el {{2}} tienes {{3}} de descuento en {{4}} en la tienda.\n\n¿Te cotizo lo que necesitas?',
    examples: [SAMPLE_NAME, 'domingo 30', '15 %', 'pintura vinílica'],
    buttonList: [{ kind: 'reply', text: 'Quiero cotizar' }, { kind: 'reply', text: 'No me interesa' }],
  }),
  template({
    name: 'producto_nuevo', label: 'Producto nuevo', category: 'MARKETING', hasImageHeader: true,
    bodyPreview: 'Hola {{1}}, ya llegó {{2}} a la tienda. Rinde más y seca rápido.\n\n¿Te apartamos uno?',
    examples: [SAMPLE_NAME, 'el esmalte de secado rápido'],
    buttonList: [{ kind: 'reply', text: 'Sí, apártame uno' }],
  }),
  template({
    name: 'invitacion_evento', label: 'Invitación a evento', category: 'MARKETING', hasImageHeader: false, headerText: 'Te invitamos',
    bodyPreview: 'Hola {{1}}, te esperamos en {{2}} el {{3}}. Habrá demostraciones y precios especiales.\n\n¿Vienes?',
    examples: [SAMPLE_NAME, 'nuestro día de pintores', 'sábado 28 a las 10 a. m.'],
    buttonList: [{ kind: 'reply', text: 'Ahí estaré' }, { kind: 'reply', text: 'Esta vez no' }],
  }),
]

/** Lo que contestaron algunos clientes (por grupo). */
export const CAMPAIGN_REPLIES: { group: CampaignGroupId; name: string; text: string }[] = [
  { group: 'pintor', name: 'José Pérez', text: '¿Hasta cuándo es la promoción?' },
  { group: 'constructora', name: 'Constructora Ávila', text: 'Quiero cotizar' },
  { group: 'hogar', name: 'María José López', text: '¿Tienen el color arena en cubeta?' },
  { group: 'arquitecto', name: 'Arq. Andrea Solís', text: 'Quiero cotizar' },
  { group: 'pintor', name: 'Luis Ramírez', text: 'Apártame 2 cubetas, paso mañana' },
]
