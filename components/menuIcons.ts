import type { ComponentType, CSSProperties } from 'react'
import {
  CalendarDays, ChartColumn, CircleDollarSign, ContactRound, FileText, House, LayoutTemplate, Mail, Megaphone, MessageSquarePlus, Package, Palette, PhoneCall, Settings,
} from 'lucide-react'
import { WhatsAppIcon } from '@/components/icons'
import type { MenuPageId } from '@/lib/menu'

/** El ícono de cada pantalla: el menú, la barra del celular y las demos del sitio. */
export const MENU_ICONS: Record<MenuPageId, ComponentType<{ className?: string; style?: CSSProperties }>> = {
  inicio: House, contactos: ContactRound, oportunidades: CircleDollarSign, cotizaciones: FileText, productos: Package,
  hoy: PhoneCall, agenda: CalendarDays,
  conversaciones: WhatsAppIcon, correo: Mail, campanas: Megaphone, plantillas: LayoutTemplate,
  reportes: ChartColumn, formulas: Palette, observaciones: MessageSquarePlus, configuracion: Settings,
}
