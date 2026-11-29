import { HelpSidebar } from './HelpSidebar'
import s from '../inicio.module.css'
import a from './ayuda.module.css'

/* Centro de ayuda: menú de temas a la izquierda, la página al centro y «En esta página» a la derecha. */
export default function AyudaLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={a.shell}>
      <div className={`${s.wrap} ${a.grid}`}>
        <HelpSidebar />
        {children}
      </div>
    </div>
  )
}
