import type { Metadata, Viewport } from 'next'
import { Manrope, Outfit } from 'next/font/google'
import { APP_NAME, APP_TAGLINE } from '@/lib/brand'
import { IS_REAL_SITE, SHARE_IMAGE, SITE_DESCRIPTION, SITE_URL } from '@/lib/site'
import { Analytics } from '@/components/Analytics'
import { THEME_SCRIPT } from '@/lib/theme'
import { FRAME_SCRIPT } from '@/lib/frameScript'
import './globals.css'

// Fuentes auto-hospedadas por Next (sin @import a Google Fonts que bloqueaba
// el primer render ni peticiones a terceros). Variables usadas en globals.css.
// Outfit: geométrica (títulos, cifras y el nombre en el logo)
const display = Outfit({
  subsets: ['latin'],
  weight: 'variable',
  variable: '--font-outfit',
  display: 'swap',
})
const body = Manrope({
  subsets: ['latin'],
  weight: 'variable',
  variable: '--font-manrope',
  display: 'swap',
})

export const metadata: Metadata = {
  // Con esto, las direcciones relativas (canonical, imágenes) salen completas
  metadataBase: new URL(SITE_URL),
  ...(IS_REAL_SITE ? {} : { robots: { index: false, follow: false } }),
  title: `${APP_NAME} · ${APP_TAGLINE}`,
  description: SITE_DESCRIPTION,
  applicationName: APP_NAME,
  openGraph: { type: 'website', siteName: APP_NAME, locale: 'es_MX', title: `${APP_NAME} · ${APP_TAGLINE}`, description: SITE_DESCRIPTION, url: '/', images: [SHARE_IMAGE] },
  twitter: { card: 'summary_large_image', title: `${APP_NAME} · ${APP_TAGLINE}`, description: SITE_DESCRIPTION, images: [SHARE_IMAGE.url] },
  // Search Console: el código lo da Google al agregar el sitio (variable de Amplify, opcional)
  ...(process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION } } : {}),
  manifest: '/manifest.json',
  icons: { apple: { url: '/apple-touch-icon.png', sizes: '180x180' } },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: APP_NAME,
  },
  // Next ya emite mobile-web-app-capable; iOS < 16.4 necesita el prefijo apple-
  other: { 'apple-mobile-web-app-capable': 'yes' },
}

export const viewport: Viewport = {
  themeColor: '#E50A26',
  width: 'device-width',
  initialScale: 1,
  // Permite usar env(safe-area-inset-*) en la barra inferior del iPhone
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: THEME_SCRIPT y FRAME_SCRIPT ponen data-* antes de que React hidrate
    <html lang="es" className={`${display.variable} ${body.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: FRAME_SCRIPT }} />
      </head>
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  )
}
