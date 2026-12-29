import Link from 'next/link'
import { Note, Steps, Terms } from '../../ayuda/_parts'
import { guideHref } from '@/lib/guides'
import type { GuideContent } from './index'

export const COTIZACIONES: GuideContent = {
  lead: 'Muchas cotizaciones no se pierden por precio: se pierden porque nadie volvió a llamar. Con este formato sabes a quién le toca hoy, cuánto dinero tienes por cerrar y qué escribirle a cada cliente.',
  sections: [
    {
      id: 'que-trae', title: 'Qué trae el formato',
      body: (
        <>
          <p>Son tres hojas, sin macros ni contraseñas:</p>
          <Terms items={[
            ['Cotizaciones.', 'Un renglón por cotización: folio, fecha, cliente, teléfono, qué le cotizaste, monto, estado, último contacto, siguiente contacto, vendedor y notas. Si se te pasa la fecha de llamar, el renglón se pone rojo.'],
            ['Resumen.', 'Se llena sola: cuántas siguen abiertas, cuánto dinero tienes por cerrar, a cuántas se les pasó la fecha y cuántas ganas de las que ya se decidieron.'],
            ['Cómo usarla.', 'Las instrucciones en cinco pasos, para dárselas a tu equipo.'],
          ]} />
        </>
      ),
    },
    {
      id: 'como-usarlo', title: 'Cómo dar seguimiento a una cotización',
      body: (
        <>
          <Steps items={[
            <><b>Anótala el mismo día.</b> La que se queda en la libreta o en el chat ya no se sigue.</>,
            <><b>Pon la fecha del siguiente contacto antes de colgar.</b> Es la columna más importante: sin fecha, nadie se acuerda.</>,
            <><b>Cada mañana filtra por hoy y por lo atrasado.</b> Empieza por los montos más grandes.</>,
            <><b>Anota la respuesta, aunque sea «lo está pensando».</b> La próxima llamada empieza donde se quedó la anterior.</>,
            <><b>Ciérrala.</b> Márcala Ganada o Perdida. Si la perdiste, escribe por qué: en unas semanas verás si fue precio, tiempo de entrega o falta de respuesta.</>,
          ]} />
          <Note kind="tip" title="¿Cada cuánto llamar?">
            Un buen punto de partida: a los 2 días para confirmar que la recibió, a los 7 para resolver dudas y unos días antes de que venza. Ajústalo a tu tienda: una obra grande se decide más lento que tres galones para una recámara.
          </Note>
        </>
      ),
    },
    {
      id: 'frases', title: 'Frases para dar seguimiento por WhatsApp',
      body: (
        <>
          <p>Cambia lo que va entre corchetes. Funcionan mejor si preguntas algo concreto en lugar de «¿qué pasó con la cotización?».</p>
          <Terms items={[
            ['A los 2 días:', '«Hola, [nombre]. Soy [tu nombre], de [tu tienda]. ¿Pudiste ver la cotización de [producto]? Si quieres, revisamos juntos si la cantidad te alcanza.»'],
            ['Si está comparando precios:', '«Claro, [nombre], compárala con calma. Fíjate en los metros que rinde cada una y en cuántas manos necesita: ahí suele estar la diferencia.»'],
            ['Si no contesta:', '«Hola, [nombre]. Te guardo el material de tu cotización [folio] hasta el [día]. ¿Te lo aparto o prefieres moverlo de fecha?»'],
            ['Antes de que venza:', '«[Nombre], tu cotización es válida hasta el [día]. Si la confirmas antes, te respeto este precio.»'],
            ['Si dijo que no:', '«Gracias por avisarme, [nombre]. ¿Me ayudas con un dato? ¿Fue por precio, por tiempo de entrega o por otra cosa? Me sirve para atenderte mejor la próxima.»'],
          ]} />
          <Note kind="warn">Promete solo lo que vas a cumplir. Si escribes que apartas el material o que respetas el precio, que tu mostrador también lo sepa.</Note>
        </>
      ),
    },
    {
      id: 'errores', title: 'Lo que enfría una cotización',
      body: (
        <ul>
          <li><b>Tardar en mandarla.</b> El cliente suele pedirle precio a más de una tienda.</li>
          <li><b>No ponerle vigencia.</b> Sin fecha límite no hay motivo para decidir hoy.</li>
          <li><b>Cotizar solo el producto.</b> Si no incluyes sellador, rodillos o cinta, el cliente los compra en otro lado.</li>
          <li><b>Que solo la conozca un vendedor.</b> Si falta un día, ese cliente se queda sin respuesta.</li>
        </ul>
      ),
    },
    {
      id: 'excel-o-sistema', title: '¿Hasta dónde alcanza Excel?',
      body: (
        <>
          <p>Excel es suficiente si una sola persona cotiza y tiene pocas abiertas a la vez. Empieza a fallar cuando dos vendedores usan el archivo al mismo tiempo, cuando hay que abrirlo en el celular a media visita o cuando se te olvida abrirlo: una hoja de cálculo no avisa.</p>
          <p>Si apenas estás juntando a tus clientes, empieza por la <Link href={guideHref('base-de-datos-de-clientes-excel')}>base de datos de clientes en Excel</Link>.</p>
        </>
      ),
    },
  ],
  cta: {
    title: 'Que el seguimiento no dependa de acordarte',
    text: 'En Matices haces la cotización, la mandas en PDF por WhatsApp o correo y al enviarla queda programado volver a llamar en 2 días. Las cotizaciones vienen en todos los planes, también en el gratis.',
    href: '/inicio/cotizaciones', link: 'Ver Cotizaciones',
  },
}
