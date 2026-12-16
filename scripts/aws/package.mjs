// Último paso de `deploy.build` (amplify.jsonc): ajusta el paquete que arma
// @aws-amplifygen3/adapter-nextjs (versión fija en package.json) para que
// Matices se sienta igual que en Vercel. Tal como sale del adaptador 1.1.0:
//
//   · Nada va comprimido, ni lo hace la red de Amplify: la portada baja 1 MB
//     de código en vez de 300 KB. Y a un archivo guardado no se le puede poner
//     el encabezado content-encoding (la red lo quita).
//   · Las pantallas fijas salen de un archivo .html para cualquier petición.
//     Next pide la misma dirección con el encabezado `rsc` al cambiar de
//     sección; recibe HTML y recarga la pantalla completa.
//   · Ese .html se queda una hora en el navegador: después de publicar, la
//     gente seguiría viendo la versión anterior.
//
// Aquí se enciende la compresión de Next y esas páginas, el código y los
// estilos los contesta Next. La red guarda cada respuesta (con y sin
// comprimir, página y cambio de sección), así que el servidor casi no trabaja.
//
// Si el adaptador cambia de forma, la publicación falla aquí y se nota.
import fs from 'node:fs'
import path from 'node:path'

const CODE = '^/_next/static/.*\\.(?:js|css)$'

export function tunePackage(manifest, server) {
  if (server.split('"compress":false').length !== 2) throw new Error('El servidor ya no trae "compress":false una sola vez')
  const next = { kind: 'compute', computeName: 'default' }, stored = { kind: 'static' }
  let pages = 0, code = 0
  const routes = manifest.routes.flatMap(route => {
    if (route.target?.kind === 'rewrite' && route.target.targetUri?.endsWith('.html')) {
      pages++
      return [{ ...route, target: next, fallback: stored }]
    }
    if (route.source === '^/_next/static/.*$' && route.target?.kind === 'static') {
      code++
      return [{ ...route, source: CODE, target: next }, route]
    }
    return [route]
  })
  if (!pages || code !== 1) throw new Error(`Las rutas cambiaron (${pages} páginas, ${code} de código)`)
  return { manifest: { ...manifest, routes }, server: server.replace('"compress":false', '"compress":true'), pages }
}

if (import.meta.main) {
  const out = path.resolve(process.argv[2] ?? '.amplify')
  const manifestFile = path.join(out, 'deployment-manifest.json'), serverFile = path.join(out, 'compute/default/server.cjs')
  const code = fs.readdirSync(path.join(out, 'compute/default/.next/static'), { recursive: true }).filter(f => /\.(?:js|css)$/.test(f))
  if (!code.length) throw new Error('El servidor no lleva el código de /_next/static')
  const tuned = tunePackage(JSON.parse(fs.readFileSync(manifestFile, 'utf8')), fs.readFileSync(serverFile, 'utf8'))
  fs.writeFileSync(manifestFile, JSON.stringify(tuned.manifest))
  fs.writeFileSync(serverFile, tuned.server)
  console.log(`[matices] ${tuned.pages} páginas y ${code.length} archivos de código los contesta Next, comprimidos`)
}
