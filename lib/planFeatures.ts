/**
 * Cómo se describe cada plan (sitio y Configuración → Plan). Los números
 * salen de PLANS para que el texto nunca contradiga los límites reales.
 */
import { GMAIL_OPEN_TO_ALL, MAIL_OPEN_TO_ALL } from './mailAccess'
import { PLANS, PUBLIC_PLANS, TRIAL_DAYS, usersLabel } from './planCatalog'

const fmt = (n: number) => n.toLocaleString('es-MX')

export type PublicPlanId = typeof PUBLIC_PLANS[number]

/**
 * Función principal de un plan. `name` es el mismo que en el menú «Producto»
 * del sitio (app/inicio/links.ts): de ahí salen su ícono y su color en las
 * tarjetas. `text` es una línea de qué es.
 */
export type MainFeature = { name: string; text: string }

/** La función estrella de un plan: va arriba, en un recuadro, con lo que trae. */
export type SpotlightFeature = MainFeature & { points: string[] }

/**
 * Tarjetas de los planes: solo lo que decide la compra. Lo demás va en la
 * tabla comparativa (PLAN_COMPARE).
 *  · spotlight: la función estrella, destacada arriba de las demás.
 *  · lead: renglón antes de las funciones.
 *  · features: funciones principales, destacadas con su ícono.
 *  · extras: secundarias, más chicas al final.
 *  · upsell: lo que trae el plan de arriba (no está incluido, va sin palomita).
 *  · pitch: frase corta debajo del precio.
 */
export type PlanCopy = {
  tagline: string
  spotlight?: SpotlightFeature
  lead?: string
  features: MainFeature[]
  extras: string[]
  upsell?: MainFeature
  highlight?: boolean
  pitch?: string
}

export const PLAN_COPY: Record<PublicPlanId, PlanCopy> = {
  litro: {
    tagline: 'Para trabajar tú solo, gratis.',
    features: [
      { name: 'Sistema Comercial', text: 'A quién llamar hoy, cada llamada en 3 toques' },
      { name: 'Cotizaciones', text: 'En PDF por WhatsApp y correo' },
      { name: 'Oportunidades', text: 'Cada cotización abierta, con su monto' },
      { name: 'Contactos', text: `Tu base por zonas, hasta ${fmt(PLANS.litro.maxContacts ?? 0)} clientes` },
      { name: 'Agenda y avisos', text: 'El resumen de tu día en el celular' },
    ],
    extras: [usersLabel(PLANS.litro.maxUsers), 'Importación desde Excel'],
    upsell: { name: 'WhatsApp', text: 'WhatsApp y Campañas: con Cubeta' },
  },
  cubeta: {
    tagline: 'Para tu tienda, con tu equipo y tu WhatsApp.',
    highlight: true,
    pitch: `${TRIAL_DAYS} días gratis, sin tarjeta.`,
    // Lo que nos distingue de un CRM cualquiera: WhatsApp primero, luego las tres de venta
    spotlight: {
      name: 'WhatsApp',
      text: 'Con el mismo número de tu tienda',
      points: [
        'Tu equipo atiende los chats, cada uno con su cliente al lado',
        'Campañas a tus grupos de clientes, con el nombre de cada uno',
        'Creas tus plantillas y ves si WhatsApp ya las aprobó',
      ],
    },
    features: [
      { name: 'Sistema Comercial', text: 'A quién llamar hoy, para cada vendedor' },
      { name: 'Cotizaciones', text: 'Con tus productos y precios, en PDF por WhatsApp' },
      { name: 'Contactos', text: 'Tu base sin límite, por zonas, importada de tu Excel' },
    ],
    extras: [
      `Hasta ${PLANS.cubeta.maxUsers} usuarios, con permisos que cuidan tu base`,
      'Metas por vendedor y reportes con gráficas y en Excel',
      'Te ayudamos a importar tu base y a capacitar a tu equipo',
    ],
  },
}

/** Filas de la tabla comparativa del sitio. WhatsApp va arriba: es lo que más distingue a Cubeta. */
export const PLAN_COMPARE: { label: string; values: Record<PublicPlanId, string | boolean> }[] = [
  { label: 'Usuarios', values: { litro: String(PLANS.litro.maxUsers), cubeta: String(PLANS.cubeta.maxUsers) } },
  { label: 'Contactos', values: { litro: fmt(PLANS.litro.maxContacts ?? 0), cubeta: 'Sin límite' } },
  { label: 'WhatsApp: los chats de tu tienda en el CRM', values: { litro: false, cubeta: true } },
  { label: 'Campañas de WhatsApp a tus grupos de clientes, con quién leyó y quién respondió', values: { litro: false, cubeta: true } },
  { label: 'Plantillas de WhatsApp: créalas y ve si WhatsApp ya las aprobó', values: { litro: false, cubeta: true } },
  {
    label: MAIL_OPEN_TO_ALL && !GMAIL_OPEN_TO_ALL ? 'Correo: tu Outlook en el CRM (Gmail, muy pronto)' : 'Correo: tu Gmail u Outlook en el CRM',
    values: { litro: false, cubeta: MAIL_OPEN_TO_ALL ? true : 'Muy pronto' },
  },
  { label: 'Productos con listas de precios (importa tu Excel)', values: { litro: fmt(PLANS.litro.maxProducts ?? 0), cubeta: 'Sin límite' } },
  { label: 'Sistema Comercial: lista de Hoy y registro de llamadas', values: { litro: true, cubeta: true } },
  { label: 'Oportunidades: cada cotización abierta, con su monto', values: { litro: true, cubeta: true } },
  { label: 'Agenda y avisos en el celular', values: { litro: true, cubeta: true } },
  { label: 'Cotizaciones en PDF por WhatsApp y correo', values: { litro: true, cubeta: true } },
  { label: 'Importar desde Excel', values: { litro: true, cubeta: true } },
  { label: 'Reparto de clientes y permisos que cuidan tu base', values: { litro: false, cubeta: true } },
  { label: 'Reportes: el equipo de hoy contra sus metas', values: { litro: false, cubeta: true } },
  { label: 'Metas propias por vendedor', values: { litro: false, cubeta: true } },
  { label: 'Reportes: día, semana, mes o año, con gráficas y filtros', values: { litro: false, cubeta: true } },
  { label: 'A qué clientes cotizó y vendió cada vendedor', values: { litro: false, cubeta: true } },
  { label: 'Reportes en Excel por vendedor', values: { litro: false, cubeta: true } },
  { label: 'Más de un administrador', values: { litro: false, cubeta: true } },
  { label: 'Te ayudamos a importar tu base y capacitamos a tu equipo', values: { litro: false, cubeta: true } },
]
