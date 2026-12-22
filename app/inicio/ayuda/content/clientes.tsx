import { PLANS } from '@/lib/stores'
import { Btn, DocLink, Note, Steps, Terms, Where, type DocContent } from '../_parts'

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString('es-MX')

export const CLIENTES: Record<string, DocContent> = {
  contactos: {
    lead: `Toda tu base de clientes, lista para vender. Litro incluye hasta ${fmt(PLANS.litro.maxContacts)} contactos; Cubeta, sin límite.`,
    sections: [
      {
        id: 'alta', title: 'Da de alta un contacto',
        body: (
          <>
            <p>Con <Btn>Agregar</Btn> › <Btn>Contacto</Btn> desde cualquier pantalla. Cada contacto puede llevar:</p>
            <Terms items={[
              ['Nombre, teléfono y correo.', 'El teléfono es para llamarle o escribirle por WhatsApp.'],
              ['Empresa, dirección y C.P.', 'Si no tiene teléfono, guárdalo con su dirección: aparece en Hoy como «Para visita».'],
              ['Segmento, canal y zona.', 'Para clasificar tu base: pintor, constructora, hogar…, cómo llegó a ti y en qué zona está. Si la zona no está en la lista, escríbela con «Otra…».'],
            ]} />
          </>
        ),
      },
      {
        id: 'telefono', title: 'WhatsApp o fijo',
        body: (
          <>
            <p>Junto a cada número ves si tiene WhatsApp (verde) o si es fijo:</p>
            <ul>
              <li>Al guardar un contacto, Matices reconoce si el teléfono es fijo con el plan de numeración oficial y lo marca <b>Fijo</b> para llamarle.</li>
              <li>Si el cliente ya habló por WhatsApp con tu tienda, se marca solo como WhatsApp.</li>
              <li>Mientras no se sepa, su ficha te pregunta <Btn>¿Tiene WhatsApp?</Btn> para que lo marques tú.</li>
            </ul>
            <p>Los teléfonos fijos no entran a las campañas de WhatsApp.</p>
          </>
        ),
      },
      {
        id: 'buscar', title: 'Busca y filtra',
        body: (
          <>
            <p>Arriba de la lista están las vistas: <b>Todos</b>, <b>Con WhatsApp</b>, <b>En cotización</b>, <b>Clientes</b>, <b>No contestan</b> (tres intentos seguidos sin contacto) y <b>Sin teléfono</b>. Cada una dice cuántos hay.</p>
            <p>La búsqueda no distingue acentos y revisa toda tu base. Filtra por segmento, zona, avance, teléfono, responsable o canal, con una o varias opciones, y ordena por los más recientes, por siguiente paso (lo vencido primero) o por nombre. En <b>Avance</b> también está <b>Sin seguimiento</b>: clientes que ya trabajaste y se quedaron sin fecha para volver.</p>
            <p>En cada renglón ves en qué va el cliente y su <b>siguiente paso</b>, y puedes llamarle o escribirle por WhatsApp sin abrir su ficha.</p>
            <p>Contactos carga de 50 en 50; abajo tienes <Btn>Ver más</Btn>.</p>
          </>
        ),
      },
      {
        id: 'ficha', title: 'La ficha del cliente',
        body: (
          <>
            <p>Toca un contacto para ver todo lo suyo en una sola pantalla. Es la misma desde Contactos, Oportunidades, tu Agenda, el buscador o WhatsApp:</p>
            <Terms items={[
              ['Sus datos.', <>Teléfono, correo, dirección, segmento, zona y canal. Se cambian con <Btn>Editar</Btn>. Junto a su nombre tienes los botones para llamarle, escribirle, cotizarle o ponerte un recordatorio.</>],
              ['Resumen.', <>Lo que sigue con él y <Btn>Registrar actividad</Btn>: qué hiciste, cómo te fue y cuándo volver.</>],
              ['Actividades.', 'Todo lo registrado con ese cliente, por mes. Búscalo por palabra o por tipo: llamadas, WhatsApp, correos o visitas.'],
              ['Lo que tiene ligado.', 'Su oportunidad abierta, sus cotizaciones, tus recordatorios y sus correos.'],
            ]} />
            <p>En el celular, las partes de la ficha son pestañas y <Btn>Registrar actividad</Btn> está siempre abajo.</p>
          </>
        ),
      },
      {
        id: 'admin', title: 'Exportar y eliminar',
        body: (
          <>
            <p>Solo los administradores pueden:</p>
            <Terms items={[
              ['Exportar a Excel', 'lo que estás viendo o toda tu base, con el avance de cada cliente, su responsable y lo que sigue.'],
              ['Importar', <>desde Excel o CSV (ver <DocLink to="importar-contactos" />).</>],
              ['Eliminar contactos.', 'Sus llamadas, cotizaciones y ventas se quedan en tus números y reportes; el contacto no se puede recuperar.'],
            ]} />
          </>
        ),
      },
      {
        id: 'catalogos', title: 'Segmentos, canales y zonas',
        body: <p>Las opciones para clasificar a tus contactos se cambian en <Where>Configuración › Catálogos</Where>. Si le cambias el nombre a una, los contactos que la tenían cambian con ella.</p>,
      },
    ],
  },

  'importar-contactos': {
    lead: 'Pasa tu lista de clientes de Excel a Matices en un paso. Matices reconoce las columnas y tú solo confirmas.',
    sections: [
      {
        id: 'archivo', title: 'Prepara tu archivo',
        body: (
          <>
            <p>Sirve un Excel o un CSV con una fila por cliente y los títulos en la primera fila. Matices entiende estas columnas:</p>
            <p>Nombre, Teléfono, Correo, Empresa, Dirección, C.P., Segmento y Canal. <b>Nombre y Teléfono son obligatorios</b>: cada fila necesita un teléfono de 10 dígitos.</p>
            <Note kind="tip">No hace falta que se llamen igual: en el paso 2 relacionas cada columna de tu archivo con su dato. Los negocios sin teléfono dalos de alta a mano, con su dirección, para visitarlos.</Note>
          </>
        ),
      },
      {
        id: 'pasos', title: 'Importa',
        body: (
          <Steps items={[
            <>En <Where>Contactos</Where> toca <Btn>Importar</Btn> y elige tu archivo. Solo los administradores lo ven.</>,
            <><b>Relaciona las columnas:</b> indica qué columna corresponde a cada dato. Las que reconocimos ya vienen sugeridas. Toca <Btn>Revisar</Btn>.</>,
            <><b>Revisa antes de importar:</b> ves cuántos entran y cuántos no, por ejemplo los que no tienen nombre o un teléfono válido.</>,
            <>Toca <Btn>Importar</Btn>. Al terminar ves el resumen: cuántos contactos nuevos, cuántos ya estaban y cuántos se omitieron.</>,
          ]} />
        ),
      },
      {
        id: 'detalles', title: 'Bueno saber',
        body: (
          <ul>
            <li>Si un teléfono ya está en tu base, ese contacto no se duplica.</li>
            <li>Un correo mal escrito no descarta al contacto: entra sin correo.</li>
            <li>Al importar, cada teléfono se revisa para marcar los fijos.</li>
            <li>En Litro, la importación se detiene al llegar al límite de contactos del plan y te dice cuántos quedaron fuera.</li>
          </ul>
        ),
      },
      {
        id: 'ayuda', title: '¿Te ayudamos?',
        body: <p>En el plan Cubeta te ayudamos a importar tu base y a capacitar a tu equipo. Escríbenos a <b>soporte@matices.app</b> y lo agendamos.</p>,
      },
    ],
  },

  'agenda-y-avisos': {
    lead: 'Tus recordatorios y los seguimientos de tus clientes, por día. Y avisos en tu celular a la hora de cada uno, aunque la app esté cerrada.',
    sections: [
      {
        id: 'agenda', title: 'La Agenda',
        body: (
          <>
            <p>En <Where>Agenda</Where> ves todo lo que te toca. En <b>Pendientes</b> está completo, en orden: lo vencido, lo de hoy, lo de mañana, lo de esta semana y lo que sigue. También puedes ver solo <b>Vencidos</b>, <b>Hoy</b>, <b>Próximos</b> o <b>Completados</b>.</p>
            <ul>
              <li>Tus <b>recordatorios</b>: llamadas, visitas o tareas que programaste.</li>
              <li>Los <b>seguimientos</b> del Sistema Comercial: cada cliente aparece el día que te toca volver.</li>
            </ul>
            <p>El calendario marca con puntos los días que tienen pendientes, en rojo si ya se vencieron. Toca un día para ver solo lo de esa fecha, o un tipo (Llamada, Reunión, Sistema Comercial…) para ver solo esos. En el celular se abre con <Btn>Calendario</Btn>.</p>
            <p>Toca el círculo de un recordatorio cuando esté listo; si fue sin querer, tócalo otra vez. También puedes posponerlo, editarlo o eliminarlo, y abrir la ficha de su cliente.</p>
          </>
        ),
      },
      {
        id: 'recordatorio', title: 'Programa un recordatorio',
        body: (
          <>
            <p>En la computadora, escríbelo arriba de tu <Where>Agenda</Where>, elige cuándo y toca <Btn>Agregar</Btn>. Si es para un cliente, elígelo en <Btn>Contacto</Btn> y queda ligado a él.</p>
            <p>Desde cualquier pantalla, con <Btn>Agregar</Btn> › <Btn>Recordatorio</Btn>: ahí también puedes ponerle prioridad.</p>
          </>
        ),
      },
      {
        id: 'avisos', title: 'Activa tus avisos',
        body: (
          <>
            <Steps items={[
              <>Abre <Where>Configuración › Avisos</Where>.</>,
              <>Toca <Btn>Activar avisos</Btn> y acepta el permiso del navegador.</>,
              <>Toca <Btn>Enviar prueba</Btn> para comprobar que llegan.</>,
            ]} />
            <p>Te llega cada recordatorio a su hora y, a las 8:00, el resumen de tu día con tus pendientes y vencidos. Cada quien recibe solo lo suyo.</p>
            <Note>Cada celular o computadora se activa por separado. En iPhone los avisos solo llegan con la app agregada a la pantalla de inicio (Safari › Compartir › Agregar a inicio).</Note>
          </>
        ),
      },
      {
        id: 'whatsapp', title: 'Avisos de WhatsApp',
        body: <p>Si tu tienda tiene WhatsApp conectado, también puedes recibir un aviso cuando te escribe un cliente. Lo prendes o apagas en <Where>Configuración › Avisos</Where>, con «Avisarme cuando me escriba un cliente».</p>,
      },
      {
        id: 'bloqueados', title: 'Si no llegan',
        body: <p>Si tu equipo tiene bloqueados los avisos, ya no vuelve a preguntar: hay que permitirlos en sus ajustes. En <Where>Configuración › Avisos</Where> aparecen los pasos para tu equipo (en Mac con la app agregada al Dock: Matices › Configuración › Privacidad, y Configuración del Sistema › Notificaciones › Matices). Después vuelve a tocar <Btn>Activar avisos</Btn>. Funciona en Chrome, Edge y Safari actualizados (en iPhone, iOS 16.4 o más reciente).</p>,
      },
    ],
  },
}
