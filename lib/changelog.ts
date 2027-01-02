/**
 * Notas de versión ("Novedades"). No se abren solas: se consultan en
 * «Novedades», en el menú de tu nombre. La entrada más reciente va primero y
 * su número es la versión de la app (CURRENT_VERSION).
 *
 * Las leen TODAS las tiendas y todo su equipo. Solo va lo que el usuario
 * puede ver y usar, en sus palabras. Nunca: detalles de seguridad o de cómo
 * se protege algo, proveedores e infraestructura, base de datos, migraciones,
 * cifras o datos de una tienda en particular, ni nada de la operación de la
 * plataforma.
 *
 * Lo que solo existe en algunas tiendas lleva `module` (en la entrada o en el
 * renglón): WhatsApp, Campañas, Fórmulas o Correo; y 'cubeta' para lo demás que
 * solo trae ese plan (Reportes, equipo, metas por vendedor, invitaciones).
 * changelogFor() lo oculta a las tiendas que no lo tienen.
 *
 * Cuándo hay versión nueva: solo con un cambio grande para el usuario (una
 * función nueva, una pantalla que cambia o algo que ahora se hace de otra
 * forma). Los cambios pequeños (arreglos, espacios, colores, textos, ajustes)
 * se publican sin subir el número y sin nota en Novedades.
 *
 * El número es MAYOR.MENOR.0:
 *  · MAYOR: al llegar a la .100 se pasa a la siguiente (1.100 → 2.0), o antes si el dueño lo pide.
 *  · MENOR: cada versión nueva.
 *  · El tercero ya no se usa: era el de los cambios pequeños (hasta la 2.9.2).
 * Mantener package.json con el mismo número.
 */
import type { StoreModule } from './stores'

/**
 * Módulo de la tienda, Correo (que depende del plan y, mientras se prueba, de
 * la tienda) o 'cubeta': equipo y Reportes, que en Litro no existen.
 */
type ChangelogModule = StoreModule | 'mail' | 'cubeta'

type Item = string | { text: string; module: ChangelogModule }

export type ChangelogEntry = {
  version: string
  date: string
  title: string
  items: Item[]
  /** La entrada completa solo aplica a tiendas con este módulo. */
  module?: ChangelogModule
}

export type VisibleEntry = { version: string; date: string; title: string; items: string[] }

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.13.0',
    date: '1 de enero, 2027',
    title: 'Mándanos tus observaciones',
    items: [
      'Hay un botón nuevo, Observaciones, en la barra de arriba; en el celular está en el menú. Úsalo cuando algo falle o cuando tengas una idea para mejorar Matices.',
      'Con Capturar pantalla agregas una foto de lo que estás viendo, con un clic. También puedes subir o pegar hasta 3 fotos.',
      'Antes de mandar la foto puedes encerrar en rojo lo que falla y tapar los datos que no quieras mostrar.',
    ],
  },
  {
    version: '2.12.0',
    date: '28 de diciembre, 2026',
    title: 'Perder una cotización ya no es perder al cliente',
    items: [
      'Si le cotizaste varias veces, al registrar la venta eliges con cuál se quedó. Esa queda aceptada con su monto y las otras, rechazadas.',
      'Hay un resultado nuevo, Cotización perdida: se cierra la cotización y el cliente sigue contigo. Es lo que registra el botón Perdida; antes lo pasaba a No interesado.',
      'Cerrar seguimiento ya no te pregunta cómo terminó la cotización. Sigue abierta en Oportunidades y lo registras cuando lo sepas.',
      'En No interesado y Cotización perdida, la fecha para volver es opcional: elige Sin fecha si no quieres que te lo recordemos.',
      'Al marcar una cotización como rechazada dices si el cliente sigue interesado o ya no.',
      { text: 'En Reportes, una cotización rechazada ya no cuenta como vendida cuando el cliente se quedó con otra.', module: 'cubeta' },
    ],
  },
  {
    version: '2.11.0',
    date: '27 de diciembre, 2026',
    title: 'Modo oscuro nuevo',
    items: [
      'El modo oscuro ahora es negro con grises neutros y más contraste en los textos. El color queda para lo importante, como los estados de tus clientes y los botones principales.',
      'Lo que tienes elegido en el menú, los chats y las pestañas ya no sale en guinda: se ve en blanco sobre gris.',
      'Las gráficas de Inicio y Reportes se ven en blanco y gris.',
      'Las casillas marcadas en las listas vuelven a mostrar su palomita.',
    ],
  },
  {
    version: '2.10.0',
    date: '27 de diciembre, 2026',
    title: 'El sitio de Matices, nuevo',
    items: [
      'La portada del sitio ahora es un día completo en una tienda: llamas a un cliente, le cotizas, te compra por WhatsApp y ves esa misma venta en tu equipo. Se puede probar sin crear cuenta.',
      'También puedes calcular cuánto cotizas y se queda sin seguimiento, ver qué puede hacer un vendedor con tu base y saber cuánto sale Cubeta por persona.',
      'El menú del sitio quedó en cuatro opciones. Hay una página nueva, Equipo y permisos, y en la de WhatsApp ya puedes contestar un chat de ejemplo.',
    ],
  },
  {
    version: '2.9.2',
    date: '23 de diciembre, 2026',
    title: 'El botón de WhatsApp, siempre a la mano',
    items: [
      'En la ficha del cliente, en Contactos y en Hoy, el botón de WhatsApp abre el chat en tu app de WhatsApp aunque tu tienda no tenga WhatsApp conectado en Matices.',
    ],
  },
  {
    version: '2.9.1',
    date: '23 de diciembre, 2026',
    title: 'Avisos que se leen bien en el celular',
    items: [
      'Al guardar algo en el celular, el aviso de abajo ya usa el ancho de la pantalla y su palomita se ve completa. Antes salía angosto y en muchos renglones.',
    ],
  },
  {
    version: '2.9.0',
    date: '22 de diciembre, 2026',
    title: 'Tus Excel, listos para usarse',
    items: [
      'Todo lo que descargas en Excel tiene un diseño nuevo: columnas a su medida, filtros puestos, encabezados que no se pierden al bajar y un color por estado. También se imprime bien.',
      'Las fechas, los montos y los porcentajes ya se pueden ordenar, sumar y usar en tus fórmulas. En Cotizaciones y Oportunidades los totales van arriba y cambian con lo que filtras.',
      { text: 'El Excel de Reportes abre con un resumen: tus números contra el periodo anterior, las gráficas y qué tanto llevas de cada meta. En las demás hojas ves cada día, vendedor, zona, cotización y venta.', module: 'cubeta' },
      'El de Cotizaciones trae aparte cada producto cotizado y cuánto suma cada estado. El de Oportunidades, cuánto hay en cada avance.',
      'El de Contactos ahora lleva el avance de cada cliente, su responsable, lo que sigue y la última nota.',
      'El de Productos explica cómo editarlo y volver a subirlo, y te deja elegir el IVA y el tipo de una lista.',
      { text: 'El de una campaña dice cuántas personas la recibieron, la leyeron y respondieron, qué contestó cada quien y por qué no les llegó a los demás.', module: 'campaigns' },
      'Toda tu información, en Configuración › General, abre con un índice de lo que trae. Ese mismo archivo se puede volver a subir en Contactos y en Productos.',
    ],
  },
  {
    version: '2.8.1',
    date: '22 de diciembre, 2026',
    title: 'Los contactos efectivos, bien explicados',
    items: [
      { text: 'En Reportes, «De llamada a venta» ya no muestra un porcentaje que podía pasar de 100: ahora dice qué cuenta como contacto efectivo.', module: 'cubeta' },
    ],
  },
  {
    version: '2.8.0',
    date: '22 de diciembre, 2026',
    title: 'Todas las listas con el mismo orden',
    items: [
      'Cotizaciones, Productos y la Agenda ahora se ven como Contactos: pestañas con cuántos hay en cada una, buscador, filtros y tus botones siempre en el mismo lugar.',
      'Cotizaciones tiene una pestaña por estado (Borradores, Enviadas, Aceptadas, Rechazadas y Vencidas). Filtra por fecha, ordena por total o por las que vencen primero, y ve en la lista cuándo la abrió tu cliente.',
      'Productos muestra arriba tus categorías con más productos, y en cada renglón su SKU, sus existencias y sus precios.',
      'La Agenda separa Pendientes, Vencidos, Hoy, Próximos y Completados. Para agregar algo, escríbelo arriba, elige cuándo y listo.',
      { text: 'Campañas es una tabla con cuántas personas la recibieron, la leyeron y respondieron. En «Con pendientes» están las que tienen gente por recibirla.', module: 'campaigns' },
      { text: 'Plantillas tiene una pestaña por estado y te dice cuántas veces se envió, se leyó y se respondió cada una en los últimos 90 días.', module: 'campaigns' },
      { text: 'Reportes se abre por tema: Sistema Comercial, Cotizaciones, WhatsApp, Clientes y Productos. Las gráficas se ven desde ahí y, en Sistema Comercial, puedes ver un solo vendedor, zona o segmento.', module: 'cubeta' },
      'En Cotizaciones, los administradores tienen Exportar: baja en Excel justo las que están viendo.',
      'En el celular, el botón rojo ya no tapa Exportar al final de las listas.',
    ],
  },
  {
    version: '2.7.1',
    date: '21 de diciembre, 2026',
    title: 'Los totales y botones de abajo, siempre a la vista',
    items: [
      'En Oportunidades y Contactos, el recuadro Primeros pasos y el botón para volver arriba ya no tapan los totales ni el botón Exportar.',
    ],
  },
  {
    version: '2.7.0',
    date: '21 de diciembre, 2026',
    title: 'Oportunidades en tablero o en lista',
    items: [
      'Oportunidades muestra a tus clientes por etapa: Contactados, Cotización enviada, Ganadas y Perdidas, con lo que suma cada una.',
      'Elige verlas en Tablero o en Lista. Matices recuerda cómo las dejaste.',
      'Arriba hay vistas ya listas: las que llevan más de 7 días sin contacto, las Ganadas y las Perdidas de este mes, el mes pasado o este año.',
      'Busca por cliente, teléfono o folio, y filtra por zona o segmento.',
      'Toca una tarjeta para abrir la ficha del cliente. En la computadora, al pasar el mouse por una cotización puedes marcarla como Ganada o Perdida.',
      'En el celular ves una etapa a la vez, con el monto a la vista. El botón rojo ahora crea una cotización.',
      { text: 'Si eres administrador, ves las de todo el equipo, con quién lleva a cada cliente, y puedes quedarte solo con las tuyas.', module: 'cubeta' },
      { text: 'Descargar Excel está en el menú de tres puntos y baja justo lo que estás viendo.', module: 'cubeta' },
    ],
  },
  {
    version: '2.6.0',
    date: '21 de diciembre, 2026',
    title: 'Una sola ficha por cliente',
    items: [
      'Cada cliente tiene una sola ficha, la misma desde Contactos, Oportunidades, tu Agenda o el buscador. Al regresar vuelves a donde estabas.',
      'A la izquierda van sus datos y los botones para llamarle, escribirle, cotizarle o ponerte un recordatorio; al centro registras lo que hiciste; a la derecha están su oportunidad, sus cotizaciones, tus recordatorios y sus correos.',
      'Actividades junta todo lo que se ha registrado con ese cliente, por mes. Puedes buscar por palabra o ver solo llamadas, WhatsApp, correos o visitas.',
      'En el celular la ficha usa toda la pantalla, con pestañas, y Registrar actividad está siempre abajo.',
      'La Cartera ahora vive en Contactos: arriba de la lista están las vistas En cotización, Clientes, No contestan y Sin teléfono, con cuántos hay en cada una.',
      'En los filtros de Contactos, Avance también tiene Sin seguimiento: clientes que ya trabajaste y se quedaron sin fecha para volver.',
      { text: 'Contactos muestra quién lleva a cada cliente y puedes filtrar por responsable.', module: 'cubeta' },
    ],
  },
  {
    version: '2.5.0',
    date: '21 de diciembre, 2026',
    title: 'Menú y barra de arriba nuevos',
    items: [
      'Arriba, en todas las pantallas, tienes el buscador, Agregar, Ayuda, Configuración, la campana de tus recordatorios y tu nombre.',
      'Toca tu nombre para ver tu cuenta, cambiar entre claro y oscuro, leer las novedades o cerrar sesión. Si estás en varias tiendas, ahí cambias de una a otra.',
      'El menú se ve completo de un vistazo: primero Contactos, Oportunidades, Cotizaciones y Productos, y después los grupos. Toca el título de un grupo para cerrarlo.',
      'Agenda está ahora dentro de Sistema Comercial, junto a Hoy y Cartera.',
      { text: 'Campañas y Plantillas tienen su propio grupo: Marketing.', module: 'campaigns' },
      '«+ Nuevo» ahora se llama Agregar: es el + de la barra de arriba. En el celular sigue siendo el botón rojo de abajo.',
      'El título de cada pantalla y sus botones van en el mismo renglón, para que te quepa más.',
    ],
  },
  {
    version: '2.4.0',
    date: '21 de diciembre, 2026',
    title: 'Un Inicio nuevo: tus números mes por mes',
    items: [
      'El Inicio abre con tus ventas, cotizaciones, llamadas efectivas y contactos efectivos del mes, comparados con los mismos días del mes pasado.',
      'Toca cualquiera de esas cifras para verla en la gráfica, mes por mes hasta un año atrás, y toca un mes para ver sus números.',
      { text: 'Si eres administrador, elige a una persona de tu equipo para ver solo sus números.', module: 'cubeta' },
      'Tu base de contactos por segmento: cuántos hay en cada uno y cuántos nuevos este mes. Toca un segmento para abrir su lista.',
      '«Mi día» junta en una sola lista a quién llamar y tus recordatorios, con lo vencido primero.',
      { text: 'En «Mi día» también salen los chats de WhatsApp que están sin leer.', module: 'whatsapp' },
    ],
  },
  {
    version: '2.3.1',
    date: '18 de diciembre, 2026',
    title: 'La Agenda abre a tus clientes sin fallar',
    items: [
      'Al tocar un pendiente de la Agenda (también los vencidos) se abre la ficha del cliente para registrar el seguimiento, en lugar de la pantalla «Algo salió mal».',
    ],
  },
  {
    version: '2.3.0',
    date: '17 de diciembre, 2026',
    title: 'Correos con diseño nuevo',
    items: [
      'Los correos que te manda Matices tienen un diseño nuevo: más cortos, más claros y se ven bien en modo oscuro y en el celular.',
      'Las cotizaciones que mandas por correo desde Matices llevan el logo de tu tienda, si ya lo subiste en Configuración.',
    ],
  },
  {
    version: '2.2.1',
    date: '16 de diciembre, 2026',
    title: 'Vuelve a crear tu contraseña',
    items: [
      'Para entrar por primera vez después de esta actualización, toca «¿La olvidaste?» y crea tu contraseña. Tus clientes, cotizaciones y chats siguen igual.',
      { text: 'En Correo, vuelve a conectar tu cuenta una vez.', module: 'mail' },
      { text: 'Los avisos de correo nuevo llegan a la hora en punto, de 8 de la mañana a 8 de la noche.', module: 'mail' },
    ],
  },
  {
    version: '2.2.0',
    date: '15 de diciembre, 2026',
    title: 'Correo, para todas las tiendas con Cubeta',
    items: [
      { text: 'Correo ya viene en el plan Cubeta para todas las tiendas.', module: 'mail' },
      'En el sitio, la demostración de Contactos ya es como la de tu CRM: pestañas por teléfono, en qué va cada cliente y qué sigue.',
      'Nueva página de Correo, con una demostración de cómo se ve tu Gmail u Outlook dentro de Matices.',
    ],
  },
  {
    version: '2.1.0',
    date: '14 de diciembre, 2026',
    title: 'Contactos y Agenda, más a la mano',
    items: [
      'En Contactos cada renglón dice en qué va el cliente y cuál es su siguiente paso, en rojo si ya se venció. También puedes llamarle desde ahí, sin abrir su ficha.',
      { text: 'Si el contacto tiene WhatsApp, también puedes escribirle desde su renglón.', module: 'whatsapp' },
      'Las pestañas de arriba separan a los que tienen WhatsApp, los fijos, los que faltan por verificar y los que no tienen teléfono, con cuántos hay en cada una.',
      'Filtra tus contactos por avance (por ejemplo, Cotización o Cliente) y ordénalos por siguiente paso para ver primero lo vencido, o por nombre.',
      'En la Agenda, en la computadora, escribe el pendiente arriba, elige cuándo y listo: ya no hace falta abrir una ventana. Si es para un cliente, elígelo ahí mismo.',
      'La Agenda tiene calendario: los puntos marcan los días con pendientes. Toca un día para ver solo lo de esa fecha.',
      'Si marcas un recordatorio como listo sin querer, tócalo otra vez y regresa a tus pendientes.',
    ],
  },
  {
    version: '2.0.0',
    date: '14 de diciembre, 2026',
    title: 'El plan Litro, más claro',
    items: [
      'En Litro el menú muestra todas las secciones. Las que son de Cubeta llevan candado: entra a cualquiera para ver qué hace y cómo se ve.',
      'En el Inicio, en Oportunidades y en Cotizaciones ves directo todo lo de tu tienda, sin filtros de equipo que en Litro no usas.',
      'En Oportunidades del plan Litro también salen las cotizaciones abiertas de los vendedores que tenías en Cubeta, para que les des seguimiento.',
      'Si tu tienda pasa a Litro, tu equipo ve un aviso que le dice qué pasó y cómo volver a entrar, en lugar de un mensaje de falta de permiso.',
      'Novedades muestra solo lo que incluye tu plan.',
    ],
  },
  {
    version: '1.100.0',
    date: '14 de diciembre, 2026',
    title: 'Más espacio en la computadora',
    items: [
      'Esconde el menú con el botón que está a la izquierda del título: queda una tira con los íconos y sus números, y la pantalla gana espacio. Con el mismo botón regresa.',
      'Funciona en todas las secciones y se queda como lo dejes en esa computadora. Los grupos, como Sistema Comercial o Ventas, abren sus pantallas a un lado del ícono.',
      { text: 'Correo se puede abrir en su propia ventana con «Abrir en otra ventana»: agrándala, pásala a otro monitor y déjala a la mano mientras trabajas en otra sección.', module: 'mail' },
      { text: 'Lo que estés escribiendo se pasa a esa ventana, y vuelve contigo con «Regresar a Matices».', module: 'mail' },
    ],
  },
  {
    version: '1.99.2',
    date: '14 de diciembre, 2026',
    title: 'Todo cabe en laptops de 13"',
    items: [
      { text: 'En laptops de 13" ya no hay que deslizar la pantalla de lado: la tabla de Reportes › Desempeño entra completa y sus encabezados largos ocupan dos renglones.', module: 'cubeta' },
      'En Contactos, con la ventana más angosta o en tableta la tabla se acomoda sola: WhatsApp se marca con su logo y Canal y Registro, cuando no caben, siguen en la ficha.',
      'En Configuración, con la ventana angosta las secciones se ven completas en dos renglones, Tu cuenta y Tienda, sin deslizar.',
    ],
  },
  {
    version: '1.99.1',
    date: '14 de diciembre, 2026',
    title: 'Teléfonos fijos al agregar un contacto',
    items: [
      'Al agregar un contacto, el campo ahora se llama Teléfono y sirve para celulares y fijos. Los fijos también van a 10 dígitos, con lada.',
      'Ahí mismo marcas si es un celular con WhatsApp, un fijo o si no sabes.',
    ],
  },
  {
    version: '1.99.0',
    date: '14 de diciembre, 2026',
    title: 'Filtros de Contactos con varias opciones',
    items: [
      'En Contactos, cada filtro deja elegir varias opciones a la vez: por ejemplo, Zona con Puebla y Atlixco juntas. Se ven los contactos de cualquiera de las dos.',
      'Funciona igual en Segmento, Canal y Teléfono. «Todas las zonas» (o «Todos») quita lo elegido de ese filtro.',
      'Exportar a Excel respeta lo que elegiste.',
    ],
  },
  {
    version: '1.98.0',
    date: '14 de diciembre, 2026',
    title: 'Cotizaciones desde tu correo',
    module: 'mail',
    items: [
      'Las cotizaciones que mandas por correo salen de tu Gmail u Outlook conectado en Correo, con el PDF adjunto. Quedan en tus Enviados y, si el cliente responde, lo ves en Correo.',
      'Si tienes firma en Correo, el mensaje de la cotización cierra con ella.',
      'Para enviar cotizaciones por correo hay que conectar tu Gmail u Outlook en Correo; la ventana de enviar te lleva a conectarlo. Mientras, puedes mandarlas por WhatsApp o con el enlace.',
    ],
  },
  {
    version: '1.97.1',
    date: '13 de diciembre, 2026',
    title: 'Cómo terminó lo cotizado, al detalle',
    module: 'cubeta',
    items: [
      'En Reportes, «Ver reporte» de «Cotizado» y de «Cómo terminó lo cotizado» abre directo la lista de cotizaciones del periodo, ya no el reporte general.',
      'Arriba de la lista eliges ver solo lo que se vendió, lo que sigue abierto o lo que no se vendió, con cuánto suma cada uno.',
    ],
  },
  {
    version: '1.97.0',
    date: '13 de diciembre, 2026',
    title: 'Correo desde Comercial',
    module: 'mail',
    items: [
      'En el Sistema Comercial, el botón Correo abre la ventana para escribir de Correo, con el cliente y el asunto ya puestos. Ya no te manda a Gmail, Outlook ni a otra app.',
      'Si todavía no conectas tu Gmail u Outlook, el botón te lleva a conectarlo.',
      'Después de enviarlo, registras el correo en la ficha como siempre.',
    ],
  },
  {
    version: '1.96.0',
    date: '13 de diciembre, 2026',
    title: 'Hoy abre en Nuevos',
    items: [
      'Al entrar a Comercial › Hoy ves primero Nuevos, los prospectos que nadie ha contactado. Pendientes sigue a un toque, en la misma línea.',
      'Si ya no quedan prospectos nuevos y tienes pendientes, un botón te lleva directo a ellos.',
    ],
  },
  {
    version: '1.95.0',
    date: '13 de diciembre, 2026',
    title: 'Campañas: nadie se queda fuera',
    module: 'campaigns',
    items: [
      'Quien te escribió en las últimas 24 horas recibe la campaña hoy, aunque ya hayas llegado al límite de Meta del día.',
      'Si Meta pide esperar con alguien o se llega al límite a mitad del envío, esas personas quedan pendientes para mandarles después, en lugar de perderse.',
      'Al terminar un envío ves aparte a quienes se omitieron; ya no se cuentan como no enviados.',
      'El inicio de Campañas muestra todas las campañas con personas pendientes, no solo la última.',
      'Si la ventana se cierra a mitad del envío, quienes faltaban quedan pendientes en el inicio de Campañas para continuar después.',
      'Una campaña enviada desde Contactos a tres segmentos se llama con los tres, igual que en Campañas: «Ferreterías, Pintores y Hogar».',
    ],
  },
  {
    version: '1.94.0',
    date: '13 de diciembre, 2026',
    title: 'Contactos en Excel: más completos y fáciles de volver a subir',
    items: [
      'La copia completa de tus datos ahora incluye la zona y el tipo de línea de cada contacto.',
      'Al volver a subir un Excel que descargaste de Matices, cada columna se reconoce sola: «Tipo de línea» ya no se toma como Segmento.',
      'Puedes importar contactos aunque los encabezados no estén en la primera fila del archivo.',
      'Los teléfonos salen igual en todas las descargas: a 10 dígitos.',
    ],
  },
  {
    version: '1.93.0',
    date: '13 de diciembre, 2026',
    title: 'Comercial: las cotizaciones abiertas cuentan igual en todas partes',
    items: [
      'Oportunidades ahora incluye a los clientes que pidieron otra cotización y todavía no compran, y en Hoy ves el monto de esa cotización.',
      'Si editas una cotización que ya enviaste, Oportunidades y Reportes toman el total nuevo.',
      'Al registrar una venta, aunque no anotes el monto, la cotización de ese cliente queda cerrada.',
      'Un contacto sin teléfono cuyo seguimiento ya toca aparece solo en Pendientes, ya no también en Para visita.',
      { text: 'En Reportes › Mi avance ya no cuentan las cotizaciones vencidas, igual que en Cotizaciones.', module: 'cubeta' },
      { text: 'En el Inicio, la gráfica por persona se llama «Actividades por persona» y ya no junta a dos personas con el mismo nombre; en sus resultados, «Interés» cuenta como Contactado, igual que en Equipo hoy.', module: 'cubeta' },
    ],
  },
  {
    version: '1.92.0',
    date: '13 de diciembre, 2026',
    title: 'Cotizaciones: cada producto con su IVA',
    items: [
      'Cada producto de tu catálogo se cotiza con su propio IVA: un producto exento o con IVA del 8 % sale a su precio de lista aunque la cotización lleve IVA del 16 %.',
      'Si una cotización tiene productos con distinto IVA, la hoja y el PDF muestran el IVA de cada tasa por separado.',
      'Lo que escribes a mano lleva el IVA que eliges para la cotización, y una cotización sin IVA sigue sin cobrarlo.',
    ],
  },
  {
    version: '1.91.1',
    date: '13 de diciembre, 2026',
    title: 'Reportes: los clientes se abren sin salir',
    module: 'cubeta',
    items: [
      'En Reportes › Desempeño, al tocar un cliente en «Cotizado» o «Vendido», su ficha se abre encima del reporte. Al cerrarla sigues donde estabas, con la lista abierta.',
      'Si desde la ficha abres una cotización o el contacto, con el botón Atrás regresas al reporte tal como lo dejaste.',
    ],
  },
  {
    version: '1.91.0',
    date: '12 de diciembre, 2026',
    title: 'Comercial: cada cliente con su propia página',
    items: [
      'Al abrir un cliente desde el buscador, la Agenda, Cartera u Oportunidades, ya no se abre en un panel angosto: se ve en su propia página y aprovecha toda la pantalla. Arriba van sus datos y el próximo seguimiento; abajo, Registrar actividad a lo ancho y, a un lado, el historial y las cotizaciones.',
      'Al registrar, los resultados van en tres columnas, la nota y la fecha lado a lado, y Guardar a la derecha.',
      'Con «← Hoy» (o Cartera, u Oportunidades) o con el botón Atrás regresas a la lista tal como la dejaste. En Hoy en computadora, la ficha sigue a un lado de tu lista.',
    ],
  },
  {
    version: '1.90.0',
    date: '12 de diciembre, 2026',
    title: 'Aviso de cotización ya registrada',
    items: [
      'En el Sistema Comercial, si registras una «Cotización enviada» y ese cliente ya tiene una con el mismo monto en los últimos 7 días (por ejemplo, la que se registra sola al enviarla desde Cotizaciones), Matices te avisa antes de guardar.',
      'Puedes registrar solo la llamada, el WhatsApp o la visita, sin monto, o registrarla otra vez si de verdad es otra cotización. Así lo cotizado en Reportes no se cuenta dos veces.',
    ],
  },
  {
    version: '1.89.1',
    date: '12 de diciembre, 2026',
    title: 'Contactos se lee bien en tableta',
    items: [
      'En tableta o con la ventana angosta, la lista de Contactos ya no aprieta el nombre del cliente: se lee completo. Si no caben todas las columnas, desliza la lista de lado.',
      'En ese tamaño la columna Registro se oculta, igual que en laptops. La fecha sigue en la página del contacto, en «Cliente desde».',
    ],
  },
  {
    version: '1.89.0',
    date: '12 de diciembre, 2026',
    title: 'Cada contacto con su propia página',
    items: [
      'Al abrir un contacto ya no sale un panel a un lado: se abre su página, que usa toda la pantalla y te deja ver todo sin tener que bajar.',
      'Arriba están su nombre y los botones para Llamar, escribirle, Cotizar y Dar seguimiento.',
      'Abajo, en columnas: sus datos (con «¿Tiene WhatsApp?»), su Sistema Comercial con la última nota y sus cotizaciones.',
      { text: 'Su conversación de WhatsApp ocupa su propia columna, con más mensajes a la vista.', module: 'whatsapp' },
      'Con «Contactos» arriba o con el botón Atrás regresas a la lista donde ibas, con la misma búsqueda y filtros.',
    ],
  },
  {
    version: '1.88.1',
    date: '8 de diciembre, 2026',
    title: 'Correo, más a la mano',
    module: 'mail',
    items: [
      'Correo ahora aparece en el menú arriba de WhatsApp.',
    ],
  },
  {
    version: '1.88.0',
    date: '8 de diciembre, 2026',
    title: 'Correo: tu Gmail u Outlook dentro de Matices',
    module: 'mail',
    items: [
      'Nueva sección Correo: conecta tu Gmail o tu Outlook y lee, responde y reenvía sin salir de Matices. Cada quien conecta su propia cuenta y nadie más del equipo la ve.',
      'Si conectas Gmail, la pantalla se ve como Gmail: Recibidos con Principal, Promociones, Social y Notificaciones, estrellas, etiquetas y la ventana de Redactar abajo a la derecha. Si conectas Outlook, se ve como Outlook: Prioritarios y Otros, carpetas, categorías, marcas y el panel de lectura.',
      'Lo que estás escribiendo sigue abierto aunque te cambies de sección, se guarda solo como borrador y puedes adjuntar archivos. Al enviar tienes unos segundos para deshacerlo.',
      'Programa un correo para que salga más tarde y pospón una conversación para que vuelva a Recibidos cuando la necesites.',
      'Búsqueda avanzada por remitente, destinatario, asunto, fechas y adjuntos, y el filtro «Solo de mis Contactos».',
      'Cuando quien te escribe está en tus Contactos lo ves al momento, abres su ficha y, desde el mismo correo, le haces una cotización o un recordatorio en Agenda.',
      'En la ficha de cada contacto aparecen sus últimos correos contigo, y el botón Correo del Sistema Comercial puede escribir desde Matices.',
      'En Configuración de Correo: firma, tiempo para deshacer el envío, pestañas, respuesta automática para vacaciones, combinaciones de teclas y avisos de correo nuevo en tus dispositivos.',
    ],
  },
  {
    version: '1.87.1',
    date: '7 de diciembre, 2026',
    title: 'Avisos bloqueados y menú de Correo más claro',
    items: [
      'Si tu equipo bloqueó los avisos, Configuración › Avisos te dice paso a paso dónde permitirlos según tu equipo: Mac con la app en el Dock, Safari, Chrome, iPhone o Android.',
      'Si tocas «Activar avisos» y siguen bloqueados, ahora te lo dice en pantalla. Cuando vuelves después de permitirlos, se nota solo y ya puedes activarlos.',
      'En la computadora, el menú del botón Correo es más claro: Gmail, Hotmail u Outlook.com y Outlook de empresa se abren en el navegador, y «App de correo» abre la que tu computadora tenga como predeterminada (en Mac suele ser Mail). Ahí mismo te dice cómo cambiarla a Outlook.',
    ],
  },
  {
    version: '1.87.0',
    date: '3 de diciembre, 2026',
    title: 'Fórmulas como en el abanico',
    module: 'formulas',
    items: [
      'Los colores se ven por tarjetas, como en el abanico: cada tarjeta (por ejemplo N185) muestra sus tonos juntos, del más claro al más oscuro. Toca un tono para ver su fórmula.',
      'Al buscar aparecen las tarjetas que tienen ese color, y los demás tonos de la tarjeta se ven más tenues para que no pierdas la referencia.',
      'La ficha del color muestra la base en grande, cuánto pesa cada colorante en la fórmula y un botón para copiar la fórmula y mandarla por WhatsApp o pegarla donde la necesites.',
      'El catálogo se elige en un solo selector arriba, junto al buscador.',
    ],
  },
  {
    version: '1.86.0',
    date: '3 de diciembre, 2026',
    title: 'Fórmulas de Vini+ con el abanico INFINITE 2000',
    module: 'formulas',
    items: [
      'En Fórmulas hay un catálogo nuevo: Vini+ con los 1,278 colores del abanico INFINITE 2000, cada uno con su muestra de color. Cámbiate de catálogo con el selector de arriba.',
    ],
  },
  {
    version: '1.85.1',
    date: '3 de diciembre, 2026',
    title: 'WhatsApp en Configuración, más corto',
    module: 'cubeta',
    items: [
      'En Configuración › WhatsApp, conectar el número de tu tienda ahora cabe en una sola tarjeta: eliges si ya usas WhatsApp Business, ves los tres pasos y conectas.',
    ],
  },
  {
    version: '1.85.0',
    date: '3 de diciembre, 2026',
    title: 'Primeros pasos, abajo a la derecha',
    items: [
      'Un recuadro de «Primeros pasos» te acompaña abajo a la derecha con lo principal para empezar: agregar tus clientes, registrar tu primera llamada, hacer tu primera cotización y más.',
      'Cada paso se palomea solo cuando lo haces. Puedes minimizarlo y desaparece al terminar todos.',
      { text: 'Los vendedores tienen sus propios pasos: llamar, programar un recordatorio y cotizar.', module: 'cubeta' },
    ],
  },
  {
    version: '1.84.2',
    date: '2 de diciembre, 2026',
    title: 'La página de pago, siempre en español',
    items: [
      'Al contratar o cambiar de plan, la página de pago se muestra en español aunque tu navegador esté en otro idioma. El impuesto aparece como «IVA» y ya viene incluido en el precio.',
    ],
  },
  {
    version: '1.84.1',
    date: '1 de diciembre, 2026',
    title: 'El avance de tus clientes ya no baja solo',
    items: [
      'Un Cliente sigue siendo Cliente aunque le vuelvas a llamar o le mandes otra cotización. Antes, registrar «Contactado» o «Cotización enviada» lo regresaba de avance. Solo «No interesado» y «Número incorrecto» lo mueven hacia atrás.',
      'Al borrar la última actividad de un cliente, una plática ya no lo saca de Cotización: su cotización sigue abierta.',
      'La fecha para volver a contactar siempre es hoy o después.',
    ],
  },
  {
    version: '1.84.0',
    date: '1 de diciembre, 2026',
    title: 'Verificación en dos pasos',
    items: [
      'Protege tu cuenta: además de tu contraseña, al entrar escribes un código de 6 números de una app de autenticación en tu celular, como Google Authenticator o Microsoft Authenticator. Te la recomendamos para todo tu equipo.',
      'Actívala al iniciar sesión o en Configuración › Seguridad: escaneas un código QR con la app y listo.',
      { text: '¿Alguien perdió o cambió de celular? Un administrador la restablece en Configuración › Equipo.', module: 'cubeta' },
    ],
  },
  {
    version: '1.83.0',
    date: '1 de diciembre, 2026',
    title: 'La app se mantiene al día sola',
    items: [
      'Si dejas la app abierta o instalada en tu celular, ya no se queda en una versión vieja: al publicarse una nueva, se actualiza sola la siguiente vez que cambias de pantalla.',
      'Mientras tanto verás arriba «Hay una versión nueva» con el botón Actualizar. Nunca se recarga a media captura.',
    ],
  },
  {
    version: '1.82.0',
    date: '1 de diciembre, 2026',
    title: 'Cotizaciones que no se quedan abiertas',
    items: [
      'Registrar «Contactado» con un cliente que ya tiene cotización ya no lo regresa a Contactado: sigue en Cotización y en tus Oportunidades hasta que se vende o se pierde.',
      'Al cerrar el seguimiento de un cliente con una cotización sin resultado, te pregunta cómo terminó. Así deja de salir «Abierta» en Reportes › Desempeño.',
      'Si ya cerraste el seguimiento y su cotización sigue abierta, la ficha muestra «¿Cómo terminó?» para cerrarla.',
    ],
  },
  {
    version: '1.81.1',
    date: '1 de diciembre, 2026',
    title: 'Cerrar seguimiento',
    items: [
      'En computadora, «Cerrar seguimiento» ya se ve al momento: el cliente sale de Pendientes y su ficha dice «Sin próximo seguimiento». Antes la ficha seguía igual y parecía que no se había cerrado.',
    ],
  },
  {
    version: '1.81.0',
    date: '30 de noviembre, 2026',
    title: 'Campañas por zona',
    module: 'campaigns',
    items: [
      'Al hacer una campaña ya puedes elegir a quién se la mandas por zona, segmento, etapa, vendedor y canal. Por ejemplo, solo las ferreterías de Angelópolis y Cholula.',
      'Cada filtro muestra cuántas personas hay en cada opción, y arriba ves cuántas quedan con todo lo que elegiste.',
      'Con «Ver y quitar personas» quitas a alguien de la lista antes de seguir.',
    ],
  },
  {
    version: '1.80.0',
    date: '30 de noviembre, 2026',
    title: 'Hoy: más espacio para registrar',
    items: [
      'En la computadora, la lista de Hoy es más angosta y la ficha del cliente más amplia: registras a la izquierda y ves sus datos, su historial y sus cotizaciones a la derecha.',
      'Las pestañas Pendientes, Nuevos y Para visita y tus metas del día van en una sola línea; el buscador y los filtros, dentro de la lista.',
      'Llamar, WhatsApp y Correo están junto al nombre del cliente y solo contactan. El tipo de actividad se elige aparte, en el registro (al usar uno de esos botones queda elegido).',
      'Cada resultado dice qué pasa al guardar, y «Guardar y seguir con…» te lleva al siguiente cliente de la lista.',
      'Los clientes que registras se quedan en gris arriba de la lista, con «Hecho», para ver lo que llevas.',
    ],
  },
  {
    version: '1.79.1',
    date: '29 de noviembre, 2026',
    title: 'Ventana Cotizar',
    items: [
      'La ventana «Cotizar» que abres desde la ficha del Sistema Comercial ya se ve completa, encima de todo. En tablet quedaba cortada detrás de la lista.',
    ],
  },
  {
    version: '1.79.0',
    date: '29 de noviembre, 2026',
    title: 'Reportes por tema',
    module: 'cubeta',
    items: [
      'Reportes ahora es una sola sección en el menú. Al entrar ves todos tus números por tema: Sistema Comercial, Cotizaciones, WhatsApp, Clientes y Productos, cada uno en su tarjeta.',
      'El periodo de arriba (hoy, esta semana, este mes, mes pasado o este año) cambia todas las tarjetas a la vez.',
      'Cada tarjeta tiene «Ver reporte» para abrir el detalle: Desempeño, Equipo hoy o Mi avance, o la sección donde está la información.',
      'Dentro de un reporte, «Reportes» te regresa a la portada con el mismo periodo.',
      'En Desempeño, arriba quedan solo tres botones: por día, semana o mes; el periodo, y «Agrupado por». «Filtrar» abre lo demás: vendedor, zona, segmento y comparar con el periodo anterior.',
      'La tabla de Desempeño cambia según «Agrupado por» (vendedor, fecha, zona o segmento) y muestra el total arriba. Los vendedores también la ven, con lo suyo.',
    ],
  },
  {
    version: '1.78.1',
    date: '29 de noviembre, 2026',
    title: 'Plantillas y campañas',
    module: 'whatsapp',
    items: [
      'Ya se pueden enviar plantillas nuevas a revisión: antes salía «No se pudo enviar la plantilla a revisión».',
      'Si una campaña llega al límite de mensajes del día, lo que falta se guarda bien para mandarse después.',
    ],
  },
  {
    version: '1.78.0',
    date: '29 de noviembre, 2026',
    title: 'Modo oscuro en el sitio',
    items: [
      'El sitio de Matices, el inicio de sesión y el registro también tienen modo oscuro: siguen lo que elegiste en el CRM o, si no elegiste, a tu celular o computadora.',
      'En el sitio, el botón de la luna o el sol (arriba, junto a «Iniciar sesión») cambia entre claro y oscuro. En el celular está al final del menú.',
      'Las cotizaciones que compartes con tus clientes se ven siempre en claro.',
    ],
  },
  {
    version: '1.77.0',
    date: '29 de noviembre, 2026',
    title: 'Modo oscuro',
    items: [
      'Matices ya tiene modo oscuro. Abajo a la izquierda, junto a tu nombre, elige Automático (como tu celular o computadora), Claro u Oscuro.',
      'Se guarda en cada equipo: puedes tener la computadora en claro y el celular en oscuro.',
      'Los PDF de cotizaciones se siguen viendo en claro, como los recibe tu cliente.',
    ],
  },
  {
    version: '1.76.0',
    date: '28 de noviembre, 2026',
    title: 'Centro de ayuda',
    items: [
      'El botón Ayuda del menú abre el nuevo Centro de ayuda, en otra pestaña: guías paso a paso y cómo funciona cada sección (Sistema Comercial, Cotizaciones, Contactos, WhatsApp, Reportes y tu plan).',
      'Si no encuentras lo que buscas, desde ahí nos escribes con el formulario de Contacto. Con tu sesión abierta, sabemos de qué tienda nos escribes sin que lo pongas.',
    ],
  },
  {
    version: '1.75.1',
    date: '28 de noviembre, 2026',
    title: 'Ventana de avisos más simple',
    module: 'whatsapp',
    items: [
      'La ventana de avisos de Meta ya no tiene el botón «Ahora no»: se cierra con la X.',
    ],
  },
  {
    version: '1.75.0',
    date: '28 de noviembre, 2026',
    title: 'Avisos de Meta en una ventana',
    module: 'whatsapp',
    items: [
      'Al entrar a WhatsApp para conectarlo, las reglas de Meta salen en una ventana, ordenadas por cuándo importan. Las lees, marcas «Leí y entiendo estos avisos» y después eliges cómo conectar.',
      'La sección para conectar es más corta. Puedes volver a leer los avisos cuando quieras desde ahí mismo.',
    ],
  },
  {
    version: '1.74.0',
    date: '28 de noviembre, 2026',
    title: 'Campañas en el plan Cubeta',
    module: 'campaigns',
    items: [
      'Campañas ahora viene incluida en el plan Cubeta: con tu WhatsApp conectado, en WhatsApp › Campañas mandas promociones a tus grupos de clientes en 3 pasos y ves quién leyó y quién respondió.',
      'También está en los 14 días de prueba de Cubeta.',
    ],
  },
  {
    version: '1.73.0',
    date: '26 de noviembre, 2026',
    title: 'Campañas juntas en la lista',
    module: 'campaigns',
    items: [
      'Si mandas la misma plantilla el mismo día a varios grupos, en Campañas se ve como una sola campaña con los números sumados, en lugar de un renglón por grupo.',
      'Al abrirla ves los resultados de todos juntos o de cada grupo por separado.',
      'El aviso de arriba ahora dice el motivo real cuando WhatsApp limita tu número (por ejemplo, mientras aprueba su nombre visible).',
    ],
  },
  {
    version: '1.72.0',
    date: '26 de noviembre, 2026',
    title: 'Reglas de Meta para tu WhatsApp',
    module: 'whatsapp',
    items: [
      'Antes de conectar tu WhatsApp verás las reglas de Meta que conviene conocer (sitio web real, nombre igual al de tu registro, desconexiones, países sin servicio y el riesgo de usar el celular y la plataforma a la vez) y confirmas que las leíste.',
      'En Configuración › WhatsApp, con tu número conectado, siempre tienes esas reglas a la mano.',
    ],
  },
  {
    version: '1.71.1',
    date: '26 de noviembre, 2026',
    title: 'Plantillas pausadas',
    module: 'whatsapp',
    items: [
      'Una plantilla pausada ya no muestra «Editar»: WhatsApp solo deja editar las aprobadas y las rechazadas. Puedes duplicarla y mandar la copia a revisión.',
    ],
  },
  {
    version: '1.71.0',
    date: '26 de noviembre, 2026',
    title: 'Plantillas de WhatsApp desde Matices',
    module: 'whatsapp',
    items: [
      'Nueva sección WhatsApp › Plantillas: crea tus plantillas sin salir de Matices y ve si WhatsApp ya las aprobó, las está revisando o las rechazó.',
      'Empieza en blanco o con un modelo de promoción o de aviso pensado para tiendas de pintura.',
      'El editor muestra cómo le llega a tu cliente mientras escribes: encabezado con título o foto, mensaje con negrita, cursiva y tachado, el nombre de cada cliente, datos que cambian, pie y botones para responder, abrir tu sitio web o llamarte.',
      '«Antes de enviar» te avisa lo que WhatsApp rechazaría, para corregirlo antes de mandarla a revisión.',
      'Si WhatsApp rechaza una plantilla, te dice por qué y la corriges ahí mismo. También puedes duplicarlas o eliminarlas.',
      { text: 'En Campañas, las plantillas hechas en Matices ponen solas el nombre de cada cliente y la foto que elegiste. Desde el paso 2 puedes crear una nueva.', module: 'campaigns' },
    ],
  },
  {
    version: '1.70.0',
    date: '25 de noviembre, 2026',
    title: 'Campañas en 3 pasos',
    module: 'campaigns',
    items: [
      'Nueva campaña en 3 pasos: a quién, qué plantilla y enviar. Nada sale hasta que lo confirmas.',
      'Puedes elegir varios grupos a la vez, todos tus clientes o buscar personas para agregar o quitar.',
      'Cada plantilla se ve tal como le llega a tu cliente, y los datos que cambian se escriben dentro del mismo mensaje.',
      'Si eliges a más personas de las que WhatsApp deja escribir en un día, salen las que caben y las demás te esperan en Campañas para enviarlas después con un toque.',
      'Al abrir una campaña ves cuántas se enviaron, leyeron y respondieron, quién está en cada caso y qué te contestaron. Si la mandaste a varios grupos, puedes ver cada uno por separado.',
      'Lo que no llegó por un límite temporal de WhatsApp se puede reintentar desde ahí mismo.',
      'Los resultados ahora están dentro de Campañas: el menú de WhatsApp queda con Conversaciones y Campañas.',
    ],
  },
  {
    version: '1.69.1',
    date: '23 de noviembre, 2026',
    title: 'Menú sin recuadro rojo',
    items: [
      'Al hacer clic en una opción del menú ya no queda un recuadro rojo alrededor.',
      'Si te mueves con la tecla Tab, el recuadro queda dentro de la opción y no tapa a las demás.',
    ],
  },
  {
    version: '1.69.0',
    date: '23 de noviembre, 2026',
    title: 'Menú más ordenado y compacto',
    items: [
      'El menú tiene un nuevo orden: Inicio, Agenda y Contactos arriba; después WhatsApp, Sistema Comercial, Ventas y Reportes.',
      { text: 'Fórmulas está al final, sin grupo: se abre con un clic.', module: 'formulas' },
      'En la computadora el menú es más angosto y compacto: cabe más en la pantalla y queda más espacio para trabajar.',
      'Al abrir un grupo, su submenú se despliega con una animación.',
    ],
  },
  {
    version: '1.68.0',
    date: '23 de noviembre, 2026',
    title: 'Menú por grupos',
    items: [
      'El menú se agrupa: toca un grupo para ver sus pantallas. El grupo donde estás se abre solo y los demás se quedan como los dejes.',
      'Hoy, Cartera y Oportunidades se eligen desde el menú, dentro de Sistema Comercial. Hoy muestra cuántos pendientes tienes desde cualquier pantalla.',
      'Cotizaciones y Productos están juntos en Ventas.',
      { text: 'Los reportes se eligen desde el menú. Al pasar de uno a otro se conservan tus filtros.', module: 'cubeta' },
      { text: '«Campañas de Mkt» ahora se llama «Campañas» y está en WhatsApp, junto con Conversaciones y Resultados.', module: 'campaigns' },
      'En el celular todo sigue igual: las pestañas arriba y la barra de abajo. El botón del menú tiene los mismos grupos.',
    ],
  },
  {
    version: '1.67.0',
    date: '22 de noviembre, 2026',
    title: 'Reportes',
    module: 'cubeta',
    items: [
      'Nueva sección Reportes en el menú, con gráficas, filtros y descarga a Excel. Actividad diaria y Acumulado se mudaron ahí y el Sistema Comercial se queda con Hoy, Cartera y Oportunidades.',
      'Equipo hoy: cada vendedor contra su meta del día, cómo les fue y el detalle por vendedor. Aquí se editan las metas.',
      'Desempeño: elige hoy, la semana, el mes, el mes pasado, el año o tus propias fechas, y compáralo con el periodo anterior. Ve lo vendido día por día, los contactos registrados, la meta de cada vendedor y lo vendido por zona y segmento.',
      'Filtra por vendedor, zona y segmento. Los filtros quedan en el enlace: si lo compartes, el reporte se abre igual.',
      'Los vendedores también tienen Reportes: «Mi avance» con su meta de hoy, lo que llevan en el periodo y sus cotizaciones abiertas, y Desempeño solo con lo suyo.',
    ],
  },
  {
    version: '1.66.1',
    date: '22 de noviembre, 2026',
    title: 'Recorrido más corto',
    items: [
      'El recorrido del Sistema Comercial ahora es de 5 pasos: lo general para empezar a trabajar.',
    ],
  },
  {
    version: '1.66.0',
    date: '22 de noviembre, 2026',
    title: 'Productos: tu catálogo con sus listas de precios',
    items: [
      'Nueva sección Productos en el menú: tu catálogo con existencias, categoría, marca y el precio de cada lista (Público, Tarjeta, Mayoreo…). Búscalo por nombre, SKU o código de barras.',
      'Los administradores importan el Excel de su punto de venta o uno propio: Matices reconoce las columnas y cada columna de precio se vuelve una lista. Al volver a importar se actualiza lo que ya tenías, sin duplicar ni borrar nada.',
      'Cada producto tiene su ficha con sus precios. Los administradores ven además el costo, el margen y la ganancia, y pueden agregar, editar y descargar los productos en Excel.',
      'Al hacer una cotización, escribe el nombre o el SKU y elige el producto: se llena con su unidad y su precio sin IVA. Arriba eliges la lista de precios; si la cambias, se actualizan los productos del catálogo.',
      'El plan Litro incluye hasta 200 productos; Cubeta, sin límite.',
    ],
  },
  {
    version: '1.65.0',
    date: '21 de noviembre, 2026',
    title: 'Campañas de Mkt y teléfonos fijos',
    items: [
      { text: '«Campañas de Mkt» tiene su lugar en el menú, con Campañas y Resultados. WhatsApp se queda con la Bandeja.', module: 'campaigns' },
      { text: 'Descarga en Excel los resultados de una campaña, o los de todas las del periodo con un resumen y cada destinatario.', module: 'campaigns' },
      'Al guardar un contacto, Matices reconoce si su teléfono es fijo con el plan de numeración oficial y lo marca «Fijo» para llamarle. Si ya habló por WhatsApp, se queda como WhatsApp.',
      { text: 'Los teléfonos fijos no entran a las campañas.', module: 'campaigns' },
      { text: 'La Bandeja ya no muestra los chats de números sin WhatsApp a los que solo se les intentó mandar algo. Aparecen si buscas el número y vuelven si esa persona te escribe.', module: 'whatsapp' },
    ],
  },
  {
    version: '1.64.0',
    date: '21 de noviembre, 2026',
    title: 'Sube tus cotizaciones',
    items: [
      '«Cotizar» pregunta primero: hacer la cotización en Matices o subir una que ya hiciste en otro sistema o a mano.',
      'Sube el PDF o la foto de una cotización (hasta 10 MB) con su total. Queda en Cotizaciones como «Subida», cuenta como enviada y te recordamos darle seguimiento en 2 días.',
      'Una cotización subida se reenvía por WhatsApp, correo o enlace con su archivo, y se marca como aceptada o rechazada igual que las demás.',
      'Al registrar «Cotización enviada» en Comercial puedes adjuntar el PDF o la foto.',
      'Una cotización nueva en Matices se guarda, y toma su folio, hasta que le agregas el primer producto. Si sales antes, no queda nada.',
    ],
  },
  {
    version: '1.63.0',
    date: '21 de noviembre, 2026',
    title: 'Seguimientos y oportunidades más claros',
    items: [
      'Cambia la fecha de un seguimiento sin registrar una actividad: «Cambiar fecha» en la ficha del cliente y en cada seguimiento de la Agenda. Si no tiene, «Poner fecha». Queda anotado en su historial y no cuenta para las metas.',
      'Al cerrar el seguimiento de una cotización, Matices pregunta cómo terminó: se vendió, no se vendió o sigue abierta. Oportunidades muestra arriba las que se quedaron sin seguimiento.',
      '«Ganada» en Oportunidades ya trae el monto de la cotización como monto de la venta.',
      { text: 'En Acumulado, la tarjeta de cotizado muestra lo que falta por cerrar y cuánto de lo cotizado ya se vendió o se perdió.', module: 'cubeta' },
      { text: 'Descarga en Excel tus Oportunidades, y desde Acumulado cada cotización y cada venta del periodo.', module: 'cubeta' },
      'Los administradores pueden corregir el monto de una cotización o venta registrada y borrar la última actividad de un cliente, que vuelve a como estaba. Todo queda anotado en su historial.',
      'Al dar de alta o editar un contacto puedes escribir una zona que no está en la lista con «Otra…».',
      'El botón Correo recuerda con qué lo abres: Outlook u otro programa de tu computadora, Gmail u Outlook en el navegador.',
      'Al marcar una cotización como rechazada puedes registrar al cliente como No interesado, para que salga de Oportunidades.',
    ],
  },
  {
    version: '1.62.1',
    date: '20 de noviembre, 2026',
    title: 'Los planes, más claros',
    items: [
      'En Configuración → Plan y pagos, cada plan muestra primero sus funciones principales, cada una con lo que hace, y al final lo demás que incluye.',
    ],
  },
  {
    version: '1.62.0',
    date: '20 de noviembre, 2026',
    title: 'Fórmulas de Vintek con el abanico INFINITE 2000',
    module: 'formulas',
    items: [
      'En Fórmulas hay un catálogo nuevo: Vintek con los 2,232 colores del abanico INFINITE 2000, cada uno con su muestra de color. Cámbiate de catálogo con las pestañas de arriba.',
    ],
  },
  {
    version: '1.61.0',
    date: '20 de noviembre, 2026',
    title: 'Ahora hay dos planes: Litro y Cubeta',
    items: [
      'Litro, gratis, es para trabajar tú solo. Cubeta es para tu tienda con su equipo y su WhatsApp. El plan Galón ya no se ofrece.',
      'Oportunidades ya viene en Litro: ves cada cotización abierta y cuánto vale.',
      'En Litro, lo que es de Cubeta se ve con candado (tu equipo, WhatsApp, Actividad diaria y Acumulado). Al tocarlo puedes cambiar a Cubeta ahí mismo, pagando por mes o por año.',
      'Cuando termina tu prueba de Cubeta te decimos qué sigue gratis y qué queda con candado, sin borrar nada. También te avisamos por correo unos días antes.',
      'Tus cotizaciones llevan al pie la marca de Matices, en el PDF y en el enlace que recibe tu cliente.',
    ],
  },
  {
    version: '1.60.0',
    date: '19 de noviembre, 2026',
    title: 'Cotizaciones en el sitio',
    items: [
      'El sitio de Matices tiene una página de Cotizaciones con una demostración: armas una cotización y ves la hoja al momento, como la recibe tu cliente.',
      'Cotizaciones también aparece en el menú Producto, en Funciones, en la portada y en Preguntas frecuentes.',
    ],
  },
  {
    version: '1.59.0',
    date: '18 de noviembre, 2026',
    title: 'Planes más claros y pago anual',
    items: [
      'El plan Litro ahora incluye 200 clientes (antes 50).',
      'En Configuración › Plan puedes pagar Galón o Cubeta por año, con 2 meses gratis.',
      'Las tiendas nuevas empiezan con 14 días de Cubeta gratis, sin tarjeta. Al terminar eligen su plan o siguen en Litro sin perder nada.',
      '¿Necesitas factura de tu plan? Escríbenos a facturacion@matices.app con tus datos fiscales.',
    ],
  },
  {
    version: '1.58.0',
    date: '18 de noviembre, 2026',
    title: 'Cotizaciones',
    items: [
      'Nueva sección Cotizaciones en el menú. Agrega productos, cantidades y precios, y a un lado ves la cotización tal como la recibirá tu cliente. Se guarda sola mientras escribes.',
      'Al escribir un producto te sugiere los que ya cotizó tu tienda, con su último precio. Suma descuento e IVA (16 % u 8 %) y calcula el total.',
      'Envíala por WhatsApp con un enlace donde tu cliente la ve y descarga en PDF, o por correo con el PDF adjunto. Las respuestas del correo te llegan a ti. También puedes descargar el PDF.',
      'Al enviarla, el cliente pasa a Cotización en el Sistema Comercial y te recordamos confirmarla en 2 días. Al marcarla aceptada puedes registrar la venta.',
      'Ves cuándo abrió tu cliente la cotización, y en la lista, cuánto cotizaste y cuánto te aceptaron en el mes.',
      'Haz una cotización desde la ficha del cliente o desde «+ Nuevo». En Configuración › Cotizaciones defines la validez, el IVA, las condiciones y tus datos fiscales.',
      { text: 'Si tu cliente te escribió en las últimas 24 horas, puedes mandarle el PDF desde el WhatsApp de la tienda.', module: 'whatsapp' },
    ],
  },
  {
    version: '1.57.0',
    date: '17 de noviembre, 2026',
    title: 'Pantallas de carga con la forma de tu información',
    items: [
      'Mientras carga, cada pantalla muestra en gris la forma de lo que va a aparecer: las mismas tarjetas, listas y tablas. Al llegar la información, nada cambia de lugar.',
      'Si cierras sesión y vuelves a entrar en el mismo celular o computadora, tus avisos se activan solos. Ya no te vuelve a pedir activarlos.',
    ],
  },
  {
    version: '1.56.0',
    date: '16 de noviembre, 2026',
    title: 'WhatsApp ya es parte de Matices',
    module: 'cubeta',
    items: [
      'En el plan Cubeta, un administrador conecta el WhatsApp de la tienda en Configuración › WhatsApp, en unos clics y sin ayuda técnica. Si usas la app WhatsApp Business, puedes seguir usándola en tu celular.',
      'Cuando está conectado, todo el equipo atiende los chats desde WhatsApp en el menú, con cada conversación ligada a su cliente.',
    ],
  },
  {
    version: '1.55.0',
    date: '15 de noviembre, 2026',
    title: 'Detalles que faltaban',
    items: [
      'En Configuración › Catálogos puedes cambiar el nombre de un segmento, canal o zona. Los contactos que la tenían cambian con ella.',
      'Si una pantalla no puede cargar por la conexión, ahora lo dice y te deja reintentar, en lugar de mostrarse vacía o en ceros.',
      'Al editar un contacto viejo ya no te obliga a elegir segmento y canal si nunca los tuvo.',
      'En el plan Litro, registrar una cotización ya no menciona «Oportunidades», que es de los planes Galón y Cubeta.',
      'Solo el responsable de un cliente o un administrador puede cerrar su seguimiento.',
      { text: 'La bandeja de WhatsApp reconoce los números de otro país (por ejemplo +1 de EE. UU.) y les contesta a su número.', module: 'whatsapp' },
      { text: 'Si alguien pidió la baja por WhatsApp antes de ser tu contacto, al registrarlo queda dado de baja de las campañas.', module: 'whatsapp' },
    ],
  },
  {
    version: '1.54.0',
    date: '15 de noviembre, 2026',
    title: 'Que ningún cliente se pierda',
    items: [
      'En la ficha de un cliente con «Número incorrecto» puedes escribir el teléfono correcto ahí mismo. Al guardarlo, vuelve a tu lista de hoy.',
      'En Cartera hay dos listas para revisar lo que no sale en Hoy: «Número incorrecto» y «Sin seguimiento».',
      'Al registrar «Correo incorrecto» a un cliente sin fecha, te pide cuándo volver a contactarlo para que no se quede sin seguimiento.',
      'Los recordatorios quedan ligados al cliente que eliges: desde la Agenda y el Inicio abres su ficha con un toque.',
      'Al importar tu Excel, un correo mal escrito ya no descarta al contacto: entra sin correo. El resumen se queda en pantalla hasta que pulses «Listo».',
    ],
  },
  {
    version: '1.53.0',
    date: '15 de noviembre, 2026',
    title: 'Números que cuadran entre pantallas',
    items: [
      '«Para llamar hoy» en el Inicio da lo mismo que «Pendientes» en el Sistema Comercial. Los prospectos nuevos sin llamar se cuentan aparte.',
      'Las flechas del Inicio comparan el mes en curso contra los mismos días del mes pasado (del 1 a hoy), como el Acumulado. Así, a principio de mes ya no salen en rojo sin razón.',
      'La fecha de registro de los contactos es la de tu tienda: los que diste de alta en la noche ya no aparecen con el día siguiente.',
      { text: 'En la bandeja de WhatsApp, «Sin contacto» y la búsqueda revisan todos los chats, no solo los más recientes, y encuentran «José» aunque escribas «jose».', module: 'whatsapp' },
    ],
  },
  {
    version: '1.52.0',
    date: '14 de noviembre, 2026',
    title: 'Eliminar y quitar sin perder tus números',
    items: [
      'Al eliminar un contacto, sus llamadas, cotizaciones y ventas siguen contando en el Inicio, Actividad diaria y Acumulado. En los reportes aparece con su nombre y la marca «borrado».',
      { text: 'Al quitar o desactivar a alguien del equipo, eliges a quién pasan sus clientes o los dejas sin asignar. Antes podían quedarse a nombre de quien ya no está y no salirle a nadie.', module: 'cubeta' },
      'En Contactos, si cambias la búsqueda o un filtro, se quita la selección: así «Eliminar» solo afecta a lo que ves.',
      'Si eliminar un contacto falla, la ventana te lo dice en lugar de quedarse igual.',
    ],
  },
  {
    version: '1.51.0',
    date: '14 de noviembre, 2026',
    title: 'WhatsApp sin agente de IA',
    module: 'whatsapp',
    items: [
      'Quitamos la pestaña «Agente IA» de WhatsApp. Los chats los atiende tu equipo desde la Bandeja.',
      'En los chats ya no aparecen el botón «Devolver al agente» ni la marca «Agente IA».',
    ],
  },
  {
    version: '1.50.0',
    date: '14 de noviembre, 2026',
    title: 'Un diseño más sobrio y confirmaciones más claras',
    items: [
      'Antes de eliminar o quitar algo, se abre una ventana pequeña para confirmarlo, en lugar de la pregunta dentro de la fila.',
      'Botones, tarjetas, ventanas y etiquetas tienen esquinas menos redondas, para que la app se vea más formal.',
      'En Contactos, las casillas para elegir varios ahora muestran la palomita, y la del encabezado marca con una raya cuando solo eliges algunos.',
    ],
  },
  {
    version: '1.49.2',
    date: '14 de noviembre, 2026',
    title: 'WhatsApp: al cambiar de número, la bandeja empieza limpia',
    module: 'whatsapp',
    items: [
      'Si conectas un número de WhatsApp distinto, la bandeja ya no muestra los chats del número anterior. No se borran: siguen en el historial de cada cliente en Contactos.',
      'Los mensajes que WhatsApp no deja ver aquí ahora lo dicen, en lugar de «[errors]».',
    ],
  },
  {
    version: '1.49.1',
    date: '13 de noviembre, 2026',
    title: 'Sistema Comercial: tus contactos nuevos ya aparecen en Hoy',
    items: [
      'Un contacto que das de alta tú ahora aparece en Hoy → Nuevos, arriba, en «Tuyos · aún sin trabajar», hasta que registres la primera llamada, WhatsApp o visita. Si no tiene teléfono, aparece igual en Para visita.',
    ],
  },
  {
    version: '1.49.0',
    date: '13 de noviembre, 2026',
    title: 'Campañas: avisa antes a quién no le llegará',
    module: 'campaigns',
    items: [
      'Al mandar una plantilla desde Contactos, antes de enviar ya se ve cuántos contactos se omiten y por qué: dados de baja, sin teléfono, sin WhatsApp (pueden ser teléfonos fijos) o porque Meta pidió esperar antes de reenviarles marketing.',
      'Al elegir destinatarios en Campañas, un número al que Meta ya no pudo entregar un mensaje aparece como «Sin WhatsApp» aunque nunca haya recibido una campaña.',
    ],
  },
  {
    version: '1.48.0',
    date: '10 de noviembre, 2026',
    title: 'Iconos nuevos en toda la app',
    items: [
      'Los emojis de la app se cambiaron por iconos del mismo estilo que el menú: en Inicio, la Agenda, el Sistema Comercial, Contactos y Configuración.',
      { text: 'En los chats de WhatsApp, las fotos, audios, documentos, ubicaciones y respuestas con botón ahora se marcan con un icono en lugar de un emoji.', module: 'whatsapp' },
      'Los avisos en el celular ya no traen emojis en el título.',
    ],
  },
  {
    version: '1.47.0',
    date: '10 de noviembre, 2026',
    title: 'Resultados de campañas por día',
    module: 'campaigns',
    items: [
      'En Resultados ya puedes elegir un día y ver solo las campañas que mandaste ese día, con sus totales: destinatarios, entregados, leídos, respuestas y no entregados.',
    ],
  },
  {
    version: '1.46.1',
    date: '10 de noviembre, 2026',
    title: 'Campañas grandes sin trabar la app',
    module: 'campaigns',
    items: [
      'Mandar una campaña a cientos de contactos ya no pone lenta la app mientras llegan las palomitas de entregado y leído.',
    ],
  },
  {
    version: '1.46.0',
    date: '10 de noviembre, 2026',
    title: 'Cada envío de campaña por separado',
    module: 'campaigns',
    items: [
      'En el historial de campañas cada envío aparece por separado, con el segmento al que lo mandaste, aunque uses la misma plantilla varias veces seguidas.',
    ],
  },
  {
    version: '1.45.1',
    date: '9 de noviembre, 2026',
    title: 'Campañas más confiables',
    module: 'campaigns',
    items: [
      'Si un contacto tiene el teléfono guardado con otro formato (con 52 al inicio o con espacios), la campaña le llega igual. Y si alguno tiene un problema, se marca en el resultado y la campaña sigue con los demás en vez de detenerse.',
      'Si el envío se detiene a medias, el resultado muestra exactamente a quién sí le llegó, para que no se lo vuelvas a mandar.',
    ],
  },
  {
    version: '1.45.0',
    date: '9 de noviembre, 2026',
    title: 'Correo para todos los clientes',
    items: [
      'En el Sistema Comercial, el botón Correo aparece en todos los clientes. Si el cliente no tiene correo guardado, se abre un correo nuevo con el asunto listo y tú escribes a quién va.',
    ],
  },
  {
    version: '1.44.0',
    date: '7 de noviembre, 2026',
    title: 'Nueva pantalla para entrar',
    items: [
      'Iniciar sesión, crear cuenta y recuperar tu contraseña tienen un diseño nuevo, con una carta de colores, también en el celular.',
      'El enlace para recuperar tu contraseña está junto al campo de contraseña.',
    ],
  },
  {
    version: '1.43.0',
    date: '7 de noviembre, 2026',
    title: 'Planes más claros',
    items: [
      { text: 'Las metas propias para cada vendedor son parte del plan Cubeta. En Galón, todo el equipo usa la meta de la tienda.', module: 'cubeta' },
      'La tabla de planes muestra mejor qué incluye cada uno.',
      'En el celular, el sitio ya muestra el botón Entrar arriba, junto a Crear cuenta, y en el menú Iniciar sesión aparece primero.',
    ],
  },
  {
    version: '1.42.0',
    date: '7 de noviembre, 2026',
    title: 'Plan Cubeta con más para tu equipo',
    module: 'cubeta',
    items: [
      'El plan Cubeta ahora incluye hasta 10 usuarios.',
      'En Acumulado puedes descargar un reporte en Excel del periodo que estás viendo, con la actividad y las ventas de cada vendedor.',
      'Acumulado y los reportes en Excel son parte del plan Cubeta, igual que la ayuda para importar tu base y capacitar a tu equipo.',
    ],
  },
  {
    version: '1.41.0',
    date: '7 de noviembre, 2026',
    title: 'Manda correos desde Comercial',
    items: [
      'Nuevo botón Correo en la ficha y en las tarjetas de Hoy, cuando el cliente tiene correo. Abre tu app de correo con el destinatario y el asunto ya puestos; en computadora puedes elegir Gmail, Outlook o la app de correo.',
      'Al volver, la ficha ya tiene Correo elegido como tipo: escoge cómo te fue (Enviado, Respondió, Cotización enviada, Venta, No interesado o Correo incorrecto) y guarda.',
      'Un correo enviado te recuerda en 3 días ver si respondió. Si respondió, cuenta como contacto efectivo. Correo incorrecto no cambia su próximo seguimiento.',
      { text: 'Actividad diaria y Acumulado muestran cuántos correos registró cada vendedor.', module: 'cubeta' },
    ],
  },
  {
    version: '1.40.0',
    date: '7 de noviembre, 2026',
    title: 'En Acumulado, ve a qué clientes cotizaste y vendiste',
    module: 'cubeta',
    items: [
      'Toca Cotizado o Vendido en Acumulado para ver cada cotización o venta del periodo: el cliente, quién la registró, el día y el monto.',
      'Filtra por vendedor y ordena por monto o por fecha. Cada cotización dice si sigue abierta, si ya se ganó o si se perdió.',
      'Toca un cliente de la lista para abrir su ficha.',
    ],
  },
  {
    version: '1.38.1',
    date: '3 de noviembre, 2026',
    title: 'Inicio y Campañas más rápidos',
    items: [
      'Inicio carga más rápido, sobre todo en tiendas con muchos contactos.',
      { text: 'Campañas ya no vuelve a cargar todos tus contactos cada vez que regresas a la pestaña ni mientras se envía una campaña: la lista se actualiza una vez, al terminar.', module: 'campaigns' },
      'La app responde más rápido al moverte entre pantallas.',
    ],
  },
  {
    version: '1.38.0',
    date: '2 de noviembre, 2026',
    title: 'Recorrido del Sistema Comercial',
    items: [
      'El Sistema Comercial tiene un recorrido nuevo: va señalando cada parte de la pantalla y explica qué hacer, desde tu lista de Hoy hasta qué pasa con cada resultado. Sale una vez y lo repites cuando quieras con «¿Cómo funciona?».',
    ],
  },
  {
    version: '1.37.0',
    date: '2 de noviembre, 2026',
    title: 'Actividad diaria y Acumulado por día',
    module: 'cubeta',
    items: [
      'La pestaña Equipo del Sistema Comercial ahora se llama Actividad diaria y muestra solo lo de hoy: cada vendedor contra su meta del día, lo cotizado y lo vendido hoy.',
      'Acumulado suma la vista Día: con las flechas ves cualquier día anterior, comparado con el día de antes. Semana y Mes siguen igual.',
      { text: 'En el Sistema Comercial y en Contactos, el botón de WhatsApp abre la app de WhatsApp de tu celular con el chat del cliente. En la lista de Hoy, además, se abre su ficha para que registres cómo te fue.', module: 'whatsapp' },
    ],
  },
  {
    version: '1.36.1',
    date: '2 de noviembre, 2026',
    title: 'Números completos',
    items: [
      'La gráfica de Clientes por segmento en Inicio ahora cuenta todos tus contactos. En bases de más de 1,000 contactos solo tomaba en cuenta los primeros 1,000.',
      'Los contadores de pendientes en Hoy y en la Agenda muestran el total real, aunque tengas cientos de seguimientos. Si la lista es muy larga, te decimos cuántos faltan por ver.',
      'En Oportunidades, el monto de cada cotización y el total ya no se quedan cortos cuando hay muchas cotizaciones.',
      'El resumen de las 8:00 cuenta todos tus pendientes y vencidos.',
    ],
  },
  {
    version: '1.36.0',
    date: '1 de noviembre, 2026',
    title: 'Fórmulas de Vinipesa Matte con el abanico INFINITE 1000',
    module: 'formulas',
    items: [
      'En Fórmulas hay un catálogo nuevo: Vinipesa Matte con los 1,232 colores del abanico INFINITE 1000, cada uno con su muestra de color. Cámbiate de catálogo con las pestañas de arriba.',
    ],
  },
  {
    version: '1.35.0',
    date: '1 de noviembre, 2026',
    title: 'Configuración más ordenada',
    items: [
      'Configuración se reorganizó en dos grupos: arriba lo tuyo (Perfil, Avisos y Seguridad) y abajo lo de la tienda (General, Equipo, Catálogos, WhatsApp y Plan y pagos). Cada sección explica para qué sirve.',
      'Los avisos tienen su propia sección; el botón para activarlos te lleva directo ahí.',
      'Arriba del menú se ve el nombre completo de tu tienda. Si solo tienes una, ya no parece un botón; el selector aparece cuando perteneces a varias.',
    ],
  },
  {
    version: '1.34.0',
    date: '1 de noviembre, 2026',
    title: 'Agenda más clara',
    items: [
      'La Agenda se rediseñó: ahora es una lista limpia, agrupada por día, con la hora alineada a la izquierda para que se lea de un vistazo.',
      'Lo vencido se distingue con una franja roja y la fecha en rojo.',
      'Posponer, editar y eliminar aparecen al pasar el cursor sobre el pendiente; en el celular siempre están a la vista. «Listo» sigue siempre visible.',
      'Pestañas y filtros quedaron en una sola fila, y puedes tocar cualquier parte del renglón para abrirlo.',
    ],
  },
  {
    version: '1.33.0',
    date: '1 de noviembre, 2026',
    title: 'Acumulado de la semana y del mes',
    module: 'cubeta',
    items: [
      'Nueva pestaña Acumulado en el Sistema Comercial: los totales de la semana o del mes, con flechas para ver cualquier semana o mes anterior.',
      'Cada cifra se compara con el periodo anterior. Si el periodo va a la mitad, la comparación toma los mismos días, para que sea pareja.',
      'El avance contra la meta se calcula por días hábiles (de lunes a sábado), y una tabla muestra cómo va cada vendedor.',
    ],
  },
  {
    version: '1.32.1',
    date: '31 de octubre, 2026',
    title: 'Ajustes en los planes',
    items: [
      'En Configuración › Plan, la franja de colores del plan activo ya sigue el borde redondeado de la tarjeta y el logo de cada envase queda centrado en su etiqueta.',
    ],
  },
  {
    version: '1.32.0',
    date: '30 de octubre, 2026',
    title: 'Unirse a un equipo con tu propia cuenta',
    module: 'cubeta',
    items: [
      'Para aceptar una invitación ahora entras con tu cuenta. Si aún no tienes una, créala en Registro con el correo al que te invitaron y después abre el enlace de la invitación.',
    ],
  },
  {
    version: '1.31.2',
    date: '29 de octubre, 2026',
    title: 'Texto libre sin límite en la bandeja',
    module: 'whatsapp',
    items: [
      'Ya puedes escribir texto libre y enviar archivos en cualquier conversación de la bandeja, sin esperar a que el cliente te escriba primero.',
    ],
  },
  {
    version: '1.31.1',
    date: '29 de octubre, 2026',
    title: 'Avisos más claros',
    items: [
      'El aviso de un recordatorio dice «Recordatorio de las 14:44», y si llega tarde, «Pendiente desde las 14:44».',
    ],
  },
  {
    version: '1.31.0',
    date: '29 de octubre, 2026',
    title: 'Avisos a la hora de cada recordatorio',
    items: [
      'Vuelven los avisos a la hora: cada recordatorio de tu Agenda te llega al celular o a la computadora justo a su hora, aunque la app esté cerrada.',
      'Cada quien recibe solo sus propios recordatorios y su resumen de la mañana, en los dispositivos donde activó los avisos.',
      { text: 'Los mensajes de WhatsApp siguen avisando a todo el equipo de la tienda; cada quien puede apagarlos en Configuración › Mi cuenta.', module: 'whatsapp' },
    ],
  },
  {
    version: '1.30.1',
    date: '29 de octubre, 2026',
    title: 'Cerrar seguimiento y programar desde el Sistema Comercial',
    items: [
      'En la ficha de un cliente ya puedes cerrar su seguimiento pendiente cuando ya no hace falta darle más vueltas. Deja de salir en Hoy y en la Agenda, y vuelve al flujo en cuanto registres una actividad nueva.',
      'En Contactos, «Dar seguimiento» te lleva al Sistema Comercial para registrar la actividad y programar el siguiente paso en un solo lugar.',
    ],
  },
  {
    version: '1.30.0',
    date: '27 de octubre, 2026',
    title: 'Sistema Comercial y Agenda conectados',
    items: [
      'En Hoy puedes tocar Llamadas, Efectivos, Cotizaciones, Seguimientos o Ventas para ver con quién fue cada una.',
      'Los seguimientos del Sistema Comercial aparecen en la Agenda el día que te tocan (hoy, mañana o más adelante), junto con tus recordatorios, y con su propio filtro.',
      'Al guardar ves cuándo vuelve el cliente, y su ficha muestra el próximo seguimiento con un acceso a la Agenda.',
    ],
  },
  {
    version: '1.29.0',
    date: '27 de octubre, 2026',
    title: 'Sistema Comercial más fácil',
    items: [
      'Hoy se divide en Pendientes, Nuevos y Para visita, y ya puedes ver todos los que no tienen teléfono con «Ver más».',
      'Nueva pestaña Cartera: toda tu base por avance (prospectos, contactados, en cotización, clientes y no contesta), con filtros de zona y segmento.',
      'Filtro por segmento en Hoy, Cartera y Oportunidades.',
      'El buscador de Hoy busca en toda la base, también a quien le toca otro día, y te dice cuándo.',
      { text: 'Quien registra una llamada, WhatsApp o visita se queda con el cliente; ya no hay que asignarlo a mano.', module: 'cubeta' },
      'Al guardar te quedas en el mismo cliente; el siguiente lo eliges tú.',
      { text: 'En la Bandeja, cuando pasaron más de 24 h, cualquiera del equipo puede escribirle al cliente con texto libre desde su propio WhatsApp, con un solo botón.', module: 'whatsapp' },
    ],
  },
  {
    version: '1.28.3',
    date: '27 de octubre, 2026',
    title: 'Planes',
    items: [
      'Actualizamos lo que incluye cada plan en Configuración › Plan.',
    ],
  },
  {
    version: '1.28.2',
    date: '24 de octubre, 2026',
    title: 'Sistema Comercial',
    items: [
      'La sección «Comercial» ahora se llama «Sistema Comercial» en el menú (abajo, en el celular, sigue diciendo «Comercial» para que quepa).',
      { text: 'Ya no aparece el aviso de que Meta no ha aprobado el nombre de tu número cuando el nombre ya está aprobado.', module: 'whatsapp' },
    ],
  },
  {
    version: '1.28.1',
    date: '24 de octubre, 2026',
    title: 'Ajustes y correcciones',
    items: [
      'El resumen de las 8:00 de la mañana ahora también incluye tus seguimientos del sistema comercial de ese día, no solo los recordatorios.',
      'En Comercial → Hoy, la búsqueda encuentra sin importar acentos ni el orden de las palabras («jose» encuentra «José»).',
      'Hoy ya no regresa a los primeros prospectos cada vez que guardas una llamada, y «Ver más prospectos» no se salta ninguno.',
      'El buscador de arriba muestra primero los contactos cuyo nombre empieza con lo que escribes.',
      { text: 'El administrador principal de la tienda (quien la abrió) ya no se puede quitar ni cambiar desde Equipo.', module: 'cubeta' },
      'Al editar un contacto ya no se pueden borrar a la vez el teléfono y la dirección.',
    ],
  },
  {
    version: '1.28.0',
    date: '24 de octubre, 2026',
    title: 'Agente de IA: lo que sabe y sus reglas',
    module: 'whatsapp',
    items: [
      'En WhatsApp → Agente IA ya puedes escribir la información de tu tienda: qué vendes, formas de pago, cómo comprar, envíos, devoluciones, horario y dirección.',
      'Nuevo apartado «Conocimientos»: agrega preguntas frecuentes, sube archivos (PDF, Word o imágenes, como tu lista de precios) y la dirección de tu página web para que la IA conteste con eso.',
      'Nuevo apartado «Reglas»: dile a la IA qué hacer en situaciones concretas. Hay dos listas para encender con un toque: pedir los datos del cliente antes de cotizar y no dar precios exactos.',
      'Cada regla muestra si ya está activa, si Meta la está revisando o si la rechazó.',
    ],
  },
  {
    version: '1.27.0',
    date: '24 de octubre, 2026',
    title: 'Contactos más rápido y guías de inicio',
    items: [
      { text: 'Ahora solo hay dos roles: Administrador y Vendedor. Quien era Dueño ahora es Administrador y conserva todo lo que podía hacer.', module: 'cubeta' },
      'Contactos carga de 50 en 50 y abajo tienes «Ver más contactos». La búsqueda y los filtros revisan toda tu base.',
      'Nuevo filtro «Teléfono» en Contactos: con WhatsApp, fijo, sin verificar o sin teléfono.',
      'Junto a cada número ves si tiene WhatsApp (verde) o si es fijo. Se marca solo cuando hay mensajes de WhatsApp, y en la ficha puedes marcarlo tú en «¿Tiene WhatsApp?».',
      { text: 'En el sistema comercial ya no aparece el botón de WhatsApp en los números marcados como fijos.', module: 'whatsapp' },
      'Guías de inicio en Comercial y Contactos: salen la primera vez y las vuelves a abrir con «¿Cómo funciona?».',
    ],
  },
  {
    version: '1.26.0',
    date: '23 de octubre, 2026',
    title: 'Sistema comercial nuevo',
    items: [
      'El sistema comercial ahora tiene 3 pantallas: Hoy (a quién llamar o visitar), Oportunidades (tus cotizaciones abiertas) y Equipo (las metas de cada vendedor).',
      'Registra cada llamada en 3 pasos: tipo, resultado y cuándo volver a contactar (la fecha ya viene sugerida).',
      'Cada cliente avanza en un solo camino: Prospecto, Contactado, Cotización y Cliente.',
      { text: 'Todo el equipo ve los prospectos sin dueño; quien registra la primera llamada se queda con él.', module: 'cubeta' },
      'En celular, botones grandes para llamar o escribir por WhatsApp; en la computadora, la lista y la ficha lado a lado.',
      { text: 'Metas diarias por vendedor, con su cumplimiento del día y del mes.', module: 'cubeta' },
      'Nuevas zonas para filtrar tus contactos (se agregan en Configuración → Catálogos).',
      'Ya puedes guardar negocios sin teléfono para visitarlos en persona: aparecen en Hoy como «Para visita».',
    ],
  },
  {
    version: '1.25.0',
    date: '22 de octubre, 2026',
    title: 'Cambio en los avisos de la Agenda',
    items: [
      'Por ahora los recordatorios ya no te avisan uno por uno a su hora. Revisa la Agenda durante el día.',
      'Sigue llegando a las 8:00 el aviso con tu agenda del día y los pendientes vencidos.',
    ],
  },
  {
    version: '1.24.0',
    date: '22 de octubre, 2026',
    title: 'Configura tu agente de IA',
    module: 'whatsapp',
    items: [
      'Nueva pestaña «Agente IA» en WhatsApp para el dueño y los administradores.',
      'Enciende o apaga la IA y elige si contesta solo a números de prueba o a todos tus clientes.',
      'Elige qué dice al pasar el chat al equipo y si manda un recordatorio cuando el cliente deja de contestar.',
      'Agrega o quita los números de prueba.',
    ],
  },
  {
    version: '1.23.0',
    date: '22 de octubre, 2026',
    title: 'Trabaja junto con el agente de IA',
    module: 'whatsapp',
    items: [
      'Te avisamos al celular cuando el agente de IA pide que alguien del equipo conteste un chat.',
      'Cuando contestas tú, el agente se calla en ese chat. Con el botón «Devolver al agente» vuelve a atenderlo.',
    ],
  },
  {
    version: '1.22.0',
    date: '22 de octubre, 2026',
    title: 'El agente de IA en la bandeja',
    module: 'whatsapp',
    items: [
      'Si tu número de WhatsApp tiene un agente de IA, los mensajes que atiende y sus respuestas aparecen en la bandeja.',
      'Las respuestas del agente llevan la marca «Agente IA».',
    ],
  },
  {
    version: '1.21.2',
    date: '22 de octubre, 2026',
    title: 'WhatsApp se desplaza de nuevo',
    module: 'whatsapp',
    items: ['Ya puedes bajar en la lista de conversaciones, el chat, la ficha del contacto y los resultados de WhatsApp.'],
  },
  {
    version: '1.21.1',
    date: '21 de octubre, 2026',
    title: 'Tiendas gratis sin uso',
    items: [
      'Si una tienda del plan Litro pasa 6 meses sin que nadie la use, su dueño recibe un correo 30 y 7 días antes de que se elimine. Para conservarla basta con entrar. Los planes de paga no se eliminan. Detalles en los Términos de uso.',
    ],
  },
  {
    version: '1.21.0',
    date: '20 de octubre, 2026',
    title: 'Sistema comercial (reemplaza a Leads)',
    items: [
      'Nueva sección Comercial con las pestañas de tu hoja de seguimiento: Resumen, Hoy, Seguimiento, Actividades, Base comercial, Alta de prospectos y Control diario.',
      'Hoy: tu meta del día arriba y abajo tu cola para llamar (vencidos, los de hoy y los nuevos con dirección completa). Marca "No contesta" con un toque o elige otro resultado y la app te sugiere cuándo volver a llamar.',
      'Seguimiento: tablero por etapa (contactado, interés, cotización, cliente) con potencial mensual, probabilidad y días sin contacto.',
      'Actividades: la bitácora de llamadas, WhatsApp, visitas y notas, con filtros por día, tipo, resultado y vendedor.',
      'Base comercial: todos tus contactos con su colonia, dirección, próximo seguimiento y última nota; filtra "Por depurar" (sin número de calle o teléfono equivocado), programados, clientes y prioridad.',
      'Alta de prospectos: captura con prioridad, potencial mensual, origen y observaciones; avisa si el teléfono ya existe y puedes llamar en ese momento.',
      { text: 'Galón y Cubeta: el dueño reparte contactos entre sus vendedores, ve el Resumen del mes y el Control diario contra la meta, con las observaciones del día de cada persona.', module: 'cubeta' },
      'Leads se retiró: cada lead quedó como historial de su contacto, con su estado, montos y notas.',
    ],
  },
  {
    version: '1.20.1',
    date: '20 de octubre, 2026',
    title: 'Planes más fáciles de distinguir',
    items: [
      'Cada plan tiene su ícono (litro, galón y cubeta) y su nombre en grande, en la página de Precios y en Configuración → Plan.',
    ],
  },
  {
    version: '1.20.0',
    date: '20 de octubre, 2026',
    title: 'Botón de Ayuda',
    items: [
      'Nuevo botón "Ayuda" en el menú, debajo de Configuración: abre un correo a soporte@matices.app con los datos de tu tienda ya escritos para atenderte más rápido.',
    ],
  },
  {
    version: '1.19.2',
    date: '20 de octubre, 2026',
    title: 'Correos de contacto',
    items: [
      'Ahora hay un correo para cada tema: hola@matices.app (dudas), soporte@matices.app (ayuda con tu tienda), facturacion@matices.app (cobros y facturas) y privacidad@matices.app (tus datos).',
    ],
  },
  {
    version: '1.18.0',
    date: '18 de octubre, 2026',
    title: 'Planes Litro, Galón y Cubeta',
    items: [
      'Ahora hay tres planes: Litro (gratis), Galón (equipo de hasta 3 y sin límites) y Cubeta (todo, con WhatsApp y hasta 5 usuarios).',
      'Puedes cambiar de plan, pagar con tarjeta, descargar tus facturas o cancelar desde Configuración → Plan.',
      'Si bajas de plan o dejas de pagar no se borra nada: tu tienda pasa al plan Litro y sigues viendo toda tu información.',
      'Cualquier tienda puede crear su cuenta gratis desde el sitio, sin esperar una invitación.',
      'Matices ahora vive en www.matices.app. Entra desde ahí, vuelve a activar los avisos en cada celular y, si la tenías instalada, agrega la app otra vez desde la nueva dirección.',
    ],
  },
  {
    version: '1.17.0',
    date: '17 de octubre, 2026',
    title: 'Nuevo sitio de Matices',
    items: [
      'La página de presentación ahora es un sitio con varias secciones: Inicio, Funciones, WhatsApp, Cómo empezar y Preguntas.',
    ],
  },
  {
    version: '1.16.0',
    date: '17 de octubre, 2026',
    title: 'Exportar e importar, solo para el dueño',
    items: [
      'Exportar a Excel, importar listas y borrar contactos ahora son solo para el dueño y los administradores.',
    ],
  },
  {
    version: '1.15.0',
    date: '17 de octubre, 2026',
    title: 'Listas y casillas con el diseño de Matices',
    items: [
      'Las listas para elegir (segmento, canal, estado, rol, plantilla…) ahora se abren como una tarjeta con el diseño de la app: la opción elegida lleva palomita, los segmentos muestran su color y las listas largas tienen buscador.',
      'Se pueden usar con el teclado: flechas para moverte, Enter para elegir, Escape para cerrar y escribir para saltar a una opción.',
      'Las casillas para marcar también tienen el diseño de la app.',
    ],
  },
  {
    version: '1.14.0',
    date: '16 de octubre, 2026',
    title: 'Pantalla clara cuando algo falla',
    items: [
      'Si algo falla dentro de la app, ahora ves un mensaje claro con el botón "Reintentar" en lugar de una pantalla en blanco.',
    ],
  },
  {
    version: '1.13.0',
    date: '16 de octubre, 2026',
    title: 'Nuevo nombre y logo: Matices',
    items: [
      'La app ahora se llama Matices y estrena logo: franjas de pintura de colores en capas.',
      'El nuevo logo aparece en el menú, el ícono de la app instalada en tu celular, la pestaña del navegador y los avisos.',
      'Si tienes la app instalada en el celular, puede tardar un poco en cambiar el ícono; abrirla de nuevo con internet lo actualiza.',
    ],
  },
  {
    version: '1.12.0',
    date: '16 de octubre, 2026',
    title: 'WhatsApp para tu tienda',
    module: 'cubeta',
    items: [
      'Si tu tienda aún no tiene WhatsApp, el dueño lo ve en el menú y en Configuración como "Por activar", con lo que puedes hacer con él.',
      'Con el botón "Quiero activarlo" envías tu solicitud y un asesor te contacta para dejarlo listo con el número de tu tienda, sin que hagas nada técnico.',
      { text: 'Configuración → WhatsApp ahora solo muestra tu número, su calidad y tu límite.', module: 'whatsapp' },
    ],
  },
  {
    version: '1.11.1',
    date: '16 de octubre, 2026',
    title: 'Avisos de Meta más claros',
    module: 'whatsapp',
    items: [
      'Los avisos de Meta sobre tu número ya no incluyen los de llamadas, que no afectan el envío de mensajes, y el aviso del nombre visible pendiente aparece en español.',
    ],
  },
  {
    version: '1.11.0',
    date: '16 de octubre, 2026',
    title: 'Campañas de WhatsApp con las reglas oficiales de Meta',
    module: 'campaigns',
    items: [
      'El límite de envíos ahora es el que Meta le asigna a tu número, y sube solo cuando Meta te da un nivel mayor.',
      'El límite cuenta personas distintas en 24 h, no mensajes. Quien te escribió en las últimas 24 h no cuenta.',
      'Las campañas se envían mucho más rápido, dentro de los límites de velocidad de Meta.',
      'Ya no se omite a quien recibió la misma plantilla en los últimos 7 días. Solo se omite 24 h a quien Meta pidió no reenviarle marketing por ahora.',
      'Si un cliente se da de baja del marketing desde WhatsApp, se marca solo y no recibe más campañas.',
      'Si Meta bloquea el número o pausa una plantilla, la campaña se detiene y te dice por qué. El selector de plantillas muestra la calidad de cada una.',
    ],
  },
  {
    version: '1.10.1',
    date: '15 de octubre, 2026',
    title: 'Ajustes en celular',
    items: [
      'En celular ya se puede hacer zoom, y las ventanas, el menú y los avisos se acomodan mejor a pantallas pequeñas.',
      'La selección de contactos vuelve a estar disponible en celular.',
      { text: 'Fórmulas ya no deja un panel vacío al abrirse.', module: 'formulas' },
      { text: 'El envío de prueba de una campaña respeta a quien se dio de baja y queda en el historial.', module: 'campaigns' },
    ],
  },
  {
    version: '1.10.0',
    date: '15 de octubre, 2026',
    title: 'Envía archivos por WhatsApp',
    module: 'whatsapp',
    items: [
      'En el chat de WhatsApp, el clip junto al cuadro de texto adjunta un archivo: fotos (JPG o PNG), PDF, Word, Excel, PowerPoint, texto o video MP4, de hasta 4 MB.',
      'Puedes escribir un comentario que se envía junto con el archivo. Las fotos se ven en el chat y los documentos se abren con un clic.',
      'Como los mensajes normales, solo se puede enviar mientras la conversación está abierta (24 h desde el último mensaje del cliente).',
    ],
  },
  {
    version: '1.9.1',
    date: '15 de octubre, 2026',
    title: 'Novedades a tu ritmo',
    items: [
      'Las novedades ya no se abren solas al entrar: las consultas cuando quieras con el botón de la versión, abajo en el menú.',
      'La app ahora usa números de versión (por ejemplo 1.9.1) en lugar de fechas.',
    ],
  },
  {
    version: '1.9.0',
    date: '15 de octubre, 2026',
    title: 'Descarga tu información y Configuración más simple',
    items: [
      'Nuevo botón "Exportar" en Leads: descarga a Excel los leads que estás viendo.',
      'En Configuración → Tienda, "Descarga tu información" baja en un solo Excel toda la información de tu tienda.',
      'Configuración ya no tiene la pestaña "Herramientas".',
    ],
  },
  {
    version: '1.8.0',
    date: '9 de octubre, 2026',
    title: 'Teléfonos mejor cuidados',
    items: [
      { text: 'Los números que no tienen WhatsApp ya no reciben campañas: en Campañas aparecen como "Sin WhatsApp" y no se pueden elegir. No se borran, porque pueden ser teléfonos fijos útiles para llamar.', module: 'campaigns' },
      { text: 'En la Bandeja los números sin WhatsApp llevan una marca roja, y el chat avisa antes de mandarles una plantilla, con un botón para llamar.', module: 'whatsapp' },
      { text: 'Resultados tiene una vista nueva, "Por persona": cómo le fue a cada número con tus campañas, con búsqueda, exportar a Excel (CSV) y copiar los números.', module: 'campaigns' },
      { text: 'Campañas tiene un filtro "Historial" para elegir, por ejemplo, solo a quienes nunca les has enviado una campaña o a quienes leyeron sin responder.', module: 'campaigns' },
      { text: 'Resultados muestra cada campaña por separado, con leídos, entregados, pendientes, no entregados y respuestas, y el motivo de cada mensaje que no llegó.', module: 'campaigns' },
      { text: 'Si Meta no entregó por un límite temporal, "Reintentar" abre Campañas con esa plantilla y esos contactos ya elegidos.', module: 'campaigns' },
      'Se quitó "Posibles fijos" de Contactos: adivinaba por el número y se equivocaba. Al importar ya no se descartan números por parecer fijos.',
    ],
  },
  {
    version: '1.7.0',
    date: '6 de octubre, 2026',
    title: 'Fórmulas de Vintek',
    module: 'formulas',
    items: [
      'Fórmulas ahora incluye el catálogo Vintek INFINITE 1000, con 1,232 colores y su muestra de color real, junto al de Vinipesa Matte.',
      'Cambia entre catálogos con las pestañas de arriba; la búsqueda por nombre o código y el cálculo en litro, galón, cubeta o cualquier cantidad funcionan igual en los dos.',
    ],
  },
  {
    version: '1.6.0',
    date: '2 de octubre, 2026',
    title: 'Avisos a tiempo',
    items: [
      'Importante: la app cambió de dirección. Vuelve a activar los avisos en cada celular y computadora con el botón "Activar" que aparece arriba, o en Configuración → Mi cuenta. En iPhone, borra el ícono viejo y agrega la app otra vez desde Safari.',
      'Los recordatorios ahora te avisan a la hora exacta, aunque la app esté cerrada (antes llegaban todos juntos a las 8:00).',
      'A las 8:00 te llega un solo aviso con tu agenda del día y los pendientes vencidos.',
      'Cada aviso dice qué hacer y con quién, por ejemplo "Llamar a Juan Pérez", y al tocarlo se abre la pantalla correcta aunque la app ya esté abierta.',
      'Al activar los avisos te llega una prueba al instante, y si el navegador los tiene bloqueados te decimos cómo permitirlos.',
    ],
  },
  {
    version: '1.5.0',
    date: '2 de octubre, 2026',
    title: 'Todo más ordenado y a la mano',
    items: [
      'Nuevo Inicio: arriba ves lo que toca hoy y lo urgente aparece primero.',
      'Buscador en la barra superior: encuentra cualquier cliente por nombre, teléfono o empresa desde cualquier pantalla (atajo: tecla /). Si no existe, lo das de alta ahí mismo.',
      'Botón "+ Nuevo" para crear un contacto o un recordatorio sin cambiar de pantalla. En el celular, el botón rojo crea lo de la pantalla en la que estás.',
      'El menú sigue el orden del día, con el mismo nombre en computadora y celular. "Recordatorios" ahora se llama Agenda y muestra cuántos tienes para hoy.',
      'Contactos: un solo buscador, filtros por segmento y canal, y "Exportar" baja exactamente lo que estás viendo. Al importar, las columnas se reconocen solas.',
      'Agenda: pospón un recordatorio con un clic (1 hora, mañana, en 3 días o el lunes).',
      'Los avisos en el celular se activan ahora en Configuración → Mi cuenta. "Tipo de cliente" se llama Segmento en toda la app.',
    ],
  },
  {
    version: '1.4.0',
    date: '2 de octubre, 2026',
    title: 'Nueva imagen y tu tienda en la nube',
    items: [
      'Nueva imagen con un diseño en rojo y arcoíris de colores.',
      'Tu tienda ahora tiene su propio espacio: conserva todos sus clientes y su historial, separados de las demás tiendas, con su logo en el menú.',
      'Configuración renovada: datos y logo de la tienda, catálogos, equipo y plan, cada uno en su sección.',
      { text: 'Invita a tu equipo con un enlace personal que se comparte por WhatsApp; puedes cambiar roles o desactivar accesos cuando quieras.', module: 'cubeta' },
      'Nueva sección "Mi cuenta" para cambiar tu nombre y tu contraseña. Al cambiarla se cierra tu sesión en los demás dispositivos.',
      'Nuevas pantallas para entrar, crear cuenta y recuperar tu contraseña.',
    ],
  },
  {
    version: '1.3.0',
    date: '2 de octubre, 2026',
    title: 'WhatsApp dentro del CRM',
    module: 'whatsapp',
    items: [
      'Nueva bandeja de WhatsApp: lee y responde a tus clientes desde el CRM, con búsqueda, filtros (no leídas, sin contacto) y contador de mensajes sin leer en el menú.',
      'Fotos, audios, videos y documentos se ven directo en el chat, con palomitas de enviado, entregado y leído.',
      'Junto al chat está la ficha del cliente: guarda el número como contacto o programa un recordatorio de seguimiento sin salir de la conversación.',
      'Respuestas rápidas para el equipo (las crea un administrador en Configuración); {nombre} se cambia solo por el nombre del cliente.',
      'Aviso en tu celular cuando un cliente te escribe. Se puede apagar en la campana de notificaciones → "Avisarme cuando llegue un WhatsApp".',
      { text: 'Si un cliente escribe BAJA o STOP deja de recibir campañas automáticamente (también se puede marcar a mano en su ficha).', module: 'campaigns' },
      { text: 'Nueva pestaña "Resultados" en Campañas (administradores): entregados, leídos, respuestas y fallidos por plantilla.', module: 'campaigns' },
      'La sección de WhatsApp se ve bien en celular, tablet y computadora.',
    ],
  },
  {
    version: '1.2.0',
    date: '28 de septiembre, 2026',
    title: 'Panel de campañas en WhatsApp',
    module: 'campaigns',
    items: [
      'Nueva pestaña "Campañas" dentro de WhatsApp (solo administradores) para elegir contactos y mandar una plantilla aprobada.',
      'Selector de contactos con buscador, "Elegir todos" y filtro por segmento, más vista previa de la plantilla.',
      'Las plantillas se consultan en vivo desde Meta: ya no hay que agregarlas a mano cada vez que se aprueba una nueva.',
      'Ventana de confirmación antes de mandar y barra de progreso mientras se envía.',
    ],
  },
  {
    version: '1.1.0',
    date: '26 de septiembre, 2026',
    title: 'Nueva sección: Fórmulas',
    module: 'formulas',
    items: [
      'Nueva sección "Fórmulas" en el menú para igualar colores de Vinipesa Matte (INFINITE 2000).',
      'Busca cualquier color por nombre o código y elige el volumen a preparar: Litro, Galón, Cubeta o cualquier cantidad personalizada en litros o mL.',
      'Las cantidades de colorante se muestran ya convertidas a mL, listas para dosificar, junto a la muestra de color real.',
    ],
  },
  {
    version: '1.0.0',
    date: '6 de agosto, 2026',
    title: 'Roles de administrador y accesos rápidos',
    items: [
      { text: 'Nuevo rol de administrador: puede ver y supervisar el trabajo de todo el equipo, no solo el propio.', module: 'cubeta' },
      { text: 'En Configuración se puede asignar quién es administrador, con confirmación antes de aplicar el cambio.', module: 'cubeta' },
      'Los filtros de Contactos se rediseñaron: son más rápidos de usar y ya no fallan en el celular.',
      'Nuevo botón para volver arriba rápidamente cuando llevas mucho scroll en una lista larga.',
      'Botones de llamar, WhatsApp, editar y eliminar con mejor tamaño para tocar desde el celular.',
    ],
  },
]

export const CURRENT_VERSION = CHANGELOG[0].version

/** Las notas que le tocan a una tienda: sin lo de módulos que no tiene. */
export function changelogFor(modules: Partial<Record<ChangelogModule, boolean>> | null | undefined): VisibleEntry[] {
  const has = (m?: ChangelogModule) => !m || !!modules?.[m]
  return CHANGELOG
    .filter(e => has(e.module))
    .map(e => ({
      version: e.version, date: e.date, title: e.title,
      items: e.items.filter(it => typeof it === 'string' || has(it.module)).map(it => (typeof it === 'string' ? it : it.text)),
    }))
    .filter(e => e.items.length > 0)
}
