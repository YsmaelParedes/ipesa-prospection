import type { Metadata } from 'next'
import { breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { PLANS } from '@/lib/planCatalog'
import { Bullets, CtaBand, Ic, MoreLink, PageHero } from '../_ui'
import { SingleDemo } from '../demos/DemoTabs'
import { RolesDemo } from '../home/RolesDemo'
import s from '../inicio.module.css'
import h from '../home/home.module.css'

export const metadata: Metadata = pageMeta({
  title: `Equipo, metas y permisos para tu tienda de pintura · ${APP_NAME}`,
  description: 'Cada vendedor contra su meta del día y tu base de clientes protegida: exportar, importar y borrar son solo para administradores. Tú decides quién entra.',
  path: '/inicio/equipo-y-permisos',
})

const MAX_USERS = PLANS.cubeta.maxUsers
const JUMPS = [['#permisos', 'Permisos'], ['#metas', 'Metas'], ['#accesos', 'Quién entra'], ['#seguridad', 'Seguridad']]

const TEAM = [
  { initials: 'AM', name: 'Ana Martínez', role: 'Administrador', tone: s.avBrand },
  { initials: 'LH', name: 'Luis Herrera', role: 'Vendedor', tone: s.avCyan },
  { initials: 'SR', name: 'Sofía Ramos', role: 'Vendedor', tone: s.avAmber },
]

const SECURITY = [
  { icon: Ic.layers, title: 'Datos separados por tienda', text: 'Cada consulta se filtra por tu tienda en el servidor. Ninguna otra tienda puede ver tu información.' },
  { icon: Ic.key, title: 'Tu contraseña es solo tuya', text: 'La creas tú al registrarte o con tu enlace de invitación; nadie más la conoce, ni nosotros.' },
  { icon: Ic.eyeOff, title: 'Sin copias ni impresiones', text: 'Los vendedores no pueden seleccionar, copiar ni imprimir la información de tus clientes.' },
  { icon: Ic.download, title: 'Tu información es tuya', text: 'Si un día te vas, descargas todo en Excel. No borramos nada sin que lo pidas por escrito.' },
]

export default function EquipoPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd('Equipo y permisos', '/inicio/equipo-y-permisos')} />
      <PageHero
        title={<>Tu equipo vende. <span className={s.spectrumText} style={{ display: 'inline-block' }}>Tu base se queda contigo</span></>}
        lead={`Tú y hasta ${MAX_USERS - 1} personas más, cada una con su usuario. Ves cómo va cada vendedor contra su meta y decides qué puede hacer con tu información.`}
      >
        <nav className={s.jumps} aria-label="Ir a una sección">
          {JUMPS.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
      </PageHero>

      {/* Permisos */}
      <section id="permisos" className={`${h.home} ${h.section} ${h.night}`}>
        <div className={s.wrap}>
          <RolesDemo title="La misma pantalla, con distintos permisos" text="Cambia entre administrador y vendedor. Luego intenta exportar la base." />
        </div>
      </section>

      {/* Metas */}
      <section id="metas" className={s.section}>
        <div className={s.wrap}>
          <div className={s.center}>
            <h2 className={s.h2}>Cada vendedor contra su meta</h2>
            <p className={s.sub}>Llamadas y ventas del día, sin pedirle reporte a nadie. Tú pones la meta de cada quien y ellos ven su propio avance.</p>
          </div>
          <div className={s.demoWrap}><SingleDemo k="team" /></div>
          <div className={s.centerLink}><MoreLink href="/inicio/sistema-comercial">Conoce el Sistema Comercial</MoreLink></div>
        </div>
      </section>

      {/* Accesos */}
      <section id="accesos" className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Tú decides quién entra y quién sale</h2>
            <p className={s.sub}>Mandas la invitación por WhatsApp o correo y cada quien crea su contraseña. Cuando alguien ya no trabaja contigo, le quitas el acceso y sus clientes se quedan en tu tienda.</p>
            <Bullets items={[
              'Invitaciones personales que vencen en 7 días',
              'Administrador o vendedor, y lo cambias cuando quieras',
              'Repartes los clientes entre tus vendedores',
            ]} />
            <MoreLink href="/inicio/ayuda/equipo">Cómo invitar a tu equipo</MoreLink>
          </div>
          <div className={s.panels} aria-hidden="true">
            <div className={s.panel}>
              <div className={s.panelHead}><strong>Equipo</strong><small>{TEAM.length} de {MAX_USERS} usuarios</small></div>
              {TEAM.map(m => (
                <div key={m.name} className={s.memberRow}>
                  <span className={`${s.av} ${m.tone}`}>{m.initials}</span><span>{m.name}</span><em className={m.role === 'Administrador' ? s.roleOwner : undefined}>{m.role}</em>
                </div>
              ))}
            </div>
            <div className={`${s.panel} ${s.panelTeam}`}>
              <div className={s.panelHead}><strong>Permisos del vendedor</strong></div>
              <div className={s.permRow}><Ic.contacts /><span>Atender a sus clientes</span><em className={s.permYes}>Permitido</em></div>
              <div className={s.permRow}><Ic.download /><span>Exportar a Excel</span><em className={s.permNo}>Solo administradores</em></div>
              <div className={s.permRow}><Ic.lock /><span>Borrar contactos</span><em className={s.permNo}>Solo administradores</em></div>
            </div>
          </div>
        </div>
      </section>

      {/* Seguridad */}
      <section id="seguridad" className={s.section}>
        <div className={s.wrap}>
          <div className={s.center}>
            <h2 className={s.h2}>La información de tu tienda es solo de tu tienda</h2>
            <p className={s.sub}>La separación por tienda está construida desde la base de datos.</p>
          </div>
          <dl className={h.facts}>
            {SECURITY.map(it => (
              <div key={it.title}>
                <dt><it.icon aria-hidden="true" />{it.title}</dt>
                <dd>{it.text}</dd>
              </div>
            ))}
          </dl>
          <div className={s.centerLink}><MoreLink href="/inicio/ayuda/tu-informacion">Cómo cuidamos tu información</MoreLink></div>
        </div>
      </section>

      <CtaBand title="Invita a tu equipo hoy" />
    </>
  )
}
