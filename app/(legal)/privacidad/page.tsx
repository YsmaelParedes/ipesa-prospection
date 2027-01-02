import type { Metadata } from 'next'
import { pageMeta } from '@/lib/site'
import { LEGAL } from '@/lib/legal'
import { PHOTO_DAYS } from '@/lib/observations'
import { RETENTION_IDLE_MONTHS, RETENTION_LAST_NOTICE_DAYS, RETENTION_NOTICE_DAYS } from '@/lib/retention'
import { ContactEmail, LegalDoc, type LegalSection } from '../LegalDoc'

export const metadata: Metadata = pageMeta({
  title: `Aviso de privacidad · ${LEGAL.product}`,
  description: `Cómo ${LEGAL.product} trata los datos personales de los usuarios y de la información que registran las tiendas.`,
  path: '/privacidad',
})

const sections: LegalSection[] = [
  {
    id: 'responsable',
    title: 'Quién es el responsable',
    body: (
      <>
        <p>
          {LEGAL.owner}{LEGAL.address ? <>, con domicilio en {LEGAL.address},</> : null} es responsable del tratamiento
          de los datos personales de las personas que usan la plataforma {LEGAL.product} (en adelante, “nosotros”), en
          términos de la Ley Federal de Protección de Datos Personales en Posesión de los Particulares y demás
          normatividad aplicable.
        </p>
        <p>Para cualquier asunto relacionado con este aviso puedes escribirnos a <ContactEmail kind="privacidad" />.</p>
      </>
    ),
  },
  {
    id: 'alcance',
    title: 'A quién aplica este aviso',
    body: (
      <>
        <p>Este aviso aplica a los datos de las personas que crean una cuenta o son invitadas a una tienda (administradores y vendedores).</p>
        <p>
          La información que cada tienda registra sobre <strong>sus propios clientes</strong> (contactos, oportunidades,
          conversaciones y recordatorios) pertenece a la tienda, que es la responsable de esos datos frente a sus
          clientes y debe contar con su propio aviso de privacidad. Respecto de esa información nosotros actuamos como
          encargados: solo la tratamos para prestar el servicio a la tienda y conforme a sus instrucciones.
        </p>
      </>
    ),
  },
  {
    id: 'datos',
    title: 'Qué datos recabamos',
    body: (
      <>
        <ul>
          <li><strong>Identificación y contacto:</strong> nombre, correo electrónico y, en su caso, teléfono.</li>
          <li><strong>Datos de la tienda:</strong> nombre comercial, dirección, ciudad, estado, teléfono y logotipo.</li>
          <li><strong>Datos de acceso:</strong> tu contraseña, que se guarda de forma cifrada y no podemos leer.</li>
          <li><strong>Datos técnicos y de uso:</strong> dirección IP, tipo de navegador, fechas de acceso y registros de actividad necesarios para la seguridad del servicio.</li>
          <li><strong>Datos de pago:</strong> si contratas un plan de paga, Stripe recibe los datos de tu tarjeta directamente; nosotros solo conocemos el estado de tu suscripción, el plan y las fechas de cobro.</li>
          <li><strong>Datos de facturación:</strong> los que nos compartas si pides factura (por ejemplo, razón social y RFC).</li>
          <li><strong>Correo conectado:</strong> solo si conectas tu cuenta de Gmail u Outlook, los datos que se explican en «Si conectas tu correo de Gmail u Outlook».</li>
          <li><strong>Observaciones:</strong> si nos mandas una, lo que escribes, las fotos que agregas, la pantalla en la que estabas y desde qué equipo. Una foto de la pantalla puede mostrar datos de tus clientes: la ves antes de mandarla y puedes tapar lo que no quieras compartir. Solo la ve nuestro equipo, para atender lo que nos cuentas.</li>
        </ul>
        <p>No solicitamos datos personales sensibles.</p>
      </>
    ),
  },
  {
    id: 'finalidades',
    title: 'Para qué usamos tus datos',
    body: (
      <>
        <p><strong>Finalidades necesarias</strong> para prestarte el servicio:</p>
        <ul>
          <li>Crear y administrar tu cuenta y la de tu tienda, y verificar tu identidad al iniciar sesión.</li>
          <li>Prestar las funciones de la plataforma: contactos, oportunidades, recordatorios, fórmulas y notificaciones (y, en las tiendas que lo tienen conectado, WhatsApp y campañas; y, si conectas tu correo, tu bandeja de Gmail u Outlook).</li>
          <li>Proteger la seguridad del servicio, prevenir fraudes y accesos no autorizados.</li>
          <li>Atender solicitudes de soporte y las observaciones que nos mandas, y enviarte avisos sobre tu cuenta (activación, vencimientos y cambios del servicio).</li>
          <li>Facturar y gestionar el cobro del plan contratado.</li>
          <li>Cumplir obligaciones legales y atender requerimientos de autoridades competentes.</li>
        </ul>
        <p><strong>Finalidades adicionales</strong> que no son necesarias para el servicio: enviarte novedades, encuestas de satisfacción y promociones de {LEGAL.product}.</p>
        <p>Si no quieres que usemos tus datos para las finalidades adicionales, escríbenos a <ContactEmail kind="privacidad" />. Tu negativa no afecta el servicio.</p>
      </>
    ),
  },
  {
    id: 'correo',
    title: 'Si conectas tu correo de Gmail u Outlook',
    body: (
      <>
        <p>
          Puedes conectar a {LEGAL.product} tu cuenta de Gmail (Google) o de Outlook (Microsoft) para leer, enviar,
          responder, buscar y archivar tus correos desde la plataforma. Conectarla es opcional: la conecta cada persona
          con su propia cuenta y solo después de autorizarlo en la ventana de Google o de Microsoft.
        </p>
        <p>
          <strong>Qué información recibimos:</strong> tu nombre y tu dirección de correo; los mensajes de tu buzón con
          sus datos (remitente, destinatarios, asunto, fecha, contenido, etiquetas o carpetas y archivos adjuntos), y el
          permiso de acceso que Google o Microsoft nos entrega para actuar en tu nombre.
        </p>
        <p>
          <strong>Para qué la usamos:</strong> únicamente para mostrarte tu bandeja dentro de {LEGAL.product} y hacer lo
          que tú le pidas: enviar, responder, buscar, archivar, etiquetar o marcar como leídos tus correos, y relacionarlos
          con tus contactos.
        </p>
        <p><strong>Lo que no hacemos con tus correos:</strong></p>
        <ul>
          <li>No los vendemos ni los usamos para publicidad.</li>
          <li>No los usamos para entrenar modelos de inteligencia artificial.</li>
          <li>
            Nadie de nuestro equipo los lee, salvo que nos lo pidas expresamente para un mensaje concreto (por ejemplo,
            en una solicitud de soporte), que sea necesario por seguridad (como investigar un abuso) o que lo exija la ley.
          </li>
          <li>
            No los compartimos con nadie, salvo con los proveedores que necesitamos para operar el servicio (ver «Con
            quién compartimos tus datos»), por seguridad o por obligación legal.
          </li>
        </ul>
        <p>
          <strong>Uso limitado de los datos de Google:</strong> el uso que hace {LEGAL.product} de la información que
          recibe de las API de Google, y su transferencia a cualquier otra aplicación, se apega a la{' '}
          <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
            Política de datos de usuario de los servicios de API de Google
          </a>, incluidos los requisitos de Uso limitado (Limited Use).
        </p>
        <p>
          <strong>Cómo la protegemos:</strong> guardamos cifrado el permiso de acceso a tu correo, y los mensajes que
          guardemos para mostrarte tu bandeja con rapidez se protegen igual que el resto de tu información.
        </p>
        <p>
          <strong>Cómo desconectarla:</strong> puedes desconectar tu correo en cualquier momento desde {LEGAL.product}, o
          quitarnos el acceso desde la configuración de seguridad de tu cuenta de Google o de Microsoft. Al desconectarlo
          dejamos de acceder a tu correo y, en un plazo máximo de 30 días, eliminamos el permiso de acceso y los mensajes
          que tengamos guardados de esa cuenta.
        </p>
      </>
    ),
  },
  {
    id: 'terceros',
    title: 'Con quién compartimos tus datos',
    body: (
      <>
        <p>Para operar el servicio nos apoyamos en proveedores que tratan datos por nuestra cuenta, bajo obligaciones de confidencialidad y seguridad:</p>
        <ul>
          <li><strong>Amazon Web Services</strong>: alojamiento y ejecución de la aplicación, base de datos, autenticación y almacenamiento de archivos.</li>
          <li><strong>Stripe</strong>: cobro de los planes de paga (nombre de la tienda, correo del administrador y datos de la tarjeta, que tratamos solo a través de Stripe).</li>
          <li><strong>Meta Platforms</strong> (WhatsApp Business Platform): solo si tu tienda conecta su número, para enviar y recibir mensajes.</li>
          <li><strong>Servicios de notificaciones del navegador</strong> (por ejemplo, de Google, Apple o Mozilla): solo si activas los avisos en tu dispositivo.</li>
          <li><strong>Umami</strong>: estadísticas de visitas a nuestro sitio, sin cookies y sin identificarte (ver «Cookies y tecnologías similares»).</li>
        </ul>
        <p>
          Algunos de estos proveedores pueden almacenar la información fuera de México. No vendemos ni rentamos tus
          datos. Solo los compartiríamos con autoridades cuando una ley o un mandato judicial lo exija.
        </p>
      </>
    ),
  },
  {
    id: 'arco',
    title: 'Tus derechos ARCO',
    body: (
      <>
        <p>
          Tienes derecho a <strong>acceder</strong> a tus datos, <strong>rectificarlos</strong> si son inexactos,
          <strong> cancelarlos</strong> cuando consideres que no se usan conforme a la ley y <strong>oponerte</strong> a
          su uso para fines específicos.
        </p>
        <p>Para ejercerlos envía una solicitud a <ContactEmail kind="privacidad" /> que incluya:</p>
        <ul>
          <li>Tu nombre y el correo de tu cuenta.</li>
          <li>Un documento que acredite tu identidad o, en su caso, la representación legal.</li>
          <li>La descripción clara de los datos y del derecho que quieres ejercer.</li>
          <li>Cualquier dato que nos ayude a localizar tu información.</li>
        </ul>
        <p>
          Te responderemos en un plazo máximo de 20 días hábiles y, si la solicitud procede, la haremos efectiva dentro
          de los 15 días hábiles siguientes. Muchos datos los puedes corregir tú directamente desde la aplicación.
        </p>
      </>
    ),
  },
  {
    id: 'revocacion',
    title: 'Revocar tu consentimiento o limitar el uso',
    body: (
      <>
        <p>
          Puedes revocar tu consentimiento o pedirnos limitar el uso de tus datos con el mismo procedimiento del punto
          anterior. Considera que, si los datos son necesarios para el servicio, la revocación puede implicar que ya no
          podamos prestártelo.
        </p>
        <p>Si ya no quieres recibir comunicaciones promocionales, te incluiremos en nuestra lista interna de exclusión.</p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies y tecnologías similares',
    body: (
      <>
        <p>
          Usamos únicamente cookies <strong>necesarias</strong> para mantener tu sesión iniciada y recordar la tienda
          activa, y el almacenamiento local de tu navegador para preferencias como los avisos que ya viste.
        </p>
        <p>
          No usamos cookies de publicidad ni de rastreo. Para saber cuántas personas visitan nuestro sitio, de dónde
          llegan y qué páginas les sirven usamos <strong>Umami</strong>, una herramienta de estadísticas que no usa
          cookies ni te identifica: solo nos muestra totales, como visitas por página, país y tipo de dispositivo. Dentro
          de la aplicación no registra las pantallas que usas; solo cuenta algunos pasos, como crear la cuenta o contratar
          un plan, sin datos tuyos ni de tus clientes. Si tu navegador tiene activada la opción «No rastrear», no
          registra nada.
        </p>
        <p>Puedes borrar las cookies desde tu navegador, pero sin ellas no podrás iniciar sesión.</p>
      </>
    ),
  },
  {
    id: 'seguridad',
    title: 'Cómo protegemos la información',
    body: (
      <>
        <p>Aplicamos medidas de seguridad administrativas, técnicas y físicas, entre ellas:</p>
        <ul>
          <li>Conexiones cifradas (HTTPS) en todo el servicio.</li>
          <li>Separación de la información por tienda: ninguna tienda puede consultar los datos de otra.</li>
          <li>Credenciales de integraciones, como el token de WhatsApp o el acceso a tu correo de Gmail u Outlook, cifradas con AES-256.</li>
          <li>Accesos por roles y la posibilidad de desactivar usuarios en cualquier momento.</li>
        </ul>
        <p>Ningún sistema es infalible; si detectamos una vulneración que afecte de forma significativa tus derechos, te lo informaremos sin demora.</p>
      </>
    ),
  },
  {
    id: 'conservacion',
    title: 'Cuánto tiempo conservamos los datos',
    body: (
      <>
      <p>
        Conservamos los datos mientras exista la cuenta de la tienda, aunque haya cancelado su suscripción (en ese
        caso pasa al plan Litro y puede descargar su información completa). Eliminamos o anonimizamos de
        forma segura la información de una tienda cuando uno de sus administradores lo solicita por escrito, salvo lo que debamos
        conservar para cumplir obligaciones legales. También eliminamos las tiendas del plan Litro que pasan
        {' '}{RETENTION_IDLE_MONTHS} meses sin uso, después de avisar a sus administradores por correo {RETENTION_NOTICE_DAYS} y {RETENTION_LAST_NOTICE_DAYS} días
        antes; de una tienda eliminada solo guardamos su nombre y la fecha, sin datos de sus clientes. Los
        registros de cobro los conserva Stripe según sus obligaciones fiscales.
      </p>
      <p>
        Las fotos de una observación se borran {PHOTO_DAYS} días después de que la cerramos y pueden quedar hasta 30 días
        más en respaldos; el texto se conserva mientras exista la tienda.
      </p>
      </>
    ),
  },
  {
    id: 'cambios',
    title: 'Cambios a este aviso',
    body: (
      <>
        <p>
          Podemos actualizar este aviso por cambios legales o del servicio. La versión vigente siempre estará en esta
          página con su fecha de actualización y, si el cambio es relevante, te avisaremos por correo o dentro de la
          aplicación.
        </p>
        <p>
          Si consideras que tu derecho a la protección de datos personales ha sido vulnerado, puedes acudir ante la
          autoridad competente en materia de protección de datos personales.
        </p>
      </>
    ),
  },
]

export default function PrivacyPage() {
  return (
    <LegalDoc
      kicker="Aviso de privacidad integral"
      title="Tu información, cuidada y bajo tu control"
      summary={[
        'Usamos tus datos solo para darte el servicio, protegerlo y cobrar el plan.',
        'Los clientes que registra tu tienda son de tu tienda; nosotros solo los procesamos para ti.',
        'No vendemos datos y no usamos cookies de publicidad.',
        'Si conectas tu Gmail u Outlook, usamos tus correos solo para mostrártelos y enviarlos desde la plataforma.',
        <>Puedes ejercer tus derechos ARCO escribiendo a <ContactEmail key="email" kind="privacidad" />.</>,
      ]}
      sections={sections}
      updatedAt="1 de enero de 2027"
    />
  )
}
