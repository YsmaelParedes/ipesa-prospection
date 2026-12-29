import { Btn, DocCards, DocLink, Note, PlanTag, Where, type DocContent } from '../_parts'

/* Guías cortas: 5 pasos o menos, como se usa la app de verdad. */
export const GUIAS: Record<string, DocContent> = {
  'guia-primer-dia': {
    lead: 'Abre tu lista del día, contacta a tus clientes, registra cómo te fue y deja listo cuándo volver. Unos diez minutos para entenderlo; después lo haces en segundos por cliente.',
    sections: [
      {
        id: 'hoy', title: '1. Abre Hoy',
        body: (
          <>
            <p>En el menú abre <Where>Sistema Comercial › Hoy</Where>. Tu lista está dividida en tres:</p>
            <ul>
              <li><b>Pendientes:</b> los clientes a los que te toca volver hoy o que se te pasaron. Empieza por aquí.</li>
              <li><b>Nuevos:</b> prospectos que nadie ha contactado todavía.</li>
              <li><b>Para visita:</b> negocios sin teléfono que se visitan en persona.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'contacta', title: '2. Contacta al cliente',
        body: <p>Toca un cliente para abrir su ficha. Desde ahí lo llamas, le escribes por WhatsApp o le mandas un correo. En el celular los botones son grandes para hacerlo con una mano.</p>,
      },
      {
        id: 'registra', title: '3. Registra cómo te fue',
        body: (
          <>
            <p>En la ficha elige cómo lo contactaste (llamada, WhatsApp, visita o correo) y cómo te fue:</p>
            <ul>
              <li><b>Sin contacto:</b> no contestó. Te lo vuelve a poner mañana.</li>
              <li><b>Contactado:</b> hablaste con él. Vuelve en 3 días.</li>
              <li><b>Cotización enviada:</b> escribes el monto y te recuerda confirmarla en 2 días.</li>
              <li><b>Venta:</b> escribes el monto y en 30 días te recuerda ofrecerle de nuevo.</li>
              <li><b>Cotización perdida:</b> no la compró, pero el cliente sigue contigo. Vuelve en 3 días.</li>
              <li><b>No interesado</b> o <b>Número incorrecto</b>: sale de tu lista.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'guarda', title: '4. Guarda y revisa cuándo vuelve',
        body: <p>La fecha para volver ya viene sugerida; cámbiala si quedaste en otra. Toca <Btn>Guardar</Btn>: te quedas en el mismo cliente y ves cuándo te toca otra vez. El siguiente lo eliges tú.</p>,
      },
      {
        id: 'agenda', title: '5. Mira tu Agenda',
        body: (
          <>
            <p>Cada fecha que dejas aparece en tu <Where>Agenda</Where> el día que te toca, junto con tus recordatorios. Arriba de Hoy ves cuánto llevas contra tu meta del día; toca cualquier número para ver con quién fue.</p>
            <Note kind="tip">Para repetir el recorrido de la pantalla, toca <Btn>¿Cómo funciona?</Btn> en el Sistema Comercial.</Note>
          </>
        ),
      },
      {
        id: 'siguiente', title: 'Siguiente',
        body: <DocCards slugs={['sistema-comercial', 'guia-primera-cotizacion']} />,
      },
    ],
  },

  'guia-primera-cotizacion': {
    lead: 'Arma una cotización con tus productos, mándala por WhatsApp y deja que Matices te recuerde darle seguimiento.',
    sections: [
      {
        id: 'empieza', title: '1. Empieza la cotización',
        body: <p>Toca <Btn>Agregar</Btn> › <Btn>Cotización</Btn>, o <Btn>Cotizar</Btn> desde la ficha del cliente. Elige <Btn>Hacer cotización en Matices</Btn>. Si ya la hiciste en otro sistema o a mano, elige <Btn>Subir cotización</Btn> (más abajo te explicamos cómo).</p>,
      },
      {
        id: 'productos', title: '2. Agrega productos',
        body: (
          <>
            <p>Escribe el nombre o el SKU y elige el producto: se llena con su unidad y su precio sin IVA. Arriba eliges la lista de precios (Público, Mayoreo…). Cambia cantidades, precios o descuento cuando haga falta.</p>
            <p>A un lado ves la hoja tal como la recibirá tu cliente. Se guarda sola mientras escribes.</p>
          </>
        ),
      },
      {
        id: 'envia', title: '3. Envíala',
        body: (
          <>
            <p>Toca <Btn>Enviar</Btn> y elige cómo:</p>
            <ul>
              <li><b>WhatsApp:</b> <Btn>Desde tu WhatsApp</Btn> abre tu WhatsApp con el mensaje y el enlace listos; tu cliente ve la cotización en línea y la descarga en PDF.</li>
              <li><b>Correo:</b> Matices la manda con el PDF adjunto y las respuestas te llegan a ti.</li>
              <li><b>Otra forma:</b> compártela por otra app, copia el enlace o márcala como entregada en persona.</li>
            </ul>
          </>
        ),
      },
      {
        id: 'seguimiento', title: '4. Dale seguimiento',
        body: <p>Al enviarla, el cliente pasa a <b>Cotización</b> en el Sistema Comercial y te recordamos confirmarla en 2 días. En la cotización ves cuándo la abrió tu cliente.</p>,
      },
      {
        id: 'cierra', title: '5. Ciérrala',
        body: <p>Cuando te responda, márcala como <b>aceptada</b> y registra la venta con su monto, o como <b>rechazada</b>. Mientras tanto aparece en <Where>Oportunidades</Where> con lo que vale.</p>,
      },
      {
        id: 'subir', title: 'Si ya la tenías hecha',
        body: (
          <>
            <p>Elige subirla y adjunta el PDF o la foto (hasta 10 MB) con su total. Queda en Cotizaciones como <b>Subida</b>, cuenta como enviada y le das seguimiento igual que a las demás.</p>
            <Note>Antes de tu primera cotización, revisa <Where>Configuración › Cotizaciones</Where>: validez, IVA, condiciones y tus datos fiscales salen en cada hoja.</Note>
          </>
        ),
      },
    ],
  },

  'guia-primera-campana': {
    lead: 'Manda una promoción por WhatsApp a un grupo de clientes, con el nombre de cada uno, y ve quién respondió.',
    sections: [
      {
        id: 'antes', title: 'Antes de empezar',
        body: (
          <p>
            Necesitas el plan Cubeta <PlanTag />, tu WhatsApp conectado (<DocLink to="conectar-whatsapp" />) y ser administrador.
            Las campañas se mandan con una plantilla que WhatsApp ya aprobó; si todavía no tienes, créala en el paso 2.
          </p>
        ),
      },
      {
        id: 'quien', title: '1. Elige a quién',
        body: <p>Abre <Where>Marketing › Campañas</Where> y toca <Btn>Nueva campaña</Btn>. Marca uno o varios grupos (tus segmentos: pintores, constructoras…) o <b>Todos tus clientes</b>. También puedes buscar personas para agregar o quitar.</p>,
      },
      {
        id: 'plantilla', title: '2. Escoge la plantilla',
        body: <p>Elige la plantilla y mírala tal como le llega a tu cliente, con su nombre. Si no tienes una aprobada, desde aquí creas una nueva.</p>,
      },
      {
        id: 'envia', title: '3. Revisa y envía',
        body: (
          <>
            <p>Llena los datos que cambian (la fecha de la promoción, el descuento…) dentro del mismo mensaje y toca <Btn>Enviar</Btn>. Nada sale hasta que lo confirmas.</p>
            <Note>Si elegiste a más personas de las que WhatsApp te deja escribir hoy, salen las que caben y las demás te esperan en Campañas para enviarlas después con un toque.</Note>
          </>
        ),
      },
      {
        id: 'resultados', title: '4. Mira quién respondió',
        body: <p>Abre la campaña en la lista: ves cuántas se enviaron, cuántas se leyeron y quién te contestó, con lo que te dijo. Las respuestas llegan a <Where>WhatsApp</Where> para que tu equipo las atienda.</p>,
      },
      {
        id: 'siguiente', title: 'Siguiente',
        body: <DocCards slugs={['campanas', 'plantillas']} />,
      },
    ],
  },
}
