/**
 * Páginas por giro ("Para tu tienda"): el mismo producto contado con las
 * palabras de cada negocio, para que lo encuentren al buscar en Google. La
 * gente busca «sistema» o «programa» para su giro, casi nunca «CRM», y suele
 * pensar en un punto de venta: las preguntas aclaran qué es Matices y qué no.
 */
import { PLANS, TRIAL_DAYS } from '@/lib/planCatalog'

export type Giro = {
  slug: string
  name: string
  /** Cómo se busca en Google (título de la página). */
  title: string
  description: string
  h1: [string, string]
  lead: string
  pains: { title: string; text: string }[]
  example: string
  /** Se ven en la página y van como FAQPage en el HTML. */
  faq: { q: string; a: string }[]
}

const COST = `El plan ${PLANS.litro.label} es gratis para una persona, con hasta ${PLANS.litro.maxContacts} clientes. ${PLANS.cubeta.label}, para tu tienda con hasta ${PLANS.cubeta.maxUsers} usuarios y su WhatsApp, se paga cada mes o cada año. Lo pruebas ${TRIAL_DAYS} días sin tarjeta.`
const POS = 'No. Matices no cobra en caja, no timbra facturas y no reemplaza tu punto de venta: trabaja junto a él. Se encarga de tus clientes, tus cotizaciones, el seguimiento y el WhatsApp.'

export const GIROS: Giro[] = [
  {
    slug: 'tiendas-de-pintura',
    name: 'Tiendas de pintura',
    title: 'Sistema para tiendas de pinturas',
    description: 'Sistema de ventas para tiendas de pinturas: clientes, cotizaciones, WhatsApp y metas por vendedor. Trabaja junto a tu punto de venta. Empieza gratis.',
    h1: ['El sistema de ventas para', 'tiendas de pinturas'],
    lead: 'Pintores, constructoras, arquitectos y clientes de hogar en una sola base. Tu equipo sabe a quién llamar cada día y ninguna cotización se queda sin seguimiento.',
    pains: [
      { title: 'Cotizaciones que se enfrían', text: 'Cada cotización queda en Oportunidades con su monto y su fecha; Matices te avisa cuando lleva días sin contacto.' },
      { title: 'Clientes que compran cada mes', text: 'Pintores y constructoras regresan a la lista cuando toca su siguiente compra.' },
      { title: 'Obras y pedidos por zona', text: 'Filtra tus contactos por zona y arma la ruta de visitas a obras y talleres de pintores.' },
    ],
    example: 'Una cubeta de vinílica cotizada el lunes aparece en la lista del vendedor el miércoles para volver a llamar.',
    faq: [
      { q: '¿Matices es un punto de venta?', a: `${POS} El catálogo lo subes desde el Excel de tu punto de venta.` },
      { q: '¿Funciona si vendo varias marcas de pintura?', a: 'Sí. Matices no depende de ninguna marca: subes tus propios productos, con el precio de cada lista (público, mayoreo…).' },
      { q: '¿Puedo pasar mis clientes de Excel?', a: 'Sí. Subes tu archivo, Matices reconoce las columnas y no duplica los teléfonos que ya estaban.' },
      { q: '¿Cuánto cuesta para una tienda de pinturas?', a: COST },
    ],
  },
  {
    slug: 'ferreterias',
    name: 'Ferreterías',
    title: 'Programa de ventas para ferreterías',
    description: 'Programa de ventas para ferreterías y tlapalerías: clientes por zona, cotizaciones en PDF, WhatsApp y metas. Trabaja junto a tu punto de venta.',
    h1: ['El programa de ventas para', 'ferreterías y tlapalerías'],
    lead: 'Herreros, contratistas y clientes de mostrador ordenados por zona. Tus vendedores llaman a quien toca hoy y tú ves cuánto se cotizó y se vendió.',
    pains: [
      { title: 'Muchos clientes, poco tiempo', text: 'La lista de Hoy pone primero lo vencido y lo de hoy; el resto espera su turno sin perderse.' },
      { title: 'Rutas por zona', text: 'Filtra por zona y arma tu ruta de visitas, incluso con los negocios que no tienen teléfono.' },
      { title: 'Base en Excel', text: 'Importa tu lista de clientes en un paso y empieza a trabajarla el mismo día.' },
    ],
    example: 'Un herrero de tu zona que pidió precio de esmalte aparece mañana en la lista de su vendedor.',
    faq: [
      { q: '¿Matices lleva la caja y el inventario de mi ferretería?', a: POS },
      { q: '¿Puedo mandar cotizaciones por WhatsApp?', a: 'Sí, en todos los planes. Armas la cotización con tus productos y precios, la mandas y Matices te recuerda volver a llamar en 2 días.' },
      { q: '¿Sirve si mis clientes son de mostrador?', a: 'Sí. Empieza por los que regresan: herreros, contratistas y talleres. Guardas su nombre y teléfono, y sabes a quién llamar cuando toca su siguiente compra.' },
      { q: '¿Cuánto cuesta para una ferretería?', a: COST },
    ],
  },
  {
    slug: 'distribuidores',
    name: 'Distribuidores',
    title: 'CRM para distribuidores de pintura',
    description: 'CRM para distribuidores de pintura y materiales: prospección por zona, seguimiento de cotizaciones grandes, equipo de vendedores con metas y avisos.',
    h1: ['Un CRM para', 'distribuidores'],
    lead: 'Prospecta constructoras, hoteles e industrias, da seguimiento a cotizaciones grandes y mide a cada vendedor contra su meta del día y del mes.',
    pains: [
      { title: 'Cotizaciones de alto monto', text: 'Ves cuánto tienes cotizado y cuánto esperas vender, con cada oportunidad a la vista.' },
      { title: 'Equipo en la calle', text: 'Cada vendedor registra llamadas y visitas desde su celular; tú ves el avance de todos en Equipo.' },
      { title: 'Clientes que se reparten', text: 'El primero que trabaja a un prospecto se queda con él; el administrador puede reasignarlo.' },
    ],
    example: 'Una constructora con una obra de 40 departamentos queda en Oportunidades hasta que se decide.',
    faq: [
      { q: '¿Matices reemplaza mi ERP o mi punto de venta?', a: POS },
      { q: 'Tengo varias sucursales, ¿cómo funciona?', a: 'Cada cuenta es una sucursal, con su propio plan, equipo y datos. Escríbenos y damos de alta las demás.' },
      { q: '¿Mis vendedores se pueden llevar la base de clientes?', a: 'Exportar, importar y borrar contactos es solo para administradores. Los vendedores no pueden copiar ni imprimir la información.' },
      { q: '¿Cuánto cuesta para un distribuidor?', a: COST },
    ],
  },
]

export const giroBySlug = (slug: string) => GIROS.find(g => g.slug === slug) ?? null
