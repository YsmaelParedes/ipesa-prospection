import type { Metadata } from 'next'
import { breadcrumbJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { Bullets, CtaBand, Ic, MoreLink, PageHero } from '../_ui'
import { SingleDemo } from '../demos/DemoTabs'
import s from '../inicio.module.css'

export const metadata: Metadata = pageMeta({
  title: `Base de datos de clientes para tu tienda · ${APP_NAME}`,
  description: 'Pasa tu Excel a una base de datos de clientes que sí se usa: por zonas, con su historial y a quién llamar hoy. Gratis hasta 200 clientes.',
  path: '/inicio/contactos',
})

const POINTS = [
  { icon: Ic.calendar, tone: s.tMagenta, title: 'Qué sigue con cada uno', text: 'Al lado de cada cliente ves en qué va y su siguiente paso. Lo vencido sale en rojo.' },
  { icon: Ic.phone, tone: s.tTeal, title: 'Llama o escribe desde la lista', text: 'Un toque para marcarle o abrir su WhatsApp, sin entrar a su ficha.' },
  { icon: Ic.download, tone: s.tCyan, title: 'Importa tu Excel', text: 'Sube tu lista y relaciona cada columna en un paso.' },
  { icon: Ic.grid, tone: s.tAmber, title: 'Por zonas', text: 'Ordena tu base por zona y filtra para armar tu ruta del día.' },
  { icon: Ic.chat, tone: s.tWa, title: 'WhatsApp o fijo', text: 'Se marca solo con los mensajes, o lo marcas al llamar.' },
  { icon: Ic.store, tone: s.tBrand, title: 'Para visita', text: 'Los negocios sin teléfono se guardan con su dirección para visitarlos.' },
]

export default function ContactosPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd('Contactos', '/inicio/contactos')} />
      <PageHero
        title={<>Toda tu base, <span className={s.spectrumText}>lista para vender</span></>}
        lead="Miles de contactos sin que la app se vuelva lenta: búscalos sin acentos, fíltralos por teléfono, zona o avance y mira de un vistazo qué sigue con cada uno."
      />

      <section className={`${s.section} ${s.sectionAlt}`}>
        <div className={s.wrap}>
          <div className={s.center}>
            <h2 className={s.h2}>A quién llamarle y qué sigue, en una sola lista</h2>
            <p className={s.sub}>Filtra los que tienen WhatsApp, los fijos o los que hay que visitar, y ordena por siguiente paso para empezar por lo vencido.</p>
          </div>
          <div className={s.demoWrap}><SingleDemo k="contacts" /></div>
        </div>
      </section>

      <section className={s.section}>
        <div className={s.wrap}>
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

      <section className={`${s.section} ${s.sectionAlt}`}>
        <div className={`${s.wrap} ${s.split}`}>
          <div>
            <h2 className={s.h2}>Tu base se queda en tu tienda</h2>
            <p className={s.sub}>Tu equipo atiende a los clientes, pero sacar la base es solo para administradores.</p>
            <Bullets items={[
              'Exportar a Excel, importar y borrar: solo administradores',
              'Los vendedores no pueden copiar ni imprimir la información',
              'Cada contacto con su historial de llamadas y cotizaciones',
            ]} />
            <MoreLink href="/inicio/guias/base-de-datos-de-clientes-excel">Plantilla gratis: base de clientes en Excel</MoreLink>
          </div>
          <div className={s.mock} aria-hidden="true">
            <div className={s.mockSearch}><Ic.search />Buscar nombre o teléfono…</div>
            {[
              ['José Pérez', 'Puebla · Pintor', 'WhatsApp'],
              ['Ferretería Arce', 'Atlixco · Ferretería', 'Fijo'],
              ['Ferre Materiales del Valle', 'San Andrés · Ferretería', 'Sin teléfono'],
            ].map(([name, sub, tag]) => (
              <div key={name} className={s.mockRow}><span className={s.rowName}>{name}<small>{sub}</small></span><em className={s.mockTag}>{tag}</em></div>
            ))}
          </div>
        </div>
      </section>

      <CtaBand title="Sube tu Excel y empieza hoy" />
    </>
  )
}
