# Seguridad — Matices

**Última puesta al día:** 16 de diciembre de 2026, al mudar Matices a AWS. Las dos revisiones
de abajo son de octubre de 2026, con Supabase y Vercel: sus correcciones siguen en el código y
en la base.
**Alcance:** rutas de `app/api/*`, `proxy.ts`, páginas y componentes, configuración (Next.js
y Amplify), dependencias, base de datos, cuentas y archivos, integración con WhatsApp Cloud
API y Web Push, y el aislamiento entre tiendas.

## Modelo de seguridad

### Aislamiento entre tiendas

- **Una tienda nunca ve datos de otra.** Cada tabla de negocio tiene `store_id` y cada ruta
  de la API obtiene la tienda con `requireStore()` (`lib/storeContext.ts`): sesión válida
  (comprobada con el servicio de cuentas), membresía **activa** en `store_members`, rol
  suficiente, módulo encendido y, para escrituras, tienda con acceso completo. Todas las consultas filtran por ese
  `store_id`; ningún id que mande el navegador se usa sin comprobar que sea de la tienda.
- **La base también lo impide**: llaves foráneas compuestas `(store_id, id)` entre contactos,
  leads, actividades, recordatorios y mensajes, así que un registro no puede apuntar a datos
  de otra tienda aunque hubiera un error en el código.
- **La tienda activa es solo una preferencia** (cookie `crm_store`, `httpOnly`): se valida
  contra las membresías en cada petición; cambiarla a mano no da acceso a nada.
- **Roles por tienda**: administrador y vendedor. Nadie puede cambiar su propio acceso. En
  Litro solo entra el administrador principal (quien creó la tienda o el administrador más
  antiguo).
- **Invitaciones**: token aleatorio de 256 bits que solo se muestra una vez (en la base queda
  su SHA-256), ligado a un correo, con vencimiento de 7 días, revocable y de un solo uso.
- **Credenciales de WhatsApp por tienda** cifradas con AES-256-GCM
  (`CREDENTIALS_ENCRYPTION_KEY`) usando el id de la tienda como dato autenticado: un valor
  copiado de otra tienda no se puede descifrar. Nunca regresan al navegador.
- **Webhooks por tienda** (`/api/webhooks/whatsapp/<clave>`): firma HMAC verificada con el
  App Secret de esa tienda; los eventos se guardan solo si el `phone_number_id` coincide con
  el número de esa tienda.
- **Solo consulta** en tiendas suspendidas o canceladas: las escrituras responden `402`. Al vencer la prueba o el pago la tienda no se bloquea: baja a Litro.
- **Registro abierto con límites**: `/api/auth/register` crea la cuenta (con Turnstile y límite
  de intentos) y `POST /api/stores` solo deja abrir una tienda a una cuenta que todavía no
  pertenece a ninguna (una sola tienda por cuenta; nace en Litro). El límite de usuarios y de
  administradores del plan se valida en el servidor al invitar, nombrar administradores y
  reactivar usuarios.
- **Observaciones**: las manda cualquier miembro activo de una tienda y solo las lee quien
  opera la plataforma (`platform_admins`, `requireOperator()` en `lib/operators.ts`); a los
  demás la API les responde `404`, también a quien la mandó. Las fotos se guardan en el almacén
  privado, se sirven solo por esa ruta y se borran 90 días después de cerrarla. El tipo de
  imagen se comprueba por su contenido y hay un tope de 20 al día por persona.
- **Sin panel de la plataforma**: no existe `/admin` ni `/api/platform/*`. Las tablas y
  funciones que solo toca el servidor (`store_payments`, `platform_events`,
  `record_store_payment`, `void_store_payment`, `accept_store_invitation`) no tienen permisos
  para `anon` ni `authenticated`. Aceptar una invitación es una sola transacción con la tienda
  bloqueada: revisa el plan vigente (lugares y administradores), marca el enlace y crea la
  membresía.
- **Contraseñas**: cambiarla desde la app exige la actual; desde un enlace de recuperación se
  permite durante 15 minutos y el enlace sirve una sola vez. Al cambiarla se cierran las demás
  sesiones. Las que aparecen en filtraciones conocidas se rechazan (`lib/accounts/leakedPassword.ts`).
- **Verificación en dos pasos** opcional, con app de códigos (`/verificacion`).

### Base

- **El navegador nunca toca las tablas.** Toda lectura y escritura pasa por `app/api/*`, que
  entra a la base como `service_role`. `anon` y `authenticated` no tienen ningún privilegio sobre
  `public` (ni sobre objetos futuros); RLS está activo en todas las tablas y las tablas por
  usuario tienen políticas "solo tus filas" como segunda barrera.
- **El servidor no guarda llaves de AWS.** A la base, a las cuentas y a los archivos entra con
  la firma temporal de su propio rol.
- **Sesión validada en cada ruta** contra el servicio de cuentas, no con la cookie sola.
  `proxy.ts` solo decide redirecciones de páginas. El registro directo está cerrado
  (`disableSignUp`): las cuentas las crea el servidor, con Turnstile y límites.
- **Archivos privados.** El almacén no es público: el navegador sube cada archivo con un
  permiso firmado para ese archivo y por 15 minutos, y los ve desde Matices o con un enlace
  firmado que vence. Se revisan los bytes reales, no solo la extensión.
- **Validación por lista blanca** (`lib/validation.ts`): cada ruta declara los campos
  permitidos, su tipo y su longitud; lo demás se descarta (sin asignación masiva). Los
  errores internos se registran en el servidor y al cliente le llega un mensaje genérico.
- **Webhooks y tareas autenticados**: firma HMAC-SHA256 de Meta (`X-Hub-Signature-256`) y de
  Stripe, comparadas en tiempo constante. El reloj de las tareas (Worker de Cloudflare) usa una
  llave aleatoria de 256 bits; la base guarda solo su SHA-256 (`cron_keys`, solo
  `service_role`) y sin llave válida la tarea no corre.
- **Cortafuegos** (AWS WAF, `scripts/aws/firewall.mjs`): las protecciones administradas de AWS.
  Las cuatro reglas que leen el cuerpo del mensaje solo cuentan, porque detenían correos y
  mensajes legítimos; de eso se encargan la validación de cada ruta y la CSP.
- **Cabeceras** definidas en un solo lugar (`next.config.ts`): CSP estricta (sin
  `unsafe-eval` en producción, `object-src 'none'`, `frame-ancestors 'none'`), HSTS con
  preload, COOP, `nosniff`, `X-Frame-Options: DENY`, Permissions-Policy restrictiva y sin
  `X-Powered-By`.
- **CSRF**: cookies de sesión `SameSite=Lax` y, además, `proxy.ts` rechaza con 403 cualquier
  escritura a `/api/*` cuyo `Origin` no sea el propio dominio.
- **Límites de peticiones**: los de acceso (inicio de sesión, registro, correos) se llevan en la
  base y los comparten todos los servidores (`limitShared`): 10 intentos por IP y 8 por cuenta
  cada 15 minutos. Además, `proxy.ts` pone topes por persona y por IP en `/api/*`, en memoria.
  Webhooks y tareas quedan fuera porque van firmados. La IP la da CloudFront
  (`cloudfront-viewer-address`), no una cabecera que el visitante pueda inventar.

## Revisión multi-tienda (2026-10-02)

Revisión adversarial del aislamiento entre tiendas, roles, invitaciones, webhooks y flujos de
acceso. Hallazgos y correcciones:

| # | Severidad | Hallazgo | Corrección |
|---|---|---|---|
| 1 | **Alta** | El webhook compartido aceptaba eventos sin firma si faltaba `WHATSAPP_APP_SECRET`, y los repartía a cualquier tienda por `phone_number_id`: se podían inyectar mensajes falsos o dar de baja contactos de otra tienda. | Falla cerrado sin el secreto y solo atiende el número del servidor. Las demás tiendas solo reciben eventos en su webhook propio, firmado con su App Secret. |
| 2 | Media | `safeNext` dejaba pasar `/\t/otro.com` (el navegador quita tabuladores) y rutas que al normalizarse quedan como `//otro.com`: redirección abierta tras iniciar sesión o abrir un enlace. | Se rechazan espacios, controles y `\`; la ruta se normaliza con `URL` y se vuelve a validar el origen. |
| 3 | Baja/Media | Un administrador podía reemplazar las credenciales de WhatsApp de la tienda por las de su propia cuenta de Meta. | Conectar o cambiar el número es solo del dueño (API y pantalla). |
| 4 | Baja | Rutas de `/api` terminadas en una extensión (`…/2221234567.png`) se saltaban el CSRF y el límite de peticiones del proxy. | El proxy siempre corre en `/api/:path*`; el parámetro de teléfono solo acepta dígitos. |
| 5 | Baja | Una invitación creaba la cuenta ya confirmada sin probar que el invitado controla ese correo; las invitaciones de un administrador seguían vigentes después de quitarlo; un administrador podía cancelar o rebajar invitaciones de administrador del dueño. | La cuenta de un invitado nace sin confirmar y la invitación se acepta al volver con el correo confirmado; al quitar, desactivar o bajar de rol a alguien se revocan sus invitaciones; las invitaciones de administrador solo las toca el dueño. |
| 6 | Baja | Con una sesión robada se podía llamar directo a Supabase Auth para cambiar la contraseña sin la actual. | Activar *Secure password change* en Supabase (acción manual). |
| 7 | Baja | El cron de recordatorios avisaba a usuarios que ya no estaban en la tienda o de tiendas suspendidas; cerrar sesión no daba de baja las notificaciones del dispositivo. | El cron solo avisa a miembros activos de tiendas vigentes; cerrar sesión elimina la suscripción push del dispositivo. |
| 8 | Baja | Borrar respuestas rápidas no respetaba el modo solo consulta; abrir un chat desde un enlace externo lo marcaba como leído. | `write` en esa ruta; marcar como leído requiere un encabezado que solo manda la bandeja. |

Las membresías y el estado de la suscripción se consultan en cada petición, sin caché de
autorización entre peticiones. Aceptar invitaciones, cambiar roles, reactivar y eliminar
miembros comparten un bloqueo de tienda en la base. La aceptación verifica también el
correo confirmado y los permisos vigentes de quien emitió la invitación.

Las pruebas y campañas de WhatsApp reservan su cuota y su registro antes de llamar a Meta.
Las peticiones paralelas comparten el límite; los errores de red con resultado incierto
conservan la reserva. El proxy multimedia y los cuerpos JSON/webhook tienen límites de bytes.
Los destinos push se restringen a proveedores de navegadores tanto al registrar como al enviar.
Los borradores de chat pertenecen al usuario, tienda y teléfono; se eliminan al cerrar sesión.

## Hallazgos y correcciones (2026-10-02)

| # | Severidad | Hallazgo | Corrección |
|---|---|---|---|
| 1 | **Crítica** | El rol se leía de `user_metadata`, que cada usuario puede modificar desde el navegador con `supabase.auth.updateUser()`. Cualquier empleado podía volverse admin: ver los leads de todos, gestionar usuarios y mandar campañas desde el número del negocio. | El rol se lee solo de `app_metadata` (servidor y cliente). Migración que copia los admins existentes; el endpoint de usuarios escribe en `app_metadata` y limpia el valor viejo. |
| 2 | **Alta** | El webhook de WhatsApp aceptaba cualquier `POST` sin verificar la firma de Meta: se podían inyectar chats falsos, dar de baja contactos, alterar estados de entrega y disparar notificaciones al equipo. | Verificación HMAC-SHA256 del cuerpo crudo con `WHATSAPP_APP_SECRET` y comparación en tiempo constante. |
| 3 | **Alta** | `anon` tenía `INSERT/UPDATE/DELETE/TRUNCATE` en 5 tablas (`TRUNCATE` no pasa por RLS): la API REST de Supabase era una puerta trasera que se saltaba todas las reglas de la app. | `REVOKE ALL` a `anon`/`authenticated` en tablas, secuencias y funciones, también para objetos futuros. |
| 4 | **Alta** | `xlsx@0.18.5` con Prototype Pollution y ReDoS sin parche en npm (GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9). | Actualizado a SheetJS 0.20.3 desde el CDN oficial. `npm audit`: 0 vulnerabilidades. |
| 5 | Media | Con `CRON_SECRET` sin configurar, `/api/cron/reminders` quedaba abierto a cualquiera (comparación además no constante). | Falla cerrado + `timingSafeEqual`. |
| 6 | Media | Sin `SUPABASE_SERVICE_KEY` el servidor caía en silencio a la anon key. | Error explícito al arrancar la ruta; sin respaldo inseguro. |
| 7 | Media | El bucket público `whatsapp-media` aceptaba cualquier tipo y tamaño (p. ej. SVG/HTML con scripts). | Storage limitado a JPEG/PNG de 5 MB y la API valida los bytes reales del archivo (no solo el `Content-Type`). |
| 8 | Media | Cualquier usuario podía borrar o crear catálogos (tipos de cliente, canales). | Escritura de catálogos solo para admin. |
| 9 | Media | Dos CSP distintas (en `vercel.json` y `next.config.ts`) se aplicaban a la vez y sin `object-src`. | Una sola fuente de cabeceras, CSP revisada. |
| 10 | Baja | Next.js anterior a 16.3.1 con PostCSS vulnerable (GHSA-qx2v-qp2m-jg93). | Next.js 16.3.8. |
| 11 | Baja | Varias rutas devolvían `error.message` de la base al cliente y aceptaban campos sin límite de longitud. | `serverError()` genérico + esquemas con límites en todas las rutas de escritura. |
| 12 | Baja | Archivo local de Claude Code (`.claude/settings.local.json`) versionado con un token de la API DENUE de INEGI. | Sacado del repositorio e ignorado. **Rotar el token** (ver abajo). |

También se corrigió el cron, que comparaba la hora local de México guardada en
`reminder_date` contra la hora UTC (avisos con 6 h de desfase), y la normalización de
teléfonos que partía una misma conversación de WhatsApp en dos.

## Acciones manuales pendientes

1. **Rotar el token de INEGI DENUE**: quedó en el historial de git aunque el archivo ya no
   esté en el repositorio.
2. **Guardar las llaves** de AWS en un administrador de contraseñas y borrar el archivo con el
   que se cargaron (ver [docs/operacion-aws.md](docs/operacion-aws.md)).

## Reportar un problema

Escribe al administrador del proyecto. No abras issues públicos con detalles de una
vulnerabilidad.
