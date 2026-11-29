import Link from 'next/link'
import { EMAILS } from '@/lib/legal'
import { PLANS, TRIAL_DAYS } from '@/lib/stores'
import { Btn, DocLink, Note, PlanTag, Terms, Where, type DocContent } from '../_parts'
import { FAQ_GROUPS } from './faq'
import a from '../ayuda.module.css'

const fmt = (n: number | null | undefined) => (n ?? 0).toLocaleString('es-MX')

export const CUENTA: Record<string, DocContent> = {
  reportes: {
    lead: 'Cómo va tu equipo hoy y en cualquier periodo, con gráficas, filtros y descarga a Excel. Viene en el plan Cubeta.',
    sections: [
      {
        id: 'equipo-hoy', title: 'Equipo hoy',
        body: (
          <>
            <p>Los administradores ven en <Where>Reportes › Equipo hoy</Where> a cada vendedor contra su meta del día, cómo le fue y su detalle. <PlanTag /></p>
            <p>Aquí se editan las <b>metas</b>: la de la tienda y, si quieres, una propia para cada vendedor.</p>
          </>
        ),
      },
      {
        id: 'mi-avance', title: 'Mi avance',
        body: <p>Cada vendedor ve en <Where>Reportes › Mi avance</Where> su meta de hoy, lo que lleva en el periodo y sus cotizaciones abiertas.</p>,
      },
      {
        id: 'desempeno', title: 'Desempeño',
        body: (
          <>
            <p>Elige hoy, la semana, el mes, el mes pasado, el año o tus propias fechas, y compáralo con el periodo anterior. Si el periodo va a la mitad, la comparación toma los mismos días.</p>
            <ul>
              <li>Lo vendido día por día, los contactos registrados y la meta de cada vendedor.</li>
              <li>Lo vendido por zona y por segmento.</li>
              <li>A qué clientes cotizó y vendió cada vendedor.</li>
            </ul>
            <p>Los vendedores ven Desempeño solo con lo suyo.</p>
          </>
        ),
      },
      {
        id: 'filtros', title: 'Filtros y Excel',
        body: <p>Filtra por vendedor, zona y segmento. Los filtros quedan en el enlace: si lo compartes, el reporte se abre igual. Al pasar de un reporte a otro se conservan. Descarga lo que ves en Excel.</p>,
      },
    ],
  },

  'planes-y-pagos': {
    lead: 'Dos planes: Litro, gratis para trabajar tú solo, y Cubeta, para tu tienda con su equipo y su WhatsApp.',
    sections: [
      {
        id: 'planes', title: 'Litro y Cubeta',
        body: (
          <>
            <Terms items={[
              ['Litro, gratis:', `1 usuario, hasta ${fmt(PLANS.litro.maxContacts)} contactos y ${fmt(PLANS.litro.maxProducts)} productos. Sistema Comercial, Cotizaciones, Oportunidades, Agenda y avisos.`],
              ['Cubeta:', `todo lo de Litro y además WhatsApp con Campañas y Plantillas, hasta ${PLANS.cubeta.maxUsers} usuarios con permisos, metas por vendedor, Reportes, contactos y productos sin límite, y ayuda para importar tu base y capacitar a tu equipo.`],
            ]} />
            <p>Compara todo en <Link href="/inicio/precios">Precios</Link>.</p>
          </>
        ),
      },
      {
        id: 'prueba', title: `La prueba de ${TRIAL_DAYS} días`,
        body: <p>Las tiendas nuevas empiezan con {TRIAL_DAYS} días de Cubeta gratis, sin tarjeta. Unos días antes de que termine te avisamos por correo. Al terminar eliges si activas Cubeta o sigues en Litro: lo que es de Cubeta queda con candado, sin borrar nada.</p>,
      },
      {
        id: 'pagar', title: 'Activa o cambia tu plan',
        body: (
          <>
            <p>En <Where>Configuración › Plan y pagos</Where> eliges pagar cada mes o cada año (con 2 meses gratis). El pago es con tarjeta de crédito o débito a través de Stripe; nosotros nunca vemos los datos de tu tarjeta.</p>
            <p>Con tu plan activo, <Btn>Administrar suscripción</Btn> te deja ver tus facturas de Stripe, cambiar la tarjeta o cancelar.</p>
          </>
        ),
      },
      {
        id: 'factura', title: 'Factura (CFDI)',
        body: <p>Si necesitas factura de tu plan, escríbenos a <a href={`mailto:${EMAILS.facturacion}`}>{EMAILS.facturacion}</a> con tus datos fiscales.</p>,
      },
      {
        id: 'cancelar', title: 'Cancelar o bajar de plan',
        body: (
          <>
            <p>Cancela cuando quieras. Conservas Cubeta hasta el final del periodo pagado y después pasas a Litro.</p>
            <p>Si un cobro no pasa, Stripe lo reintenta; si al final no se cobra, tu tienda vuelve a Litro. En los dos casos no se borra nada: lo que pase del límite se conserva y lo sigues viendo.</p>
          </>
        ),
      },
    ],
  },

  configuracion: {
    lead: 'Configuración tiene dos grupos: arriba lo tuyo y abajo lo de la tienda. Lo de la tienda lo cambian los administradores.',
    sections: [
      {
        id: 'tu-cuenta', title: 'Tu cuenta',
        body: (
          <Terms items={[
            ['Perfil:', 'cómo te ve tu equipo y a qué tiendas tienes acceso.'],
            ['Avisos:', <>recordatorios a su hora, tu agenda a las 8:00 y mensajes de clientes. Ver <DocLink to="agenda-y-avisos" hash="avisos" />.</>],
            ['Seguridad:', 'tu contraseña y tu sesión en este dispositivo.'],
          ]} />
        ),
      },
      {
        id: 'tienda', title: 'Tienda',
        body: (
          <Terms items={[
            ['General:', 'el nombre y el logo de tu tienda, y la descarga de toda tu información en Excel.'],
            ['Equipo:', <>quién tiene acceso y con qué rol. Ver <DocLink to="equipo" />.</>],
            ['Catálogos:', 'los segmentos, canales y zonas con que tu equipo clasifica a sus contactos.'],
            ['Cotizaciones:', 'validez, IVA, condiciones y datos fiscales de cada cotización.'],
            ['WhatsApp:', <>el número de tu tienda y las respuestas rápidas del equipo. Ver <DocLink to="conectar-whatsapp" />.</>],
            ['Plan y pagos:', <>tu plan, lo que usas de él y tu suscripción. Ver <DocLink to="planes-y-pagos" />.</>],
          ]} />
        ),
      },
      {
        id: 'varias', title: 'Si estás en varias tiendas',
        body: <p>Arriba del menú se ve el nombre de tu tienda. Si perteneces a más de una, ahí aparece el selector para cambiarte. Cada sucursal es una cuenta aparte, con su propio plan, equipo y datos.</p>,
      },
    ],
  },

  'tu-informacion': {
    lead: 'La información de tu tienda es solo de tu tienda. Tú decides qué puede hacer tu equipo, y te la llevas cuando quieras.',
    sections: [
      {
        id: 'separada', title: 'Separada por tienda',
        body: <p>Cada tienda tiene su propia información y solo la ve su equipo. La separación está construida desde la base de datos: ninguna otra tienda puede acceder a ella.</p>,
      },
      {
        id: 'permisos', title: 'Lo que puede hacer tu equipo',
        body: (
          <ul>
            <li>Exportar a Excel, importar y eliminar contactos son solo para administradores.</li>
            <li>Los vendedores no pueden seleccionar, copiar ni imprimir la información, y su pantalla lleva su nombre en marca de agua.</li>
            <li>Las invitaciones vencen en 7 días y puedes desactivar a quien ya no trabaje contigo.</li>
            <li>Tu contraseña es solo tuya: nadie más la conoce, ni nosotros.</li>
          </ul>
        ),
      },
      {
        id: 'descargar', title: 'Descarga toda tu información',
        body: <p>En <Where>Configuración › General</Where> un administrador descarga en Excel tus contactos, actividades comerciales, pendientes de agenda y cotizaciones. También si un día decides irte.</p>,
      },
      {
        id: 'borrar', title: 'Borrar tu información',
        body: (
          <>
            <p>No borramos nada a menos que lo pidas por escrito. Para ejercer tus derechos sobre tus datos o pedir que borremos tu cuenta, escríbenos a <a href={`mailto:${EMAILS.privacidad}`}>{EMAILS.privacidad}</a>.</p>
            <p>Lee el <Link href="/privacidad">Aviso de privacidad</Link> completo.</p>
          </>
        ),
      },
    ],
  },

  'preguntas-frecuentes': {
    lead: 'Lo que más nos preguntan, en corto. Si no encuentras tu respuesta, escríbenos.',
    sections: FAQ_GROUPS.map(g => ({
      id: g.id, title: g.title,
      body: (
        <div className={a.faq}>
          {g.items.map(f => (
            <details key={f.q}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      ),
    })).concat([{
      id: 'contacto', title: '¿No encontraste tu respuesta?',
      body: <Note kind="tip">Escríbenos desde <Link href="/inicio/contacto">Contacto</Link> y te responde una persona del equipo de Matices.</Note>,
    }]),
  },
}
