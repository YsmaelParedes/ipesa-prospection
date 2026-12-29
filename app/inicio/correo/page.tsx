import type { Metadata } from 'next'
import { breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { Bullets, CtaBand, Ic, MoreLink, PageHero, SectionHead } from '../_ui'
import { SingleDemo } from '../demos/DemoTabs'
import { MAIL_SOON, MAIL_STATUS } from './availability'
import { MailClientMock, MailConnectMock } from './mocks'
import s from '../inicio.module.css'

export const metadata: Metadata = pageMeta({
  title: `Correo en tu CRM: Gmail y Outlook · ${APP_NAME}`,
  // Hasta 160 caracteres: Google corta las descripciones más largas
  description: `Atiende tu Gmail u Outlook junto a tus clientes: responde, cotiza y agenda desde el mismo correo. ${MAIL_STATUS}.`,
  path: '/inicio/correo',
})

const JUMPS = [['#bandeja', 'Tu bandeja'], ['#clientes', 'Tus clientes'], ['#privacidad', 'Solo tuyo']]

const POINTS = [
  { icon: Ic.undo, tone: s.tBrand, title: 'Deshacer un envío', text: '¿Se te fue sin el archivo? Tienes unos segundos para detenerlo y corregirlo.' },
  { icon: Ic.clock, tone: s.tAmber, title: 'Programar y posponer', text: 'Escríbelo hoy y que salga mañana temprano. O pospón un correo y regresa a tu bandeja el día que te sirve.' },
  { icon: Ic.layers, tone: s.tTeal, title: 'No pierdes lo que escribes', text: 'El correo sigue abierto aunque cambies de sección y se guarda como borrador.' },
  { icon: Ic.contacts, tone: s.tCyan, title: 'Solo de tus clientes', text: 'Con un filtro dejas en la lista los correos de quienes están en tus Contactos.' },
  { icon: Ic.pen, tone: s.tMagenta, title: 'Tu firma y tu respuesta automática', text: 'La firma sale en cada correo. Si vas a estar fuera, Matices le avisa a quien te escriba.' },
  { icon: Ic.users, tone: s.tBlue, title: 'Cada quien con su cuenta', text: `Cada persona de tu equipo conecta la suya. ${MAIL_STATUS}.` },
]

export default function CorreoPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd('Correo', '/inicio/correo')} />
      <PageHero
        title={<>Tu Gmail u Outlook, <span className={s.spectrumText}>junto a tus clientes</span></>}
        lead="Conecta tu correo y atiéndelo sin salir de Matices. Si quien te escribe ya es tu cliente, lo ves al momento y le cotizas desde ahí."
      >
        <p className={s.status}>{MAIL_SOON ? <Ic.clock /> : <Ic.check />}{MAIL_STATUS}</p>
        <nav className={s.jumps} aria-label="Ir a una sección">
          {JUMPS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
      </PageHero>

      {/* La bandeja */}
      <section id="bandeja" className={`${s.section} ${s.sectionAlt}`}>
        <div className={s.wrap}>
          <SectionHead
            title="Se ve como el correo que ya usas"
            sub="Si conectas Gmail, se ve como Gmail. Si conectas Outlook, se ve como Outlook. No hay nada nuevo que aprender."
          />
          <div className={s.demoWrap}><SingleDemo k="mail" /></div>
        </div>
      </section>

      <section className={s.section}>
        <div className={s.wrap}>
          <SectionHead title="Lo que ya usas de tu correo, sin salir de tu CRM" />
          <div className={s.features}>
            {POINTS.map(p => (
              <div key={p.title} className={s.feature}>
                <span className={`${s.featureIcon} ${p.tone}`}><p.icon /></span>
                <h3>{p.title}</h3>
                <p>{p.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Con tus clientes */}
      <section id="clientes" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Del correo a la cotización, sin copiar datos</h2>
            <p className={s.sub}>Un cliente te pide precio por correo. Tocas «Cotizar», la cotización se abre con su nombre y la mandas desde tu cuenta, con el PDF adjunto.</p>
            <Bullets items={[
              'Al abrir el correo sabes si la persona está en tus Contactos, con su ficha a un toque',
              '«Agenda» crea un recordatorio con el asunto del correo',
              'En la ficha del cliente ves los últimos correos que se mandaron',
              'El botón Correo del Sistema Comercial abre un mensaje listo para ese cliente',
            ]} />
            <MoreLink href="/inicio/cotizaciones">Conoce Cotizaciones</MoreLink>
          </div>
          <MailClientMock />
        </div>
      </section>

      {/* Privacidad */}
      <section id="privacidad" className={s.section}>
        <div className={`${s.wrap} ${s.split} ${s.splitRev}`}>
          <div>
            <h2 className={s.h2}>Tu correo es solo tuyo</h2>
            <p className={s.sub}>Trabajar en equipo no es compartir tu bandeja. Cada quien conecta su cuenta y nadie más de la tienda la ve.</p>
            <Bullets items={[
              'Das permiso en la ventana de Google o de Microsoft: Matices nunca ve tu contraseña',
              'No vendemos tus correos ni los usamos para publicidad o para entrenar inteligencia artificial',
              'Desconectas tu cuenta cuando quieras y borramos lo guardado en 30 días o menos',
            ]} />
            <MoreLink href="/privacidad#correo">Cómo cuidamos tu correo</MoreLink>
          </div>
          <MailConnectMock />
        </div>
        <p className={s.finePrint}>
          Gmail y Google Workspace son marcas de Google; Outlook, Hotmail y Microsoft 365 son marcas de Microsoft.
          Matices se conecta con tu permiso y no está afiliado a ninguna de las dos empresas.
        </p>
      </section>

      <CtaBand />
    </>
  )
}
