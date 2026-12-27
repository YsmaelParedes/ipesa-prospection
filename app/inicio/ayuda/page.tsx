import type { Metadata } from 'next'
import { breadcrumbJsonLd, pageMeta, videoJsonLd } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { HELP_BASE } from '@/lib/helpDocs'
import { HeroVideo } from '../demos/HeroVideo'
import { DocArticle } from './DocArticle'
import { DocCards, DocLink, PlanTag, Terms, type DocContent } from './_parts'

export const metadata: Metadata = pageMeta({
  title: `Centro de ayuda · ${APP_NAME}`,
  description: 'Guías paso a paso para usar Matices: Sistema Comercial, cotizaciones, contactos, WhatsApp, campañas, reportes y tu plan.',
  path: HELP_BASE,
})

const CONTENT: DocContent = {
  lead: 'Todo lo que necesitas para usar Matices en tu tienda: cómo empezar, guías paso a paso y cómo funciona cada sección.',
  sections: [
    {
      id: 'que-es', title: '¿Qué es Matices?',
      body: (
        <>
          <p>
            Matices es el CRM para tiendas de pintura. En un solo lugar tienes tu base de clientes, a quién llamar hoy, tus cotizaciones con
            seguimiento, el WhatsApp de tu tienda y cómo va cada vendedor contra su meta.
          </p>
          <p>Funciona en el navegador de tu computadora o tu celular, sin instalar nada. Cada tienda tiene su propia información y solo la ve su equipo.</p>
        </>
      ),
    },
    {
      id: 'video', title: 'Un día con Matices, en 32 segundos',
      body: <HeroVideo />,
    },
    {
      id: 'ideas', title: 'Las grandes ideas',
      body: (
        <Terms items={[
          ['A quién llamar hoy.', 'El Sistema Comercial arma tu lista del día y, cada vez que registras cómo te fue, te dice cuándo volver. Ningún cliente se queda sin seguimiento.'],
          ['Cotizaciones que se siguen solas.', 'Las haces con tus productos y precios, las mandas por WhatsApp y Matices te recuerda confirmarlas.'],
          ['Tu WhatsApp, con todo tu equipo.', <>Los chats de tu tienda en una sola bandeja, campañas a tus grupos de clientes y tus propias plantillas. <PlanTag /></>],
          ['Cada vendedor contra su meta.', 'Tu equipo ve su avance del día y tú ves cómo va cada uno, en cualquier periodo.'],
          ['Tu base es tuya.', 'Los vendedores no pueden llevársela y tú la descargas en Excel cuando quieras.'],
        ]} />
      ),
    },
    {
      id: 'aprende', title: 'Aprende haciendo',
      body: (
        <>
          <p>Tres guías cortas, de 5 pasos o menos, para hacerlo como lo vas a usar todos los días.</p>
          <DocCards slugs={['guia-primer-dia', 'guia-primera-cotizacion', 'guia-primera-campana']} />
        </>
      ),
    },
    {
      id: 'empieza', title: 'Empieza aquí',
      body: (
        <>
          <p>¿Nuevo en Matices? Estos son los mejores lugares para empezar.</p>
          <DocCards slugs={['inicio-rapido', 'conoce-la-app', 'importar-contactos', 'equipo', 'sistema-comercial', 'cotizaciones', 'conectar-whatsapp', 'agenda-y-avisos', 'planes-y-pagos', 'preguntas-frecuentes']} />
          <p>¿Buscas algo de tu cuenta? Revisa <DocLink to="configuracion" /> o <DocLink to="tu-informacion" />.</p>
        </>
      ),
    },
  ],
}

export default function AyudaPage() {
  return (
    <>
      <JsonLd data={[breadcrumbJsonLd('Centro de ayuda', HELP_BASE), videoJsonLd()]} />
      <DocArticle slug="" content={CONTENT} />
    </>
  )
}
