import { MessageSquarePlus } from 'lucide-react'
import s from './observations.module.css'

/** Abre la ventana de Observaciones: en la barra de arriba (computadora) o a lo ancho en el menú (celular). */
export function ObservationButton({ inMenu, onClick }: { inMenu?: boolean; onClick: () => void }) {
  const button = (
    <button type="button" className={`btn btn-ghost ${inMenu ? '' : s.open}`} onClick={onClick} aria-haspopup="dialog" aria-label="Observaciones" title={inMenu ? undefined : 'Cuéntanos qué falla o qué te gustaría'}>
      <MessageSquarePlus size={17} aria-hidden="true" /><span>Observaciones</span>
    </button>
  )
  return inMenu ? <div className={s.openMenu}>{button}</div> : button
}

/** El hueco del botón mientras carga la app. */
export const ObservationButtonShape = () => (
  <span className={`btn btn-ghost ${s.open}`}><MessageSquarePlus size={17} aria-hidden="true" /><span>Observaciones</span></span>
)
