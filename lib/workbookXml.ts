/** Lo que comparten las hojas (lib/workbook) y las gráficas (lib/workbookCharts) al escribir su XML. */

/** La letra de los archivos: está en Windows, Mac y celulares. */
export const FONT = 'Arial'

/** Los caracteres de control que XML no acepta romperían el archivo entero (llegan en textos pegados o de WhatsApp). */
export const clean = (s: string) => s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
export const esc = (s: string) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Ancho aproximado de un texto en la letra del archivo, en caracteres de Excel. */
export function textWidth(s: string): number {
  let w = 0
  for (const ch of s) w += /[MWmw@%]/.test(ch) ? 1.45 : /[A-ZÁÉÍÓÚÑ&]/.test(ch) ? 1.2 : /[iljtfrI.,:;'|()\s-]/.test(ch) ? 0.55 : 1
  return w
}
