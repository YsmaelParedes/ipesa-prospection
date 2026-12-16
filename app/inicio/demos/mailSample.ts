/* Correos de ejemplo del sitio (demo y vistas de ejemplo). Personas, tienda y negocios inventados. */

export type SampleMail = {
  id: string
  from: string
  /** Está en Contactos: se ve la franja y se le puede cotizar. */
  contact: boolean
  /** Principal o Prioritarios; si no, Promociones u Otros. */
  main: boolean
  subject: string
  body: string[]
  /** Hora, si es de hoy; si no, el día. */
  time: string
  day: 'Hoy' | 'Ayer'
  unread?: boolean
  starred?: boolean
  file?: { name: string; size: string }
  /** Lo que propone la demo al tocar Responder. */
  reply: string
}

export const SAMPLE_MAILS: SampleMail[] = [
  {
    id: 'obra', from: 'Constructora Ávila', contact: true, main: true, subject: 'Precio de 12 cubetas para la obra', time: '10:24', day: 'Hoy', unread: true,
    body: ['Buen día:', 'Necesitamos 12 cubetas de vinílica blanca y 4 de sellador para la torre B. Te mando las medidas.', '¿Me pasas la cotización hoy? La reviso con el ingeniero por la tarde.'],
    file: { name: 'medidas-torre-b.pdf', size: '240 KB' },
    reply: 'Buen día, con gusto. Hoy mismo les mando la cotización de las 12 cubetas y el sellador.',
  },
  {
    id: 'color', from: 'Karen López', contact: false, main: true, subject: '¿Tienen este color?', time: '9:05', day: 'Hoy', unread: true,
    body: ['Hola, buenos días:', 'Busco un azul parecido al de la foto para una recámara. ¿Lo preparan ahí o ya viene hecho?'],
    file: { name: 'recamara.jpg', size: '1.1 MB' },
    reply: 'Hola, Karen. Sí, lo preparamos aquí en la tienda. ¿Me dices cuánto mide la recámara para decirte cuánta pintura necesitas?',
  },
  {
    id: 'hotel', from: 'Hotel Sol', contact: true, main: true, subject: 'Re: Cotización del segundo piso', time: 'Ayer', day: 'Ayer', starred: true,
    body: ['Hola:', 'Ya autorizaron el segundo piso. ¿Pueden entregar el jueves antes de las 12?'],
    reply: 'Excelente noticia. Sí, el jueves entregamos antes de las 12.',
  },
  {
    id: 'proveedor', from: 'Brochas y Rodillos GR', contact: false, main: false, subject: 'Nueva lista de precios', time: '8:00', day: 'Hoy', unread: true,
    body: ['Estimado cliente:', 'Le compartimos la lista de precios que empieza el próximo mes.'],
    file: { name: 'lista-de-precios.pdf', size: '530 KB' },
    reply: 'Gracias, la reviso y les confirmo el pedido.',
  },
]

/** La firma con la que sale cada respuesta de ejemplo. */
export const SAMPLE_SIGNATURE = 'Sofía Ramos\nPinturas del Valle'
