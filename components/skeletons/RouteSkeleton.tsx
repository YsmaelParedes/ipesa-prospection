/**
 * El skeleton de cada sección según la dirección. Lo usan la carga inicial de
 * la app (mientras se comprueba la sesión) y los loading.tsx de cada ruta, para
 * que siempre se vea la forma de la pantalla que va a aparecer.
 */
import { DashboardSkeleton } from './DashboardSkeleton'
import { ContactsPageSkeleton } from './ContactsSkeleton'
import { WhatsAppPageSkeleton } from './WhatsAppSkeleton'
import { CampaignsPageSkeleton } from '@/app/(app)/campanas/Skeletons'
import { TemplatesPageSkeleton } from '@/app/(app)/plantillas/Skeletons'
import { FormulasPageSkeleton } from './FormulasSkeleton'
import { ComercialPageSkeleton } from '@/app/(app)/comercial/Skeletons'
import { AgendaPageSkeleton } from '@/app/(app)/recordatorios/AgendaSkeleton'
import { SettingsPageSkeleton } from '@/app/(app)/configuracion/SettingsSkeleton'
import { QuoteEditorSkeleton, QuotesPageSkeleton } from '@/app/(app)/cotizaciones/Skeletons'
import { ProductSkeleton, ProductsPageSkeleton } from '@/app/(app)/productos/Skeletons'
import { ReportesPageSkeleton } from '@/app/(app)/reportes/Skeletons'
import { CorreoPageSkeleton } from '@/app/(app)/correo/Skeletons'
import { ObservationsPageSkeleton } from '@/app/(app)/observaciones/Skeletons'

export function RouteSkeleton({ pathname, tab }: { pathname: string; /** ?tab=: cuál de las pantallas de la sección */ tab?: string | null }) {
  const is = (base: string) => pathname === base || pathname.startsWith(`${base}/`)
  if (is('/contactos')) return <ContactsPageSkeleton />
  if (is('/comercial')) return <ComercialPageSkeleton tab={tab} />
  if (pathname.startsWith('/cotizaciones/')) return <QuoteEditorSkeleton />
  if (is('/cotizaciones')) return <QuotesPageSkeleton />
  if (pathname.startsWith('/productos/')) return <ProductSkeleton />
  if (is('/productos')) return <ProductsPageSkeleton />
  if (is('/reportes')) return <ReportesPageSkeleton tab={tab} />
  if (is('/recordatorios')) return <AgendaPageSkeleton />
  if (is('/whatsapp')) return <WhatsAppPageSkeleton />
  if (is('/correo')) return <CorreoPageSkeleton />
  if (is('/campanas')) return <CampaignsPageSkeleton />
  if (is('/plantillas')) return <TemplatesPageSkeleton />
  if (is('/configuracion')) return <SettingsPageSkeleton />
  if (is('/formulas')) return <FormulasPageSkeleton />
  if (is('/observaciones')) return <ObservationsPageSkeleton />
  return <DashboardSkeleton />
}
