import type { Metadata } from 'next'
import { breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { PLANS } from '@/lib/stores'
import { Bullets, CtaBand, Ic, MoreLink, PageHero } from '../_ui'
import { SingleDemo } from '../demos/DemoTabs'
import { QuoteListMock } from '../cotizaciones/mocks'
import { ResultsMock } from '../campanas/mocks'
import { MAIL_SOON, MAIL_STATUS } from '../correo/availability'
import { MailClientMock } from '../correo/mocks'
import s from '../inicio.module.css'

export const metadata: Metadata = pageMeta({
  title: `Funciones del CRM para tiendas de pintura · ${APP_NAME}`,
  description: 'Contactos por zonas, Sistema Comercial con metas por vendedor, cotizaciones en PDF por WhatsApp, agenda del día, equipo con permisos, avisos en el celular y campañas de WhatsApp.',
  path: '/inicio/funciones',
})

const MAX_USERS = PLANS.cubeta.maxUsers

const JUMPS = [
  ['#contactos', 'Contactos'], ['#comercial', 'Sistema Comercial'], ['#cotizaciones', 'Cotizaciones'], ['#agenda', 'Agenda'],
  ['#equipo', 'Equipo y permisos'], ['#avisos', 'Avisos'], ['#whatsapp', 'WhatsApp y campañas'],
  ['#correo', 'Correo'],
]

export default function FuncionesPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd('Funciones', '/inicio/funciones')} />
      <PageHero
        title={<>Todo tu mostrador, <span className={s.spectrumText}>en un solo lugar</span></>}
        lead="Cada parte de Matices está pensada para cómo vende una tienda de pinturas: muchos clientes, cotizaciones que van y vienen y seguimientos todo el día."
      >
        <nav className={s.jumps} aria-label="Ir a una función">
          {JUMPS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
      </PageHero>

      {/* Contactos */}
      <section id="contactos" className={s.section}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Tus clientes, ordenados por tipo</h2>
            <p className={s.sub}>Hogar, constructor, arquitecto, pintor o empresa: cada cliente con su segmento, su zona, cómo te conoció y su historial.</p>
            <Bullets items={['Búsqueda sin acentos por nombre o teléfono', 'Sabes quién tiene WhatsApp y quién es fijo', 'En qué va cada uno y qué sigue, con lo vencido en rojo', 'Importa tu lista de Excel en un paso', 'Toda la historia del cliente en su ficha']} />
            <MoreLink href="/inicio/contactos">Conoce Contactos</MoreLink>
          </div>
          <div className={s.mock} aria-hidden="true">
            <div className={s.mockSearch}><Ic.search />Buscar nombre o teléfono…</div>
            {[
              ['KL', 'Karen López', 'Hogar', 'Llamar por su cotización · hace 2 días', 'Cotización', s.qsWarn, true],
              ['CR', 'Constructora Ríos', 'Constructor', 'Enviar precio · hoy', 'Contactado', s.tTeal, false],
              ['AS', 'Arq. Andrea Solís', 'Arquitecto', 'Visitar la obra · mañana', 'Contactado', s.tTeal, false],
              ['HP', 'Hotel Las Palmas', 'Empresa', 'Ver cómo quedó · 18 dic', 'Cliente', s.qsOk, false],
            ].map(([ini, name, seg, next, stage, tone, late]) => (
              <div key={String(name)} className={s.mockRow}>
                <span className={`${s.av} ${s.avPlain}`}>{ini}</span>
                <span className={s.rowName}>{name}<small>{seg}</small><small className={late ? s.mockLate : undefined}>{next}</small></span>
                <em className={`${s.mockTag} ${tone}`}>{stage}</em>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sistema Comercial */}
      <section id="comercial" className={`${s.section} ${s.sectionAlt}`}>
        <div className={s.wrap}>
          <div className={s.center}>
            <h2 className={s.h2}>Cada llamada, registrada en 3 toques</h2>
            <p className={s.sub}>Tu equipo abre la app y ve a quién llamar hoy. Registra cómo le fue y Matices le sugiere cuándo volver a contactar. Pruébalo:</p>
          </div>
          <div className={s.demoWrap}><SingleDemo k="call" /></div>
          <div className={s.centerLink}><MoreLink href="/inicio/sistema-comercial">Conoce el Sistema Comercial</MoreLink></div>
        </div>
      </section>

      {/* Cotizaciones */}
      <section id="cotizaciones" className={s.section}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Cotizaciones en PDF, listas para WhatsApp</h2>
            <p className={s.sub}>Arma la cotización con tus productos y tu último precio, con tu logo, descuento e IVA. Mándala por WhatsApp o correo y queda en Oportunidades para darle seguimiento.</p>
            <Bullets items={['Importa tu catálogo de Excel y elige tus productos con su lista de precios', 'Mira la hoja tal como la recibirá tu cliente', 'Sabes cuándo la abrió', 'Aceptada, Rechazada o Vencida, a la vista', 'En todos los planes, también en Litro']} />
            <MoreLink href="/inicio/cotizaciones">Conoce Cotizaciones</MoreLink>
          </div>
          <QuoteListMock />
        </div>
      </section>

      {/* Agenda */}
      <section id="agenda" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.split} ${s.splitRev}`}>
          <div>
            <h2 className={s.h2}>Lo que toca hoy, al abrir la app</h2>
            <p className={s.sub}>Llamadas, visitas y cotizaciones que esperan respuesta, con hora. Nada se queda en un papelito.</p>
            <Bullets items={['"Para hoy" con lo vencido y lo del día', 'Recordatorios ligados al cliente y a su cotización', 'Avisos a la hora y resumen cada mañana en tu celular']} />
          </div>
          <div className={s.mock} aria-hidden="true">
            <div className={s.mockHead}><strong>Para hoy</strong><small>3 pendientes</small></div>
            {[
              ['10:00', 'Llamar a Karen López', 'Confirmar color de la sala', s.tagCall],
              ['12:30', 'Enviar precio a Constructora Ríos', 'Cotización por volumen', s.tagQuote],
              ['16:00', 'Visita a Hotel Las Palmas', 'Revisar la obra', s.tagVisit],
            ].map(([time, title, sub, tag], i) => (
              <div key={title} className={`${s.agendaRow} ${i === 0 ? s.agendaDone : ''}`}>
                <span className={`${s.agendaTime} ${tag}`}>{time}</span>
                <span className={s.rowName}>{title}<small>{sub}</small></span>
                <span className={s.agendaCheck}><Ic.check /></span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Equipo y permisos */}
      <section id="equipo" className={s.section}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Tu equipo vende. Tu base se queda en tu tienda.</h2>
            <p className={s.sub}>{`Tú y ${MAX_USERS - 1} vendedores, cada uno con su usuario. Cada vendedor trabaja sus clientes y su agenda; los administradores ven todo.`}</p>
            <Bullets items={[
              'Exportar a Excel, importar y borrar contactos: solo administradores',
              'Los vendedores no pueden seleccionar, copiar ni imprimir la información',
              'Marca de agua con el nombre de cada vendedor en su pantalla',
              'Desactiva el acceso de quien ya no trabaje contigo',
            ]} />
          </div>
          <div className={s.panels} aria-hidden="true">
            <div className={s.panel}>
              <div className={s.panelHead}><strong>Equipo</strong><small>3 de {MAX_USERS} usuarios</small></div>
              <div className={s.memberRow}><span className={`${s.av} ${s.avBrand}`}>AM</span><span>Ana Martínez</span><em className={s.roleOwner}>Administrador</em></div>
              <div className={s.memberRow}><span className={`${s.av} ${s.avCyan}`}>LH</span><span>Luis Herrera</span><em>Vendedor</em></div>
              <div className={s.memberRow}><span className={`${s.av} ${s.avAmber}`}>SR</span><span>Sofía Ramos</span><em>Vendedor</em></div>
            </div>
            <div className={`${s.panel} ${s.panelTeam}`}>
              <div className={s.panelHead}><strong>Permisos del vendedor</strong></div>
              <div className={s.permRow}><Ic.download /><span>Exportar a Excel</span><em className={s.permNo}>Solo administradores</em></div>
              <div className={s.permRow}><Ic.lock /><span>Borrar contactos</span><em className={s.permNo}>Solo administradores</em></div>
              <div className={s.permRow}><Ic.eyeOff /><span>Copiar e imprimir</span><em className={s.permNo}>Bloqueado</em></div>
              <div className={s.permRow}><Ic.contacts /><span>Atender a los clientes</span><em className={s.permYes}>Permitido</em></div>
            </div>
          </div>
        </div>
      </section>

      {/* Avisos */}
      <section id="avisos" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.split} ${s.splitRev}`}>
          <div>
            <h2 className={s.h2}>Te avisa a la hora, aunque la app esté cerrada</h2>
            <p className={s.sub}>Instálala como app en tu celular y recibe cada recordatorio a su hora y el resumen de tu día.</p>
            <Bullets items={['Recordatorios a la hora exacta, solo a quien le tocan', 'Resumen de pendientes cada mañana', 'Funciona en Android y en iPhone (agregada a la pantalla de inicio)']} />
          </div>
          <div className={s.phone} aria-hidden="true">
            <div className={s.phoneNotch} />
            <div className={s.notif}><span className={s.notifIcon}><Ic.bell /></span><div><strong>{APP_NAME} · ahora</strong><span>Llamar a Karen López para confirmar su cotización</span></div></div>
            <div className={s.notif}><span className={s.notifIcon}><Ic.calendar /></span><div><strong>{APP_NAME} · 8:00</strong><span>Hoy tienes 3 pendientes y 1 visita</span></div></div>
          </div>
        </div>
      </section>

      {/* WhatsApp y Campañas */}
      <section id="whatsapp" className={s.section}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Tu WhatsApp, con tu equipo y tus campañas</h2>
            <p className={s.sub}>En el plan Cubeta conectas el número de tu tienda: tu equipo atiende los chats desde el CRM y tú mandas promociones a tus grupos de clientes.</p>
            <Bullets items={[
              'Una bandeja para todo el equipo, con cada chat ligado a su cliente',
              'Campañas en 3 pasos, con el nombre de cada cliente',
              'Crea tus plantillas y ve si WhatsApp ya las aprobó',
              'Quién leyó y quién respondió cada campaña',
            ]} />
            <MoreLink href="/inicio/campanas">Conoce Campañas</MoreLink>
          </div>
          <ResultsMock />
        </div>
      </section>

      {/* Correo */}
      <section id="correo" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.split} ${s.splitRev}`}>
          <div>
            <h2 className={s.h2}>Tu Gmail u Outlook, dentro de tu CRM</h2>
            <p className={s.sub}>Conecta tu correo y atiéndelo junto a tus clientes, con la forma que ya conoces.</p>
            <p className={s.status}>{MAIL_SOON ? <Ic.clock /> : <Ic.check />}{MAIL_STATUS}</p>
            <Bullets items={[
              'Sabes si quien te escribe está en tus Contactos',
              'Cotiza o ponte un recordatorio desde el mismo correo',
              'Manda tus cotizaciones desde tu cuenta, con el PDF adjunto',
              'Cada quien ve solo su bandeja',
            ]} />
            <MoreLink href="/inicio/correo">Conoce Correo</MoreLink>
          </div>
          <MailClientMock />
        </div>
      </section>

      <CtaBand title="¿Lo quieres en tu tienda?" />
    </>
  )
}
