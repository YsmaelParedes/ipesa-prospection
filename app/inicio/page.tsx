import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { organizationJsonLd, pageMeta } from '@/lib/site'
import { JsonLd } from '@/components/JsonLd'
import { APP_NAME } from '@/lib/brand'
import { TRIAL_DAYS } from '@/lib/planCatalog'
import { EVENTS, trackAttrs } from '@/lib/analytics'
import { getPublicPriceTable } from '@/lib/publicPrices'
import { GMAIL_SOON, MAIL_SOON } from './correo/availability'
import { DayDemo } from './home/DayDemo'
import { HomePlans } from './home/HomePlans'
import { LeakCalc } from './home/LeakCalc'
import { RolesDemo } from './home/RolesDemo'
import { ToolTiles } from './home/ToolTiles'
import s from './inicio.module.css'
import h from './home/home.module.css'
import { SalesWhatsApp } from './_ui'

export const metadata: Metadata = pageMeta({
  title: `${APP_NAME} · CRM y sistema de ventas para tiendas de pintura`,
  description: 'El CRM para tiendas de pintura: a quién llamar hoy, cotizaciones con seguimiento, metas por vendedor y tu base de clientes por zonas. Empieza gratis.',
  // /inicio es la misma página que la portada "/": Google guarda solo "/"
  path: '/',
})

/* Inicio del sitio de presentación: lo ve quien entra a "/" sin sesión (ver proxy.ts). */

const MAIL_TEXT = MAIL_SOON ? 'Tu Gmail u Outlook junto a tus clientes, muy pronto.'
  : GMAIL_SOON ? 'Tu Outlook junto a tus clientes. Gmail, muy pronto.'
  : 'Tu Gmail u Outlook junto a tus clientes.'

const STEPS = [
  { text: 'Crea tu cuenta en un minuto', tone: h.end1 },
  { text: 'Sube tu lista de Excel', tone: h.end2 },
  { text: 'Invita a tu equipo por WhatsApp', tone: h.end3 },
]

// Los precios de Stripe van en el HTML (y en los datos estructurados): se regenera cada hora
export const revalidate = 3600

export default async function LandingPage() {
  const priceTable = await getPublicPriceTable()
  return (
    <div className={h.home}>
      <JsonLd data={organizationJsonLd(priceTable?.monthly ?? null)} />

      {/* ── Un día en tu tienda ── */}
      <section className={h.first}>
        <div className={s.wrap}>
          <div className={h.top}>
            <h1 className={h.h1}>El CRM hecho para tiendas de pintura</h1>
            <div>
              <p>Tu equipo sabe a quién llamar hoy y tú ves cómo va la venta. Vive un día completo aquí abajo, sin crear cuenta.</p>
              <div className={h.topCta}>
                <Link href="/registro" className={`${h.btn} ${h.btnRed}`} {...trackAttrs(EVENTS.signupClick, { donde: 'hero' })}>Crear cuenta gratis</Link>
                <span>Sin tarjeta</span>
              </div>
            </div>
          </div>
          <DayDemo />
        </div>
      </section>

      {/* ── Permisos ── */}
      <section id="equipo" className={`${h.section} ${h.night}`}>
        <div className={s.wrap}>
          <RolesDemo title="Tu equipo vende. Tu base se queda en tu tienda." text="Cambia de usuario y mira la misma pantalla con otros ojos." />
          <Link href="/inicio/equipo-y-permisos" className={h.nightLink}>Conoce Equipo y permisos<ArrowRight aria-hidden="true" /></Link>
        </div>
      </section>

      {/* ── Lo que se queda sin seguimiento ── */}
      <section id="cuenta" className={h.section}>
        <div className={s.wrap}><LeakCalc initial={priceTable} /></div>
      </section>

      {/* ── Las demás herramientas ── */}
      <section id="mas" className={`${h.section} ${h.sectionNext}`}>
        <div className={s.wrap}>
          <h2 className={`${h.h2} ${h.tilesTitle}`}>Lo demás que usas en el día. Pruébalo también.</h2>
          <ToolTiles mailText={MAIL_TEXT} />
        </div>
      </section>

      {/* ── Planes ── */}
      <section id="planes" className={`${h.section} ${h.gray}`}>
        <div className={s.wrap}><HomePlans initial={priceTable} /></div>
      </section>

      {/* ── Cierre ── */}
      <section id="empieza" className={h.section}>
        <div className={s.wrap}>
          <h2 className={`${h.h2} ${h.endTitle}`}>Empieza hoy</h2>
          <ol className={h.end}>
            {STEPS.map(st => <li key={st.text} className={st.tone}>{st.text}</li>)}
          </ol>
          <Link href="/registro" className={h.endCta} {...trackAttrs(EVENTS.signupClick, { donde: 'banda-final' })}>Crear cuenta gratis<ArrowRight aria-hidden="true" /></Link>
          <p className={h.endNote}>Sin tarjeta. Incluye {TRIAL_DAYS} días de Cubeta y después eliges.</p>
          <SalesWhatsApp donde="banda-final" className={s.ctaWa}>¿Tienes dudas? Escríbenos por WhatsApp</SalesWhatsApp>
        </div>
      </section>
    </div>
  )
}
