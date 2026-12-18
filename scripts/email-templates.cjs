/**
 * Correos de acceso que manda Amplify (email-templates/): se arman con el
 * mismo diseño que los demás correos (lib/emailLayout.ts). Después de cambiar
 * el diseño o estos textos:
 *   node scripts/email-templates.cjs
 * tests/email-layout.test.cjs revisa que los archivos estén al día. Cada uno
 * empieza con su asunto ({{!subject: …}}) y lleva un solo enlace de Amplify.
 */
require('../tests/register-typescript.cjs')
const fs = require('node:fs')
const path = require('node:path')
const { emailButton, emailLayout, emailNote, emailText, emailTitle } = require('../lib/emailLayout.ts')

const TEMPLATES = {
  verification: {
    subject: 'Confirma tu correo en Matices',
    title: 'Confirma tu correo',
    text: '¡Bienvenido a Matices! Confirma tu correo para activar tu cuenta y empezar a usar el CRM de tu tienda.',
    button: ['{{confirmationUrl}}', 'Confirmar mi correo'],
    note: 'Si no creaste una cuenta en Matices, ignora este mensaje.',
  },
  resetPassword: {
    subject: 'Restablece tu contraseña de Matices',
    title: 'Restablece tu contraseña',
    text: 'Recibimos una solicitud para cambiar la contraseña de tu cuenta de Matices.',
    button: ['{{resetUrl}}', 'Crear nueva contraseña'],
    note: 'El enlace caduca en una hora. Si no lo pediste, ignora este mensaje: tu contraseña no cambiará.',
  },
}

const DIR = path.join(__dirname, '..', 'email-templates')

/** { 'verification.html': '…', … } */
function render() {
  return Object.fromEntries(Object.entries(TEMPLATES).map(([name, t]) => [
    `${name}.html`,
    `{{!subject: ${t.subject}}}\n${emailLayout({
      title: t.subject, brand: 'matices', preheader: t.text,
      body: [emailTitle(t.title), emailText(t.text, 24), emailButton(...t.button), emailNote(t.note)].join('\n'),
    })}\n`,
  ]))
}

if (require.main === module) {
  for (const [file, html] of Object.entries(render())) fs.writeFileSync(path.join(DIR, file), html)
  console.log('email-templates/ al día')
}

module.exports = { render, DIR }
