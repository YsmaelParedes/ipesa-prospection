import { PLANS } from '@/lib/stores'
import { QUOTE_BRAND } from '@/lib/quotes'
import { Btn, DocLink, Note, PlanTag, Terms, Where, type DocContent } from '../_parts'

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString('es-MX')

export const VENTAS: Record<string, DocContent> = {
  'sistema-comercial': {
    lead: 'Tu día de ventas en un solo lugar: a quién contactar hoy, cómo te fue con cada cliente y cuándo volver. Matices se acuerda por ti.',
    sections: [
      {
        id: 'etapas', title: 'Las etapas de un cliente',
        body: (
          <>
            <p>Cada cliente avanza por un solo camino: <b>Prospecto</b> → <b>Contactado</b> → <b>Cotización</b> → <b>Cliente</b>. Avanza solo, según lo que registras.</p>
            <p>Si pierdes una cotización pero el cliente sigue interesado, registra <b>Cotización perdida</b>: regresa a Contactado, o se queda como Cliente si ya te había comprado. Si ya no le interesa, queda como <b>No interesado</b> y tú eliges si vuelve en 90 días, otro día o nunca. Si el teléfono está mal, queda como <b>Número incorrecto</b> hasta que lo corrijas.</p>
          </>
        ),
      },
      {
        id: 'pantallas', title: 'Hoy y Oportunidades',
        body: (
          <>
            <Terms items={[
              ['Hoy.', 'A quién contactar hoy: Pendientes (te toca volver o se te pasó), Nuevos (prospectos sin contactar) y Para visita (sin teléfono). El buscador de Hoy busca en toda tu base y te dice cuándo le toca a cada quien.'],
              ['Oportunidades.', 'Tus clientes por etapa, con lo que vale cada cotización. Está en el menú, junto a Contactos.'],
            ]} />
            <p>Toda tu base por etapa está en <DocLink to="contactos">Contactos</DocLink>. Ahí también están «No contestan» y «Sin seguimiento», para que ningún cliente se pierda.</p>
          </>
        ),
      },
      {
        id: 'oportunidades', title: 'Tablero o lista',
        body: (
          <>
            <p>En <Where>Oportunidades</Where> eliges cómo ver a tus clientes: en <b>Tablero</b>, con una columna por etapa, o en <b>Lista</b>. En el celular ves una etapa a la vez.</p>
            <Terms items={[
              ['Contactados.', 'Ya hablaste con ellos y todavía no les cotizas. Primero, los que tocan antes.'],
              ['Cotización enviada.', 'Lo que tienes cotizado sin respuesta. Arriba salen las que se quedaron sin seguimiento y las que llevan más tiempo sin contacto; con más de 7 días se marcan en rojo.'],
              ['Ganadas y Perdidas.', 'Lo que vendiste y lo que se perdió este mes, el mes pasado o este año. Si se perdió la cotización pero no el cliente, él también sigue en Contactados.'],
            ]} />
            <p>Toca una tarjeta para abrir la ficha del cliente y registrar cómo le fue. En la computadora, al pasar el mouse por una cotización salen <b>Ganada</b> y <b>Perdida</b>. Para que un cliente cambie de etapa, solo registra lo que pasó.</p>
          </>
        ),
      },
      {
        id: 'registrar', title: 'Registra cada contacto',
        body: (
          <>
            <p>Toca un cliente, elige cómo lo contactaste (llamada, WhatsApp, visita o correo), cómo te fue y cuándo volver. La fecha ya viene sugerida:</p>
            <Terms items={[
              ['Sin contacto:', 'mañana.'],
              ['Contactado:', 'en 3 días.'],
              ['Cotización enviada:', 'en 2 días, para confirmarla. Te pide el monto.'],
              ['Venta:', 'en 30 días, para ofrecerle otra vez. Te pide el monto.'],
              ['Cotización perdida:', 'en 3 días, porque el cliente sigue contigo. Sale cuando tiene una cotización abierta.'],
              ['No interesado:', 'en 90 días, para volver a ofrecerle.'],
              ['Número incorrecto:', 'sin fecha. Escribe el teléfono correcto en su ficha y vuelve a tu lista de hoy, en la etapa que tenía.'],
            ]} />
            <p>La fecha la puedes cambiar. En Cotización perdida y No interesado también puedes dejarlo <b>Sin fecha</b>.</p>
            <p>Al registrar un correo los resultados cambian: Enviado, Respondió, Cotización enviada, Venta, Cotización perdida, No interesado o Correo incorrecto. Un correo enviado te recuerda en 3 días ver si respondió.</p>
          </>
        ),
      },
      {
        id: 'seguimientos', title: 'Fechas y seguimientos',
        body: (
          <>
            <p>Cada fecha aparece en tu <DocLink to="agenda-y-avisos">Agenda</DocLink> el día que te toca. En la ficha del cliente puedes:</p>
            <Terms items={[
              ['Cambiar fecha', 'sin registrar una actividad. Queda en su historial y no cuenta para las metas.'],
              ['Cerrar seguimiento', 'cuando ya no hace falta volver. Deja de salir en Hoy y en la Agenda hasta que registres algo nuevo.'],
            ]} />
            <p>Si el cliente tiene una cotización abierta, cerrar el seguimiento no la cierra: sigue en Oportunidades. Cuando sepas en qué quedó, toca <Btn>¿Cómo terminó?</Btn> en su ficha.</p>
          </>
        ),
      },
      {
        id: 'equipo', title: 'Con tu equipo',
        body: (
          <>
            <p>
              Todo el equipo ve los prospectos sin dueño. Quien registra la primera llamada, WhatsApp o visita se queda con él. Cada vendedor ve en Hoy
              cuánto lleva contra su meta del día; toca cualquier número para ver con quién fue.
            </p>
            <p>Solo el responsable de un cliente o un administrador puede cerrar su seguimiento. Los administradores pueden corregir el monto de una cotización o venta registrada y borrar la última actividad de un cliente.</p>
          </>
        ),
      },
    ],
  },

  cotizaciones: {
    lead: 'Haz tus cotizaciones con tus productos y precios, mándalas por WhatsApp o correo y síguelas hasta la venta. Viene en todos los planes.',
    sections: [
      {
        id: 'crear', title: 'Crea una cotización',
        body: (
          <>
            <p>Desde <Btn>Agregar</Btn> › <Btn>Cotización</Btn>, desde la ficha del cliente con <Btn>Cotizar</Btn> o en <Where>Cotizaciones</Where>. Primero eliges:</p>
            <Terms items={[
              ['Hacer cotización en Matices:', 'con tus productos y precios.'],
              ['Subir cotización:', 'un PDF o una foto de una que ya hiciste en otro sistema o a mano (hasta 10 MB), con su total.'],
            ]} />
            <p>Una cotización nueva se guarda y toma su folio cuando le agregas el primer producto. Si sales antes, no queda nada.</p>
          </>
        ),
      },
      {
        id: 'editor', title: 'Productos, precios e IVA',
        body: (
          <>
            <p>
              Escribe el nombre o el SKU y elige el producto de tu <DocLink to="productos">catálogo</DocLink>: se llena con su unidad y su precio sin IVA.
              Arriba eliges la lista de precios; si la cambias, se actualizan los productos del catálogo. También te sugiere lo que tu tienda ya cotizó, con su último precio.
            </p>
            <p>Suma descuento e IVA (16 % u 8 %) y calcula el total. A un lado ves la hoja tal como la recibirá tu cliente; se guarda sola mientras escribes.</p>
          </>
        ),
      },
      {
        id: 'enviar', title: 'Envíala',
        body: (
          <>
            <Terms items={[
              ['WhatsApp:', 'tu cliente recibe un enlace donde la ve y la descarga en PDF. Si te escribió en las últimas 24 horas, también se la puedes mandar desde el WhatsApp de la tienda.'],
              ['Correo:', 'Matices la manda con el PDF adjunto; las respuestas te llegan a ti.'],
              ['Otra forma:', 'compártela por otra app, copia el enlace o márcala como entregada en persona.'],
            ]} />
            <p>Al enviarla, el cliente pasa a Cotización en el Sistema Comercial y te recordamos confirmarla en 2 días. Ves cuándo la abrió tu cliente.</p>
          </>
        ),
      },
      {
        id: 'varias', title: 'Si le cotizaste varias veces',
        body: (
          <>
            <p>Es normal cotizar dos o tres veces antes de vender. Cuando pida algo distinto, solo hazle la nueva: no hace falta marcar la anterior como perdida.</p>
            <p>Cuando compre, toca <Btn>Ganada</Btn> en su ficha y elige <b>con cuál se quedó</b>. Esa queda aceptada con su monto y las otras, rechazadas. Si compró por otro monto, escríbelo.</p>
          </>
        ),
      },
      {
        id: 'cerrar', title: 'Aceptada o rechazada',
        body: (
          <>
            <p>Al marcarla <b>aceptada</b> registras la venta con el monto de la cotización. Al marcarla <b>rechazada</b> dices si el cliente sigue interesado o ya no.</p>
            <p>¿Cambió de opinión? <Btn>Reabrir</Btn>, en <b>Más acciones</b>, la deja otra vez como enviada: el cliente vuelve a Cotización y la puedes editar.</p>
            <p>En <Where>Cotizaciones</Where> cada estado tiene su pestaña con cuántas hay: Borradores, Enviadas, Aceptadas, Rechazadas y Vencidas. Búscalas por cliente o folio, elige las fechas y, junto al título, ves cuánto cotizaste y cuánto te aceptaron en el mes. Los administradores ven las de todo el equipo o las de una persona, y las descargan en Excel con <Btn>Exportar</Btn>.</p>
          </>
        ),
      },
      {
        id: 'configurar', title: 'Tus datos en la hoja',
        body: (
          <>
            <p>En <Where>Configuración › Cotizaciones</Where> defines la validez, el IVA, las condiciones de venta y tus datos fiscales (razón social, RFC). El logo es el de tu tienda, en <Where>Configuración › General</Where>.</p>
            <Note>Una cotización es la propuesta de precios para tu cliente; no es una factura ni un comprobante fiscal (CFDI). En los dos planes la hoja lleva al pie «{QUOTE_BRAND.lead}{QUOTE_BRAND.name}».</Note>
          </>
        ),
      },
    ],
  },

  productos: {
    lead: `Tu catálogo con existencias y el precio de cada lista (Público, Tarjeta, Mayoreo…). Litro incluye hasta ${fmt(PLANS.litro.maxProducts)} productos; Cubeta, sin límite.`,
    sections: [
      {
        id: 'catalogo', title: 'Tu catálogo',
        body: (
          <>
            <p>En <Where>Productos</Where> ves cada producto con su SKU, su existencia y sus precios. Arriba están tus categorías con más productos; con los filtros eliges cualquier otra, o una marca. Búscalo por nombre, SKU o código de barras.</p>
            <p>Cada producto tiene su ficha con sus precios. Los administradores ven además el costo, el margen y la ganancia.</p>
          </>
        ),
      },
      {
        id: 'importar', title: 'Importa el Excel de tu punto de venta',
        body: (
          <>
            <p>
              Los administradores importan el Excel de su punto de venta o uno propio. Matices reconoce las columnas y <b>cada columna de precio se vuelve una lista</b>.
              Al volver a importar se actualiza lo que ya tenías, sin duplicar ni borrar nada.
            </p>
            <Note kind="tip">Vuelve a importar cuando cambien tus precios: así tus cotizaciones siempre salen con el precio de hoy.</Note>
          </>
        ),
      },
      {
        id: 'cotizar', title: 'En tus cotizaciones',
        body: <p>Al cotizar escribe el nombre o el SKU y elige el producto: se llena con su unidad y su precio sin IVA de la lista que elegiste. Más en <DocLink to="cotizaciones" />.</p>,
      },
      {
        id: 'admin', title: 'Agregar, editar y descargar',
        body: <p>Los administradores agregan productos con <Btn>Nuevo producto</Btn>, los editan desde su ficha y descargan el catálogo en Excel con <Btn>Exportar</Btn>: ese archivo se puede editar y volver a subir en <Btn>Importar</Btn>. Para borrar varios, márcalos en la lista. <PlanTag>Cubeta</PlanTag> sin límite de productos.</p>,
      },
    ],
  },
}
