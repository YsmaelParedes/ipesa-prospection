import { TRIAL_DAYS } from '@/lib/planCatalog'
import { Btn, DocLink, Note, PlanTag, Steps, Terms, Where, type DocContent } from '../_parts'

export const WHATSAPP: Record<string, DocContent> = {
  'conectar-whatsapp': {
    lead: 'Conecta el número de tu tienda tú mismo, en unos clics y sin ayuda técnica. Lo hace un administrador, en el plan Cubeta.',
    sections: [
      {
        id: 'antes', title: 'Antes de conectar',
        body: (
          <>
            <p>
              Necesitas el plan Cubeta <PlanTag />, una cuenta de Facebook y el celular con el número de tu tienda a la mano. Al entrar a conectarlo sale la
              ventana <b>Antes de conectar tu WhatsApp</b>, con las reglas de Meta (la empresa de WhatsApp) que conviene conocer. Las principales:
            </p>
            <Terms items={[
              ['Sitio web real.', 'En la ventana de Meta pon tu sitio web o la dirección de tu página de Facebook o Instagram. No elijas «Mi negocio no tiene sitio web».'],
              ['El nombre de tu registro.', 'Escribe el nombre del negocio tal como aparece en tu constancia de situación fiscal. Si no coincide, Meta puede limitar tus mensajes.'],
              ['El mensaje en rojo.', 'Si Meta no te deja continuar, su ventana dice por qué. Esos motivos los pone Meta.'],
            ]} />
          </>
        ),
      },
      {
        id: 'como', title: 'Elige cómo',
        body: (
          <Terms items={[
            ['Ya uso WhatsApp Business:', 'lo sigues usando en tu celular y traemos tus chats de los últimos 6 meses.'],
            ['Es un número nuevo:', 'sin WhatsApp, o que ya borraste de la app. Te llega un código por SMS o llamada.'],
          ]} />
        ),
      },
      {
        id: 'pasos', title: 'Conéctalo',
        body: (
          <>
            <Steps items={[
              <>Entra a <Where>Configuración › WhatsApp</Where>. En la ventana de avisos marca <Btn>Leí y entiendo estos avisos</Btn> y toca <Btn>Continuar</Btn>; si la cierras, la vuelves a abrir desde ahí mismo.</>,
              <>Elige cómo conectar y toca <Btn>Conectar con WhatsApp</Btn>. Se abre una ventana de Meta.</>,
              <>Entra con tu Facebook y elige tu negocio. Si no tienes uno, ahí mismo lo creas.</>,
              <>Si ya usas WhatsApp Business, escribe tu número, abre la app en tu celular y sigue los pasos que te muestra; acepta compartir tus chats para traerlos. Si es un número nuevo, escribe el código que te llega.</>,
              <>Listo: tus chats empiezan a llegar a Matices. No cierres la pestaña mientras termina; tarda menos de un minuto.</>,
            ]} />
          </>
        ),
      },
      {
        id: 'despues', title: 'Después de conectar',
        body: (
          <>
            <ul>
              <li><b>Nombre visible:</b> Meta revisa el nombre que verán tus clientes. Mientras lo aprueba, puede limitar a cuántas personas les escribes; Matices te avisa arriba el motivo.</li>
              <li><b>Respuestas rápidas:</b> en <Where>Configuración › WhatsApp</Where> creas los textos que tu equipo usa seguido.</li>
              <li><b>Cambiar de número:</b> si conectas otro número, la bandeja empieza limpia. Los chats anteriores no se borran: siguen en el historial de cada cliente.</li>
            </ul>
            <Note kind="warn" title="Celular y plataforma a la vez">
              Meta puede suspender las cuentas que usan WhatsApp Business en el celular y en una plataforma al mismo tiempo. Es una regla de Meta para todas las cuentas así.
              También puede desconectar una cuenta después por sus revisiones; si pasa, vuelve a conectarla desde Configuración › WhatsApp.
            </Note>
          </>
        ),
      },
    ],
  },

  conversaciones: {
    lead: 'Los chats del WhatsApp de tu tienda dentro de Matices: todo tu equipo atiende desde la misma bandeja, sin pasarse el celular.',
    sections: [
      {
        id: 'bandeja', title: 'La bandeja',
        body: (
          <>
            <p>En <Where>WhatsApp</Where> están todos los chats de tu tienda. Cada conversación está ligada a su cliente: mientras respondes ves su historial, sus cotizaciones y su siguiente paso.</p>
            <p>Busca por nombre o número (sin importar acentos) y filtra los chats que todavía no son tus contactos para darlos de alta.</p>
          </>
        ),
      },
      {
        id: '24-horas', title: 'La regla de las 24 horas',
        body: (
          <>
            <p>WhatsApp deja escribir texto libre cuando el cliente te escribió en las últimas 24 horas; la conversación abierta se marca con un punto verde.</p>
            <p>Para escribirle primero a alguien, o si ya pasaron más de 24 horas, manda una <DocLink to="plantillas">plantilla</DocLink> aprobada con el botón <Btn>Enviar plantilla</Btn>.</p>
          </>
        ),
      },
      {
        id: 'enviar', title: 'Responde rápido',
        body: (
          <Terms items={[
            ['Archivos:', 'fotos, PDF, Word, Excel y más, de hasta 4 MB.'],
            ['Respuestas rápidas:', 'los textos que tu equipo usa seguido, con el nombre del cliente puesto solo.'],
            ['Cotizaciones:', 'si el cliente te escribió en las últimas 24 horas, mándale el PDF desde el WhatsApp de la tienda.'],
          ]} />
        ),
      },
      {
        id: 'sin-whatsapp', title: 'Números sin WhatsApp',
        body: <p>Si Meta no pudo entregar un mensaje porque el número no tiene WhatsApp, la conversación lo dice: puede ser un teléfono fijo y conviene llamarle.</p>,
      },
      {
        id: 'avisos', title: 'Avisos de mensajes nuevos',
        body: <p>Cada quien decide si recibe un aviso cuando escribe un cliente, en <Where>Configuración › Avisos</Where>. Ver <DocLink to="agenda-y-avisos" hash="whatsapp" />.</p>,
      },
    ],
  },

  campanas: {
    lead: 'Manda promociones por WhatsApp a tus grupos de clientes en 3 pasos, con el nombre de cada uno, y ve quién leyó y quién respondió.',
    sections: [
      {
        id: 'quien-puede', title: 'Quién puede',
        body: <p>Campañas viene en el plan Cubeta <PlanTag />, también en los {TRIAL_DAYS} días de prueba, con tu WhatsApp conectado. La manejan los administradores, en <Where>Marketing › Campañas</Where>.</p>,
      },
      {
        id: 'pasos', title: 'Una campaña en 3 pasos',
        body: (
          <>
            <Steps items={[
              <><b>¿A quién se la mandas?</b> Elige uno o varios grupos (tus segmentos), todos tus clientes o busca personas para agregar o quitar.</>,
              <><b>¿Qué plantilla?</b> Cada plantilla se ve tal como le llega a tu cliente, con su nombre. Desde aquí puedes crear una nueva.</>,
              <><b>Revisa y envía.</b> Los datos que cambian se escriben dentro del mismo mensaje. Nada sale hasta que lo confirmas.</>,
            ]} />
            <p>Paso a paso en <DocLink to="guia-primera-campana" />.</p>
          </>
        ),
      },
      {
        id: 'quien-no', title: 'A quién no le llega',
        body: (
          <>
            <p>Antes de enviar ves cuántos se omiten y por qué:</p>
            <ul>
              <li>Los teléfonos fijos y los números sin WhatsApp.</li>
              <li>Los clientes con <b>Número incorrecto</b>, hasta que corrijas su teléfono.</li>
              <li>Quien pidió no recibir promociones: las promociones llevan «Responde BAJA…» y quien responde BAJA deja de recibirlas solo.</li>
              <li>A quienes Meta pidió no reenviarles marketing por ahora.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'limite', title: 'El límite del día',
        body: (
          <>
            <p>
              WhatsApp decide a cuántas personas puedes escribirles al día según tu número, y el límite sube conforme lo usas bien. Matices nunca lo pasa:
              si eliges a más personas, salen las que caben y las demás te esperan en Campañas para enviarlas después con un toque.
            </p>
          </>
        ),
      },
      {
        id: 'resultados', title: 'Resultados',
        body: (
          <>
            <p>En <Where>Campañas</Where> ves a cuántas personas llegó cada una, cuántas la leyeron y cuántas respondieron, de los últimos 90 días. En <b>Con pendientes</b> están las que tienen gente por recibirla.</p>
            <p>Abre una campaña para ver cuántas se enviaron, cuántas se leyeron y quién respondió, con lo que te dijo. Cada persona aparece en Respondieron, Leyeron, Sin leer o No llegó.</p>
            <ul>
              <li>Si mandas la misma plantilla el mismo día a varios grupos, se ve como una sola campaña; al abrirla ves todos juntos o cada grupo por separado.</li>
              <li>Lo que no llegó por un límite temporal de WhatsApp se reintenta desde ahí.</li>
              <li>Descarga los resultados en Excel, con lo que respondió cada quien.</li>
            </ul>
            <Note>Meta cobra directamente a tu cuenta los mensajes que envías, según sus tarifas vigentes. Escribe solo a clientes que te dieron permiso.</Note>
          </>
        ),
      },
    ],
  },

  plantillas: {
    lead: 'WhatsApp pide que cada mensaje que mandas primero, como una promoción, sea una plantilla aprobada. En Matices la creas viendo cómo le llega a tu cliente.',
    sections: [
      {
        id: 'que-es', title: 'Qué es una plantilla',
        body: <p>Es un mensaje que WhatsApp revisa y aprueba antes de que lo mandes a clientes que no te han escrito en las últimas 24 horas. Se usan en las campañas y para escribirle primero a alguien desde Conversaciones. Las manejan los administradores, en <Where>Marketing › Plantillas</Where>. <PlanTag /></p>,
      },
      {
        id: 'crear', title: 'Crea una plantilla',
        body: (
          <>
            <p>Empieza en blanco o con un modelo pensado para tiendas de pintura: oferta, producto nuevo, invitación o pedido listo. Mientras escribes ves cómo le llega a tu cliente:</p>
            <Terms items={[
              ['Encabezado:', 'un título o una foto.'],
              ['Mensaje:', 'con negrita, cursiva y tachado, el nombre de cada cliente y datos que cambian en cada envío (una fecha, un descuento…).'],
              ['Pie:', 'las promociones llevan «Responde BAJA…» para que quien no quiera recibirlas se dé de baja solo.'],
              ['Botones:', 'para responder, abrir tu sitio web o llamarte.'],
            ]} />
          </>
        ),
      },
      {
        id: 'revision', title: 'Mándala a revisión',
        body: (
          <>
            <p><b>Antes de enviar</b> te avisa lo que WhatsApp rechazaría, para corregirlo antes. Después la mandas a revisión y ves su estado:</p>
            <Terms items={[
              ['Aprobada:', 'lista para usarse.'],
              ['En revisión:', 'WhatsApp la está revisando. El estado se actualiza solo.'],
              ['Rechazada:', 'te dice por qué y la corriges ahí mismo.'],
              ['Pausada:', 'WhatsApp la detuvo. No se puede editar: duplícala y manda la copia a revisión.'],
            ]} />
            <p>En <Where>Plantillas</Where> cada estado tiene su pestaña, y junto a cada plantilla ves cuántas veces se envió, se leyó y se respondió en tus campañas de los últimos 90 días.</p>
          </>
        ),
      },
      {
        id: 'mas', title: 'Duplicar y eliminar',
        body: <p>Duplica una plantilla para hacer otra parecida o elimina las que ya no uses. WhatsApp solo deja editar las aprobadas y las rechazadas.</p>,
      },
    ],
  },
}
