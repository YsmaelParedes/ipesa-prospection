import { PLANS, TRIAL_DAYS } from '@/lib/stores'
import { Btn, DocCards, DocLink, Note, PlanTag, Steps, Terms, Where, type DocContent } from '../_parts'

export const PRIMEROS_PASOS: Record<string, DocContent> = {
  'inicio-rapido': {
    lead: 'Crea tu cuenta, deja lista tu tienda y empieza a trabajar el mismo día. Toma unos diez minutos.',
    sections: [
      {
        id: 'requisitos', title: 'Qué necesitas',
        body: (
          <Terms items={[
            ['Una computadora o tableta.', 'Funciona en cualquier navegador actual: no hay nada que instalar.'],
            ['Tu celular.', 'Agrega Matices a la pantalla de inicio para usarla como app y recibir avisos.'],
            ['Tu lista de clientes, si la tienes.', 'De Excel la importas en un paso. Si no, empiezas desde cero.'],
          ]} />
        ),
      },
      {
        id: 'cuenta', title: '1. Crea tu cuenta',
        body: (
          <>
            <p>
              Entra a <b>matices.app</b> y toca <Btn>Crear cuenta gratis</Btn>. Escribe tu correo y una contraseña; te llega un enlace
              para confirmar tu correo. No pide tarjeta.
            </p>
            <p>Tu tienda empieza con {TRIAL_DAYS} días del plan Cubeta, con todo incluido. Al terminar eliges si lo activas o sigues gratis en Litro, sin perder nada.</p>
          </>
        ),
      },
      {
        id: 'tienda', title: '2. Configura tu tienda',
        body: (
          <>
            <p>Al entrar por primera vez, un asistente te pide tres cosas:</p>
            <Terms items={[
              ['Tu sucursal.', 'El nombre y la ubicación de tu tienda.'],
              ['Tu logo.', 'Sale arriba en todas las pantallas de tu equipo y en tus cotizaciones. Puedes saltarlo y subirlo después.'],
              ['Tu equipo.', 'Invita a tus vendedores con su correo. También lo puedes hacer después.'],
            ]} />
          </>
        ),
      },
      {
        id: 'clientes', title: '3. Pasa tus clientes',
        body: (
          <>
            <p>
              Si tienes tu lista de clientes en Excel, impórtala en <Where>Contactos › Importar</Where>: Matices reconoce las columnas y tú
              confirmas. Si no tienes lista, da de alta tus clientes con <Btn>Agregar</Btn> › <Btn>Contacto</Btn> conforme los vayas atendiendo.
            </p>
            <p>Paso a paso en <DocLink to="importar-contactos" />.</p>
          </>
        ),
      },
      {
        id: 'celular', title: '4. Llévala en tu celular',
        body: (
          <>
            <p>Matices funciona en el navegador, sin instalar nada. En el celular conviene agregarla a la pantalla de inicio para abrirla como app:</p>
            <Terms items={[
              ['iPhone:', <>en Safari toca <Btn>Compartir</Btn> › <Btn>Agregar a inicio</Btn>.</>],
              ['Android:', <>en Chrome toca el menú de tres puntos › <Btn>Agregar a la pantalla principal</Btn> o <Btn>Instalar app</Btn>.</>],
            ]} />
          </>
        ),
      },
      {
        id: 'avisos', title: '5. Activa tus avisos',
        body: (
          <>
            <p>
              En <Where>Configuración › Avisos</Where> toca <Btn>Activar avisos</Btn>. Te llega cada recordatorio a su hora y, a las 8:00,
              el resumen de tu día, aunque la app esté cerrada. Cada celular o computadora se activa por separado.
            </p>
            <Note kind="tip">En iPhone los avisos solo llegan con la app agregada a la pantalla de inicio: ábrela desde ese ícono y actívalos ahí.</Note>
          </>
        ),
      },
      {
        id: 'siguiente', title: 'Siguiente',
        body: <DocCards slugs={['conoce-la-app', 'guia-primer-dia', 'equipo', 'planes-y-pagos']} />,
      },
    ],
  },

  'conoce-la-app': {
    lead: 'Dónde está cada cosa: el menú, la barra de arriba, la pantalla de Inicio, el buscador y el botón para agregar lo que necesites.',
    sections: [
      {
        id: 'menu', title: 'El menú',
        body: (
          <>
            <p>En la computadora el menú está a la izquierda; en el celular, en la barra de abajo y en el botón de menú. Primero va lo que usas todo el tiempo y después los grupos:</p>
            <Terms items={[
              ['Inicio.', 'Tus números del mes y lo que toca hoy.'],
              ['Contactos.', 'Toda tu base de clientes, por etapa, y la ficha de cada uno.'],
              ['Oportunidades.', 'Tus clientes por etapa: contactados, cotizados, ganados y perdidos.'],
              ['Cotizaciones y Productos.', 'Lo que le mandas a tus clientes y tu catálogo.'],
              ['Sistema Comercial.', 'Hoy y Agenda: a quién contactar y tus recordatorios.'],
              ['Mensajes.', <>WhatsApp y Correo. <PlanTag /></>],
              ['Marketing.', <>Campañas y Plantillas. <PlanTag /></>],
              ['Tienda.', <>Reportes: cómo va el equipo hoy y en cualquier periodo. <PlanTag /></>],
            ]} />
            <p>Toca el título de un grupo para cerrarlo o abrirlo. En la computadora, <Btn>Esconder menú</Btn> (abajo) lo deja en puros íconos y te da más espacio.</p>
          </>
        ),
      },
      {
        id: 'barra', title: 'La barra de arriba',
        body: (
          <>
            <p>Está en todas las pantallas. De izquierda a derecha:</p>
            <Terms items={[
              ['Buscar cliente.', 'Encuentra a cualquiera de tu base.'],
              ['Observaciones.', <>Cuéntanos qué falla o qué te gustaría. Ver <DocLink to="observaciones" />.</>],
              ['Agregar.', 'Crea un contacto, un recordatorio, una cotización o un producto.'],
              ['Ayuda y Configuración.', 'Este centro de ayuda y los datos de tu tienda.'],
              ['La campana.', 'Tus recordatorios vencidos y los de hoy.'],
              ['Tu nombre.', 'Tu cuenta, el modo claro u oscuro, las novedades y Cerrar sesión. Si estás en varias tiendas, aquí cambias de una a otra.'],
            ]} />
            <p>En el celular, tu nombre, Observaciones, Configuración y Ayuda están al final del menú.</p>
          </>
        ),
      },
      {
        id: 'inicio', title: 'La pantalla de Inicio',
        body: (
          <>
            <p>Reúne cómo va el mes y lo que hay que atender hoy:</p>
            <Terms items={[
              ['Ventas, Cotizaciones, Llamadas efectivas y Contactos efectivos.', 'Lo del mes, comparado con los mismos días del mes pasado. Una llamada o un contacto es efectivo cuando hubo plática con el cliente; los contactos cuentan cualquier medio: llamada, WhatsApp, visita o correo.'],
              ['La gráfica por mes.', 'Toca una tarjeta para ver esa cifra mes por mes, y toca una columna (o usa las flechas de arriba) para ver los números de ese mes.'],
              ['Base de contactos.', 'Cuántos contactos tiene la tienda en cada segmento. Toca un segmento para ver su lista.'],
              ['Mi día.', <>A quién llamar, tus recordatorios y, si tienes WhatsApp, los chats sin leer. Toca <b>por llamar</b>, <b>en agenda</b> o <b>sin leer</b> para ver solo eso.</>],
            ]} />
            <p>El administrador ve los números de toda la tienda y puede elegir a una persona de su equipo; cada vendedor ve los suyos.</p>
            <p>Lo que dice «por llamar» es lo mismo que «Pendientes» en el Sistema Comercial: lo que ves en una pantalla cuadra con la otra.</p>
          </>
        ),
      },
      {
        id: 'nuevo', title: 'El botón Agregar',
        body: (
          <>
            <p>Es el <b>+</b> de la barra de arriba; en el celular, el botón rojo de abajo. Crea lo que necesites sin cambiarte de pantalla:</p>
            <Terms items={[
              ['Contacto:', 'un cliente nuevo en tu base.'],
              ['Recordatorio:', 'una llamada, visita o tarea con fecha y hora.'],
              ['Cotización:', 'hazla en Matices o sube una que ya hiciste.'],
              ['Producto:', 'agrégalo a tu catálogo (solo administradores).'],
            ]} />
          </>
        ),
      },
      {
        id: 'buscador', title: 'El buscador',
        body: <p>El buscador de arriba encuentra a cualquier cliente por nombre, teléfono o empresa. No importan los acentos: «jose» encuentra a «José». Primero salen los que empiezan con lo que escribes.</p>,
      },
      {
        id: 'como-funciona', title: '«¿Cómo funciona?»',
        body: <p>Las secciones con más pasos, como el Sistema Comercial, tienen un recorrido corto que sale la primera vez. Lo repites cuando quieras con el botón <Btn>¿Cómo funciona?</Btn> de arriba.</p>,
      },
    ],
  },

  equipo: {
    lead: `Cada persona entra con su propio usuario. En Cubeta tu tienda tiene hasta ${PLANS.cubeta.maxUsers} usuarios; en Litro, solo el administrador.`,
    sections: [
      {
        id: 'roles', title: 'Administrador y vendedor',
        body: (
          <>
            <p>Hay dos roles:</p>
            <Terms items={[
              ['Administrador.', 'Ve el trabajo de todo el equipo, configura la tienda, invita gente, importa, exporta y elimina contactos, y maneja Campañas y Plantillas.'],
              ['Vendedor.', 'Trabaja en el Sistema Comercial los clientes que tiene asignados, hace cotizaciones, lleva su agenda y atiende WhatsApp. Ve su propio avance en Reportes.'],
            ]} />
            <p>Los contactos son de toda la tienda. En el Sistema Comercial, quien registra la primera llamada, WhatsApp o visita a un prospecto se queda con él.</p>
          </>
        ),
      },
      {
        id: 'invitar', title: 'Invita a alguien',
        body: (
          <>
            <Steps items={[
              <>Ve a <Where>Configuración › Equipo</Where> y toca <Btn>Invitar</Btn>.</>,
              <>Escribe su correo, elige <Btn>Vendedor</Btn> o <Btn>Administrador</Btn> y toca <Btn>Crear invitación</Btn>.</>,
              <>Mándale el enlace por WhatsApp o cópialo. Por seguridad, el enlace solo se muestra en ese momento.</>,
              <>La persona crea su cuenta en Matices con ese mismo correo y abre el enlace para unirse a tu tienda.</>,
            ]} />
            <Note>El enlace vence en 7 días y solo sirve para ese correo. Si vence o se pierde, en <Where>Configuración › Equipo</Where> generas uno nuevo.</Note>
          </>
        ),
      },
      {
        id: 'baja', title: 'Cuando alguien deja de trabajar contigo',
        body: (
          <>
            <p>
              En <Where>Configuración › Equipo</Where> puedes <Btn>Desactivar</Btn> a una persona (la reactivas cuando quieras) o quitarla del equipo.
              Si tiene clientes a su nombre, eliges a quién pasan o los dejas sin asignar para que no se pierda ninguno.
            </p>
            <Note kind="info">El administrador que abrió la tienda no se puede quitar ni cambiar de rol.</Note>
          </>
        ),
      },
      {
        id: 'proteccion', title: 'Tu base, protegida',
        body: <p>Los vendedores no pueden exportar, importar ni eliminar contactos, ni copiar o imprimir la información; su pantalla lleva su nombre en marca de agua. Más en <DocLink to="tu-informacion" />.</p>,
      },
    ],
  },
}
