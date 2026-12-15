/**
 * Antes de pintar, anota en <html> cómo va el marco de la app en este equipo
 * (lib/appFrame.ts): el menú escondido o, en la ventana de Correo, solo el
 * correo. Los estilos (app/globals.css) salen de ahí, así la app en gris ya
 * tiene la forma correcta y nada brinca al cargar. Va aparte de appFrame.ts
 * porque app/layout.tsx corre en el servidor.
 */
export const RAIL_KEY = 'crm:menu:rail'
/** Nombre de la ventana de Correo: con él se abre, se vuelve a encontrar y sabe que es ella. */
export const MAIL_WINDOW = 'matices-correo'
/** Lo mismo, guardado en la ventana: al conectar una cuenta el navegador le puede borrar el nombre. */
export const MAIL_KEY = 'crm:correo:ventana'

/** Corre en <head> durante la carga (como THEME_SCRIPT). */
export const FRAME_SCRIPT = `(function(){try{var h=document.documentElement;if(localStorage.getItem(${JSON.stringify(RAIL_KEY)})==='1')h.setAttribute('data-menu','rail');if(window.name===${JSON.stringify(MAIL_WINDOW)}||sessionStorage.getItem(${JSON.stringify(MAIL_KEY)})==='1'){sessionStorage.setItem(${JSON.stringify(MAIL_KEY)},'1');if(location.pathname==='/correo')h.setAttribute('data-ventana','correo')}}catch(e){}})()`
