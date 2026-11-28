import type { Metadata } from 'next'
import { breadcrumbJsonLd, faqJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { PLANS } from '@/lib/stores'
import { CtaBand, Ic, PageHero } from '../_ui'
import s from '../inicio.module.css'

export const metadata: Metadata = pageMeta({
  title: `Preguntas frecuentes sobre el CRM · ${APP_NAME}`,
  description: 'Cómo empezar, cómo se paga, cuántos usuarios incluye, cómo funcionan las cotizaciones, cómo se protege tu información y cómo funcionan WhatsApp y las campañas en Matices.',
  path: '/inicio/preguntas',
})


const GROUPS: { id: string; title: string; items: { q: string; a: string }[] }[] = [
  {
    id: 'empezar', title: 'Empezar',
    items: [
      { q: '¿Cómo empiezo?', a: 'Crea tu cuenta gratis con tu correo, confirma el enlace que te llega y el asistente te ayuda a configurar tu tienda. Empiezas con 14 días de Cubeta gratis y después eliges tu plan o sigues en Litro, gratis.' },
      { q: '¿Necesito saber de computación?', a: 'No. Se usa desde el navegador, como cualquier página, y te ayudamos a configurar tu tienda y los accesos de tu equipo.' },
      { q: '¿Puedo pasar mis clientes de Excel?', a: 'Sí. Importas tu lista de Excel en un paso y la app te ayuda a relacionar cada columna.' },
      { q: '¿Funciona en el celular?', a: 'Sí. Funciona en cualquier navegador y puedes agregarla a la pantalla de inicio de tu celular para usarla como app y recibir avisos.' },
    ],
  },
  {
    id: 'plan', title: 'Plan y pagos',
    items: [
      { q: '¿Cuánto cuesta?', a: `El plan Litro es gratis (${PLANS.litro.maxContacts?.toLocaleString('es-MX')} clientes). Cubeta, el plan para tu tienda con su equipo y su WhatsApp, se paga cada mes o cada año, con 2 meses gratis; consulta el precio en la página de Precios.` },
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
      { q: '¿Puedo hacer cotizaciones en Matices?', a: 'Sí, en todos los planes, también en Litro. Armas la cotización con tus productos y precios y la mandas en PDF por WhatsApp o correo. En Litro la hoja lleva al pie «Hecha con Matices».' },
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

export default function PreguntasPage() {
  return (
    <>
      {/* Las mismas preguntas y respuestas que se ven en la página */}
      <JsonLd data={[faqJsonLd(GROUPS.flatMap(g => g.items)), breadcrumbJsonLd('Preguntas frecuentes', '/inicio/preguntas')]} />
      <PageHero
        title={<>Lo que suelen <span className={s.spectrumText}>preguntarnos</span></>}
        lead="Si no encuentras tu respuesta, escríbenos y platicamos de tu tienda."
      >
        <nav className={s.jumps} aria-label="Temas">
          {GROUPS.map(g => <a key={g.id} href={`#${g.id}`}>{g.title}</a>)}
        </nav>
      </PageHero>

      <section className={s.section}>
        <div className={`${s.wrap} ${s.faqLayout}`}>
          {GROUPS.map(g => (
            <div key={g.id} id={g.id} className={s.faqGroup}>
              <h2 className={s.faqGroupTitle}>{g.title}</h2>
              <div className={s.faq}>
                {g.items.map(f => (
                  <details key={f.q}>
                    <summary>{f.q}<span className={s.plus}><Ic.plus /></span></summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <CtaBand title="¿Listo para empezar?" />
    </>
  )
}
