import { GMAIL_OPEN_TO_ALL, MAIL_OPEN_TO_ALL } from '@/lib/mailAccess'

/**
 * Lo que el sitio puede prometer de Correo. Sale de las mismas banderas que
 * abren la sección en el CRM: mientras una tienda nueva no la tendría, el sitio
 * dice «Muy pronto»; al abrirla, los textos cambian solos.
 */
export const MAIL_SOON: boolean = !MAIL_OPEN_TO_ALL
export const GMAIL_SOON: boolean = !GMAIL_OPEN_TO_ALL

/** El aviso corto: en la página de Correo, en la portada y en Funciones. */
export const MAIL_STATUS = MAIL_SOON
  ? 'Muy pronto en el plan Cubeta'
  : GMAIL_SOON ? 'Incluido en Cubeta con Outlook. Gmail, muy pronto' : 'Incluido en el plan Cubeta'
