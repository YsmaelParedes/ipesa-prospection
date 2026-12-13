import { ANNUAL_FREE_MONTHS, PLANS, TRIAL_DAYS } from '@/lib/planCatalog'
import { QUOTE_BRAND } from '@/lib/quotes'

/** Preguntas frecuentes (antes en /inicio/preguntas). También van como FAQPage en el HTML. */
export type FaqGroup = { id: string; title: string; items: { q: string; a: string }[] }

export const FAQ_GROUPS: FaqGroup[] = [
  {
    id: 'empezar', title: 'Empezar',
    items: [
      { q: '¿Cómo empiezo?', a: `Crea tu cuenta gratis con tu correo, confirma el enlace que te llega y el asistente te ayuda a configurar tu tienda. Empiezas con ${TRIAL_DAYS} días de Cubeta gratis y después eliges tu plan o sigues en Litro, gratis.` },
      { q: '¿Necesito saber de computación?', a: 'No. Se usa desde el navegador, como cualquier página, y te ayudamos a configurar tu tienda y los accesos de tu equipo.' },
      { q: '¿Puedo pasar mis clientes de Excel?', a: 'Sí. Importas tu lista de Excel en un paso y la app te ayuda a relacionar cada columna.' },
      { q: '¿Funciona en el celular?', a: 'Sí. Funciona en cualquier navegador y puedes agregarla a la pantalla de inicio de tu celular para usarla como app y recibir avisos.' },
    ],
  },
  {
    id: 'plan', title: 'Plan y pagos',
    items: [
      { q: '¿Cuánto cuesta?', a: `El plan Litro es gratis (${PLANS.litro.maxContacts?.toLocaleString('es-MX')} clientes). Cubeta, el plan para tu tienda con su equipo y su WhatsApp, se paga cada mes o cada año, con ${ANNUAL_FREE_MONTHS} meses gratis; consulta el precio en la página de Precios.` },
      { q: '¿Cómo se paga?', a: 'Con tarjeta de crédito o débito, cada mes o cada año, a través de Stripe. Si necesitas factura, escríbenos a facturacion@matices.app. Nosotros nunca vemos los datos de tu tarjeta. Si un cobro no pasa, Stripe lo reintenta; si al final no se cobra, tu tienda vuelve al plan Litro sin borrar nada.' },
      { q: '¿Puedo cancelar?', a: 'Cuando quieras, desde Configuración → Plan. Conservas tu plan hasta el final del mes pagado y después pasas a Litro.' },
      { q: '¿Cuántas personas pueden usarlo?', a: `Litro es para una sola persona, el administrador. Cubeta incluye hasta ${PLANS.cubeta.maxUsers} usuarios, con administradores. Cada quien con su propio acceso.` },
      { q: '¿Qué tiene Cubeta que no tenga Litro?', a: `Tu equipo (hasta ${PLANS.cubeta.maxUsers} usuarios y varios administradores) con reparto de clientes y permisos; el WhatsApp de tu tienda dentro del CRM, con campañas a tus grupos de clientes y tus propias plantillas; metas para el equipo y para cada vendedor; Reportes con gráficas para ver el día, la semana, el mes o el año de cada vendedor contra el periodo anterior y a qué clientes cotizó y vendió; reportes en Excel; clientes sin límite, y te ayudamos a importar tu base y a capacitar a tu equipo.` },
      { q: 'Tengo varias sucursales, ¿cómo funciona?', a: 'Cada cuenta es una sucursal, con su propio plan, equipo y datos. Si tienes otra, escríbenos y la damos de alta aparte.' },
    ],
  },
  {
    id: 'cotizaciones', title: 'Cotizaciones',
    items: [
      { q: '¿Puedo hacer cotizaciones en Matices?', a: `Sí, en todos los planes, también en Litro. Armas la cotización con tus productos y precios y la mandas en PDF por WhatsApp o correo. En los dos planes la hoja lleva al pie «${QUOTE_BRAND.lead}${QUOTE_BRAND.name}».` },
      { q: '¿La cotización es una factura?', a: 'No. Es la propuesta de precios para tu cliente, con tus datos y tus condiciones de venta; no es un comprobante fiscal (CFDI).' },
      { q: '¿Puedo poner mi logo y mis condiciones?', a: 'Sí. En Configuración → Cotizaciones pones tu razón social, RFC, condiciones de venta, los días que vale cada cotización y el IVA. El logo es el de tu tienda.' },
    ],
  },
  {
    id: 'informacion', title: 'Tu información',
    items: [
      { q: '¿Otras tiendas pueden ver mis clientes?', a: 'No. Cada tienda tiene su propia información y solo la ve su equipo. Ninguna otra tienda puede acceder a ella.' },
      { q: '¿Mis vendedores pueden llevarse mi base?', a: 'Exportar a Excel, importar y borrar contactos son solo para administradores. Los vendedores no pueden seleccionar, copiar ni imprimir la información, y su pantalla lleva su nombre en marca de agua.' },
      { q: '¿Qué pasa si dejo de pagar o bajo de plan?', a: 'Tu tienda pasa al plan Litro: lo que pase del límite se conserva y lo sigues viendo, y puedes descargar toda tu información en Excel. No borramos nada a menos que lo pidas por escrito.' },
    ],
  },
  {
    id: 'whatsapp', title: 'WhatsApp',
    items: [
      { q: '¿Matices tiene WhatsApp?', a: 'Sí. En el plan Cubeta conectas el WhatsApp de tu tienda tú mismo, en unos clics desde Configuración, y todo tu equipo atiende los chats desde la misma bandeja.' },
      { q: '¿Puedo seguir usando la app WhatsApp Business en mi celular?', a: 'Sí. Puedes conectar el número de tu app WhatsApp Business y seguir usándola en el celular al mismo tiempo. Al conectarlo se puede traer el historial reciente de tus chats.' },
      { q: '¿Puedo mandar promociones por WhatsApp a mis clientes?', a: 'Sí, con Campañas, que vienen en el plan Cubeta con tu WhatsApp conectado. Eliges uno o varios grupos de clientes, escoges la plantilla y envías; cada mensaje sale con el nombre de quien lo recibe y después ves quién lo leyó y quién te respondió.' },
      { q: '¿Qué es una plantilla?', a: 'Es el mensaje que WhatsApp aprueba antes de que lo mandes a clientes que no te han escrito en las últimas 24 horas, como una promoción. La creas en Matices viendo cómo le llega a tu cliente y ahí mismo ves si ya está aprobada; si WhatsApp la rechaza, te dice por qué.' },
      { q: '¿A cuántas personas puedo escribirles al día?', a: 'Lo decide WhatsApp según tu número, y el límite sube conforme lo usas bien. Matices nunca lo pasa: si eliges a más personas, salen las que caben y las demás te esperan para enviarlas después con un toque.' },
      { q: '¿Meta cobra aparte?', a: 'WhatsApp Business Platform es de Meta y cobra directamente a tu cuenta los mensajes que envías, como las campañas, según sus tarifas vigentes. Responderle a un cliente que te escribió no cuesta.' },
    ],
  },
]
