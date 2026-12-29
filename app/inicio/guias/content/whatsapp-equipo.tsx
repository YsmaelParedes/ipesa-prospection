import { PLANS } from '@/lib/planCatalog'
import { Note, Steps, Terms } from '../../ayuda/_parts'
import type { GuideContent } from './index'

/*
 * Los límites de la app salen de la ayuda oficial de WhatsApp (dispositivos
 * vinculados y varios agentes), consultada el 2026-12-28. Si cambian, corrige
 * el texto y la fecha `updated` en lib/guides.ts.
 */
const WA_LINKED = 'https://faq.whatsapp.com/647349420360876/?locale=es_LA'
const WA_AGENTS = 'https://faq.whatsapp.com/395911122612120/?locale=es_LA'

export const WHATSAPP_EQUIPO: GuideContent = {
  lead: 'Sí se puede atender el mismo número de WhatsApp Business entre varias personas. Hay tres caminos: vincular dispositivos en la app, que es gratis; pagar la suscripción de WhatsApp para asignar chats, o conectar el número a una bandeja para todo el equipo.',
  sections: [
    {
      id: 'cuantos', title: '¿Cuántas personas pueden usarlo?',
      body: (
        <>
          <Terms items={[
            ['App gratis:', <>un teléfono y hasta <b>cuatro dispositivos vinculados</b> a la vez, según la <a href={WA_LINKED} target="_blank" rel="noopener noreferrer">ayuda oficial de WhatsApp</a>. Un dispositivo vinculado puede ser la computadora del mostrador o la de un vendedor.</>],
            ['App con suscripción:', <>hasta <b>10 dispositivos vinculados</b>, y puedes asignar cada chat a una persona. WhatsApp lo llama <a href={WA_AGENTS} target="_blank" rel="noopener noreferrer">varios agentes</a>; pide Meta Verified o Meta One y avisa que quizá todavía no esté disponible para todos.</>],
            ['Bandeja de equipo:', 'cada persona entra con su propio usuario, y cuántas caben depende del sistema que contrates. Se conecta a WhatsApp Business Platform, la conexión oficial de Meta para sistemas.'],
          ]} />
        </>
      ),
    },
    {
      id: 'vincular', title: 'Cómo vincular un dispositivo',
      body: (
        <>
          <Steps items={[
            <>En la computadora abre <b>web.whatsapp.com</b> o la app de WhatsApp para escritorio. Vas a ver un código QR.</>,
            <>En el teléfono de la tienda abre WhatsApp Business y entra a <b>Dispositivos vinculados</b>.</>,
            <>Toca <b>Vincular dispositivo</b> y escanea el código.</>,
            <>Repite con cada computadora, hasta cuatro sin suscripción.</>,
          ]} />
          <Note kind="info">El teléfono no tiene que estar en línea todo el tiempo, pero si pasan más de 14 días sin usarlo, WhatsApp cierra la sesión en los demás dispositivos.</Note>
        </>
      ),
    },
    {
      id: 'limites', title: 'Lo que no resuelven los dispositivos vinculados',
      body: (
        <>
          <p>Para dos o tres personas en el mismo mostrador suele bastar. En una tienda con vendedores aparecen estos problemas:</p>
          <ul>
            <li><b>Nadie es responsable del chat.</b> Sin la suscripción no puedes asignarlos: es fácil que dos personas le contesten al mismo cliente, o que ninguna lo haga.</li>
            <li><b>El chat está separado del cliente.</b> Quien contesta no ve qué se le cotizó ni cuándo compró. Esto pasa también con la suscripción.</li>
            <li><b>Si alguien deja la tienda</b>, tienes que acordarte de cerrar su sesión desde el teléfono principal.</li>
            <li><b>Hay funciones que no están</b> en los dispositivos vinculados, como crear o ver listas de difusión.</li>
          </ul>
        </>
      ),
    },
    {
      id: 'elegir', title: '¿Qué opción te conviene?',
      body: (
        <>
          <Terms items={[
            ['Quédate con la app', 'si contestan dos o tres personas, están en el mismo lugar y todos conocen a los clientes.'],
            ['Usa etiquetas', 'si se te pierden conversaciones: «Cotizado», «Por entregar», «Pagado». Son gratis en WhatsApp Business.'],
            ['Paga la suscripción de WhatsApp', 'si solo te falta repartir los chats y te basta con la app.'],
            ['Pasa a una bandeja de equipo', 'si quieres el chat junto a las cotizaciones y el historial del cliente, o mandar promociones a grupos de clientes y ver quién respondió.'],
          ]} />
          <Note kind="tip" title="Antes de contratar, pregunta tres cosas">
            ¿Puedo seguir usando la app en mi celular con el mismo número? ¿Usa la conexión oficial de Meta? ¿Cuánto cobra el sistema y cuánto cobra Meta aparte por los mensajes que envío yo primero?
          </Note>
        </>
      ),
    },
    {
      id: 'reglas', title: 'Reglas para atender entre varios',
      body: (
        <ul>
          <li><b>Un responsable por cliente.</b> El primero que contesta lo sigue hasta que compre o diga que no.</li>
          <li><b>Firma los mensajes.</b> «Soy Ana, de la tienda» evita que el cliente vuelva a explicar todo.</li>
          <li><b>Horario visible.</b> Configura el mensaje de ausencia para que nadie espere respuesta en domingo.</li>
          <li><b>Nada de precios sueltos.</b> Mándalos en una cotización con vigencia; en el chat se pierden.</li>
        </ul>
      ),
    },
  ],
  cta: {
    title: 'El WhatsApp de tu tienda, con todo tu equipo',
    text: `En Matices, hasta ${PLANS.cubeta.maxUsers} personas atienden los chats desde la misma bandeja, cada una con su usuario y con los datos del cliente al lado. Puedes seguir usando WhatsApp Business en tu celular. Viene en el plan ${PLANS.cubeta.label}.`,
    href: '/inicio/whatsapp', link: 'Ver WhatsApp en Matices',
  },
}
