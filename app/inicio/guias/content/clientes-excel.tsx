import Link from 'next/link'
import { PLANS } from '@/lib/planCatalog'
import { Note, Steps, Terms } from '../../ayuda/_parts'
import { guideHref } from '@/lib/guides'
import type { GuideContent } from './index'

export const CLIENTES_EXCEL: GuideContent = {
  lead: 'Si tus clientes están en la libreta, en el celular de un vendedor y en las notas de venta, no tienes una base: tienes pedazos. Esta plantilla te ayuda a juntarlos en una sola lista que sí puedas filtrar y usar para vender.',
  sections: [
    {
      id: 'que-trae', title: 'Qué trae la plantilla',
      body: (
        <>
          <Terms items={[
            ['Clientes.', 'Nombre, teléfono, correo, empresa, dirección, código postal, segmento, canal, última compra y notas, con filtros listos.'],
            ['Avisos en el teléfono.', 'Se pone rojo si no tiene 10 dígitos y ámbar si ya está repetido.'],
            ['Segmento con lista.', 'Hogar, Pintor, Constructor, Arquitecto o Empresa. Así nadie escribe «pintor», «PINTORES» y «Pint.» para lo mismo.'],
          ]} />
          <p>No lleva macros ni contraseñas. Puedes agregar tus propias columnas a la derecha.</p>
        </>
      ),
    },
    {
      id: 'datos', title: 'Qué datos pedirle a un cliente',
      body: (
        <>
          <p>Pide lo mínimo que te sirva para volver a venderle. En el mostrador, con dos basta para empezar:</p>
          <Terms items={[
            ['Nombre y teléfono.', 'Siempre. Con eso ya puedes llamarle o escribirle.'],
            ['Segmento.', 'Lo anotas tú, sin preguntar. Un pintor compra cada mes; alguien que pintó su sala, quizá una vez al año.'],
            ['Dirección o código postal.', 'Solo si haces entregas o visitas. Sirve para armar rutas por zona.'],
            ['Última compra y qué compró.', 'Te dice cuándo volver a llamar y qué ofrecer.'],
          ]} />
          <Note kind="warn" title="Cuida los datos de tus clientes">
            En México, quien guarda datos personales de sus clientes debe tener un aviso de privacidad. No anotes datos que no vas a usar y manda promociones solo a quien te dio permiso.
          </Note>
        </>
      ),
    },
    {
      id: 'armarla', title: 'Cómo armar tu base de datos en Excel',
      body: (
        <Steps items={[
          <><b>Junta tus fuentes.</b> Notas de venta, contactos del celular, chats de WhatsApp y lo que exporte tu punto de venta.</>,
          <><b>Un cliente por renglón.</b> No combines celdas ni dejes renglones vacíos en medio: rompen los filtros.</>,
          <><b>Teléfonos a 10 dígitos.</b> Sin espacios, sin guiones y sin 52 al principio.</>,
          <><b>Quita los repetidos.</b> En Excel: <b>Datos</b> › <b>Quitar duplicados</b> y marca solo la columna Teléfono. Haz una copia del archivo antes.</>,
          <><b>Empieza por los que más compran.</b> Es mejor tener 100 clientes completos que 1,000 a medias.</>,
        ]} />
      ),
    },
    {
      id: 'usarla', title: 'Tres formas de vender con tu lista',
      body: (
        <ul>
          <li><b>Llama a los que no han vuelto.</b> Ordena por Última compra, de la más antigua a la más reciente, y empieza por los pintores.</li>
          <li><b>Ofrece según el segmento.</b> A una constructora le interesa el volumen; a quien pinta su casa, saber cuánta pintura necesita.</li>
          <li><b>Sigue lo que cotizaste.</b> Lleva aparte tus cotizaciones con el <Link href={guideHref('seguimiento-de-cotizaciones')}>formato de seguimiento de cotizaciones</Link>.</li>
        </ul>
      ),
    },
    {
      id: 'excel-o-sistema', title: '¿Cuándo pasar de Excel a un sistema?',
      body: (
        <>
          <p>Cuando ya no sabes cuál es la versión buena del archivo, cuando un vendedor se puede llevar la lista completa en una memoria o cuando tienes la base y nadie la usa porque no dice a quién llamar hoy.</p>
          <p>Tu trabajo no se pierde: esta plantilla usa los mismos títulos que reconoce Matices, así que la importas tal cual.</p>
        </>
      ),
    },
  ],
  cta: {
    title: 'Sube esta misma plantilla a Matices',
    text: `Reconoce las columnas, no duplica teléfonos y te dice a quién llamar cada día. El plan ${PLANS.litro.label} es gratis hasta ${PLANS.litro.maxContacts?.toLocaleString('es-MX')} clientes, sin tarjeta.`,
    href: '/inicio/contactos', link: 'Ver Contactos',
  },
}
