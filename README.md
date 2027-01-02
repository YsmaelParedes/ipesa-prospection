# Matices

CRM en la nube para **tiendas de pintura** (producción: **https://www.matices.app**): contactos,
Sistema Comercial (seguimiento de cada contacto), cotizaciones, productos, agenda con avisos
push, reportes, correo (Gmail u Outlook), fórmulas de igualación de color y una bandeja de
**WhatsApp Business** integrada al CRM (chat, plantillas y campañas). Se instala como PWA
en el celular.

Es **multi-tienda (SaaS)**: cada tienda crea su cuenta gratis, elige su plan y tiene su propio
equipo, logo y catálogos. La información de cada tienda está aislada de las demás. La
tienda original (la que existía antes de la versión multi-tienda) conserva todos sus datos.
**WhatsApp y Campañas vienen en el plan Cubeta**: cada tienda conecta su propio número desde
la app con el alta de Meta (Embedded Signup, también en coexistencia con WhatsApp Business;
ver [WhatsApp](#whatsapp)). No hay panel de la plataforma: todo se hace dentro de la tienda.

## Marca

- Nombre y frase: `lib/brand.ts` (`APP_NAME`, `APP_TAGLINE`). También están escritos a mano
  en `public/manifest.json` y `public/sw.js`, que son estáticos.
- Logo: `public/brand-mark.svg` (franjas de pintura en capas con la paleta de la app) y
  `components/Brand.tsx` (símbolo + nombre).
- Íconos de la PWA, favicon y ícono de avisos de Android: se generan desde el símbolo con
  `node scripts/generate-brand-icons.mjs`; después sube `CACHE_NAME` en `public/sw.js`.
- Paleta: variables de `:root` en `app/globals.css` (`--brand`, `--spectrum`, `--c-*`).

## Stack

| Capa | Tecnología |
|---|---|
| App | Next.js 16 (App Router, Turbopack) · React 19 · TypeScript |
| Datos, cuentas y archivos | Backend de AWS Amplify (Postgres y cuentas) · Amazon S3 |
| Mensajería | WhatsApp Cloud API de Meta (Graph API, sin intermediarios) |
| Notificaciones | Web Push (VAPID) + service worker propio (`public/sw.js`) |
| Hosting | AWS Amplify (us-east-2) + Worker de Cloudflare (reloj de las tareas automáticas, `workers/avisos`) |

> Next.js 16 cambia varias convenciones respecto a versiones anteriores (por ejemplo,
> `middleware.ts` ahora es `proxy.ts`). Antes de tocar código revisa la guía incluida en
> `node_modules/next/dist/docs/`.

## Puesta en marcha

En tu computadora se trabaja con la **vista previa** (datos inventados), nunca con producción.

1. `npm ci`
2. Inicia sesión en AWS: `aws login --profile matices`.
3. Crea `.env.local`. Los dos primeros valores los da
   `aws amplifygen3 backend info --env preview`:

   ```
   AMPLIFY_BACKEND_URL=https://….backend.amplify.app
   AMPLIFY_BACKEND_PUBLISHABLE_KEY=…
   BUCKET_NAME=matices-archivos-preview
   BUCKET_REGION=us-east-2
   AWS_PROFILE=matices
   AWS_REGION=us-east-2
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   CREDENTIALS_ENCRYPTION_KEY=…
   ```

4. `npm run dev` y abre http://localhost:3000.

Antes de subir cambios: `npx tsc --noEmit`, `npm test` y `npm run build`.

Publicar, regresar una versión, cuidar el consumo y lo demás de AWS:
[docs/operacion-aws.md](docs/operacion-aws.md).

## Variables de entorno

La lista completa, con las que son secretas, está en `scripts/aws/variables.mjs`
(`check production` dice cuáles faltan).

| Variable | Requerida | Para qué sirve |
|---|---|---|
| `AMPLIFY_BACKEND_URL` / `AMPLIFY_BACKEND_PUBLISHABLE_KEY` | Sí | Base de datos y cuentas. Las pone Amplify en cada publicación |
| `BUCKET_NAME` / `BUCKET_REGION` | Sí | Almacén de archivos. Las pone Amplify al conectarlo (`scripts/aws/files.mjs`) |
| `NEXT_PUBLIC_SITE_URL` | Sí | Dominio público (`https://…`, sin `/` final). Se usa en los enlaces de los correos, invitaciones y webhooks |
| `CREDENTIALS_ENCRYPTION_KEY` | Sí | Llave AES-256 para cifrar las credenciales de WhatsApp y de Correo. Generar con `openssl rand -base64 32`. **No cambiarla** después: lo guardado dejaría de abrirse |
| `RESEND_API_KEY` | Sí | Correos de Matices. `variables.mjs` la pone también como `AUTH_SMTP_PASSWORD`, para los correos de acceso |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Para push | Generar con `npx web-push generate-vapid-keys` |
| `VAPID_SUBJECT` | No | Contacto que se envía a los servicios de push (`mailto:…`) |
| `NEXT_PUBLIC_LEGAL_NAME` | Para vender | Razón social o nombre del responsable en Términos y Aviso de privacidad |
| `NEXT_PUBLIC_LEGAL_ADDRESS` | Para vender | Domicilio del responsable |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Para vender | Correo de contacto (derechos ARCO, facturas, sucursales adicionales) |
| `WHATSAPP_APP_SECRET` / `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Para WhatsApp | App de Meta. **Sin `WHATSAPP_APP_SECRET` el webhook rechaza los mensajes entrantes** |
| `NEXT_PUBLIC_META_APP_ID` / `NEXT_PUBLIC_WA_CONFIG_ID` | Para WhatsApp | Ventana de Meta con la que cada tienda conecta su número |
| `WHATSAPP_ACCESS_TOKEN` / `WHATSAPP_PHONE_NUMBER_ID` / `WHATSAPP_BUSINESS_ACCOUNT_ID` | No | Ninguna tienda las usa: cada una conecta su número en la app. Se dejan sin poner |
| `WHATSAPP_GRAPH_VERSION` | No | Versión de Graph API (por defecto `v21.0`) |
| `MICROSOFT_OAUTH_CLIENT_ID` / `…_SECRET` y `GOOGLE_OAUTH_CLIENT_ID` / `…_SECRET` | Para Correo | Conectar Outlook y Gmail |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Recomendada | Cloudflare Turnstile (anti-robots) en registro, login y recuperar contraseña. Widget "Matices - acceso" en Cloudflare. Si falta alguna, la verificación se omite |
| `STRIPE_SECRET_KEY` | Para cobrar | Llave secreta de Stripe (`sk_test_…` en pruebas, `sk_live_…` en producción). Sin ella los planes de paga dicen "Disponible pronto" |
| `STRIPE_WEBHOOK_SECRET` | Para cobrar | Secreto de firma del webhook `https://<dominio>/api/webhooks/stripe` (`whsec_…`). Sin él se rechazan los avisos de Stripe |

## Cuentas (registro, confirmación y recuperación)

Las guarda Amplify (`lib/accounts`, reglas en `amplify.jsonc`). Nadie se registra
directo contra su servicio: el servidor de Matices crea la cuenta, con Turnstile,
límites de intentos y la revisión de contraseñas filtradas. Los correos de
confirmar y de recuperar salen por Resend con el diseño de `email-templates/`. La
verificación en dos pasos es opcional y se recomienda al iniciar sesión.

## Cómo funciona el SaaS

| Paso | Dónde |
|---|---|
| La tienda descubre el producto y crea su cuenta gratis | `/` (sin sesión) o `/inicio` → `/registro` → correo → `/auth/confirm` |
| Crea su tienda en el plan **Litro** y la configura (logo, catálogos) | `/bienvenida` (`POST /api/stores`, una tienda por cuenta) |
| Cambia a **Cubeta** pagando con tarjeta (mensual o anual) | Configuración → Plan o cualquier candado → Stripe Checkout |
| Stripe confirma y el webhook cambia el plan | `/api/webhooks/stripe` → `apply_stripe_subscription` |
| Cambia de plan, tarjeta, facturas o cancela | Configuración → Plan → portal de Stripe |
| Invita a su equipo con un enlace personal (vence en 7 días) | Configuración → Equipo → `/invitacion/<token>` |
| Si deja de pagar o cancela, pasa al plan **Litro** (no se borra nada) | Automático (webhook) |

- **Planes** (`PLANS` en `lib/stores.ts`, desde 1.61.0 solo dos a la venta): **Litro** gratis
  para trabajar solo (1 usuario, 200 contactos, Oportunidades incluida, sin WhatsApp ni equipo)
  y **Cubeta** de paga (10 usuarios con administradores, WhatsApp, Actividad diaria, metas,
  Acumulado y reportes), más **Interno** (cortesía de la tienda propia). El precio vive en
  Stripe (lookup keys `cubeta_mensual` y `cubeta_anual`; los de Galón están archivados). Los
  límites de contactos los hace cumplir la base (`plan_quota` + trigger `enforce_plan_quota`,
  mismos números que `PLANS`). En Litro solo entra el administrador principal; el resto del
  equipo queda en espera hasta que se active Cubeta. Lo que es de Cubeta se ve con candado
  (`components/UpgradeDialog.tsx`, `LockedPanel.tsx`, `LitroHome.tsx`; textos en `lib/upgrade.ts`).
- **Campañas** vienen con Cubeta junto con WhatsApp (`effectiveModules` en `lib/stores.ts`).
  **Fórmulas** no se ofrece en la plataforma (los catálogos son de IPESA): se enciende a mano
  en `stores.modules`. El envío a varias personas exige el módulo `campaigns`; una plantilla a
  un solo chat solo exige WhatsApp.
- **Plan efectivo** (`effectivePlan` en TS y `store_effective_plan` en SQL): una Cubeta
  asignada a mano (o la prueba de 14 días) vence con su `paid_until` (+3 días de gracia) y
  cuenta como Litro. El cron diario de retención también manda los correos de fin de prueba
  (`lib/trialNotices.ts`, `stores.trial_notices`).
  Las suscripciones de Stripe dejan `paid_until` en null.
- **Roles por tienda**: *administrador* (configura la tienda y ve el trabajo de todos; en
  Litro solo entra el administrador principal) y *vendedor* (trabaja sus contactos y su
  agenda). Si una cuenta pertenece a varias tiendas (por invitación), cambia entre ellas
  desde el menú.
- **Solo consulta**: en tiendas con `status` suspendida o cancelada; el equipo puede ver y
  exportar, pero no registrar ni enviar; la API responde `402 STORE_READONLY`.
- **Operador de la plataforma**: las cuentas de la tabla `platform_admins` (`lib/operators.ts`).
  Reciben los avisos de errores (`lib/errorReport.ts`) y las observaciones de las tiendas, que
  revisan en `/observaciones`; es la única pantalla de la plataforma.
- Las invitaciones, nombrar administradores y reactivar usuarios respetan el plan efectivo.
- **Una sola tienda por cuenta**: `POST /api/stores` solo crea la tienda de una cuenta nueva
  (asistente `/bienvenida`) y no hay "Agregar sucursal"; para otra sucursal la tienda escribe
  a soporte.

## WhatsApp

Cada tienda usa **su propio número** y lo conecta un administrador desde la app con el alta de
Meta (Embedded Signup): elige su negocio y su número en la ventana de Meta, y el servidor
cambia el código por el token de la tienda, comprueba que el número sea de esa cuenta, guarda
todo cifrado con `CREDENTIALS_ENCRYPTION_KEY` (nunca vuelve al navegador), suscribe la app a
la cuenta y registra el número; en coexistencia (el número sigue en WhatsApp Business) pide
además el historial de chats (`lib/whatsappSignup.ts`, `/api/store/whatsapp/connect`). La
tienda no ve nada técnico: en Configuración → WhatsApp solo ve su número, la calidad y su
límite.

Los mensajes de todas llegan a `/api/webhooks/whatsapp`, que solo acepta eventos firmados con
`WHATSAPP_APP_SECRET`.

Qué hace la sección **WhatsApp** del CRM:

- **Bandeja**: conversaciones en tiempo casi real con no leídos, búsqueda, filtros (no
  leídas / sin contacto), multimedia (imágenes, audio, video, documentos), palomitas de
  entregado/leído y aviso de la ventana de 24 h de Meta.
- **Ficha del CRM junto al chat**: guardar el número como contacto, ver su avance en Comercial, programar
  recordatorios de seguimiento y marcar si el cliente recibe campañas.
- **Respuestas rápidas** del equipo (admin las crea en Configuración; `{nombre}` se
  reemplaza por el nombre del cliente).
- **Campañas** (admin): plantillas aprobadas consultadas en vivo en Meta, filtros por tipo
  de cliente y por historial (sin campañas todavía, respondieron, leyeron sin responder,
  límite de Meta…), vista previa y progreso real.
- **Resultados** (admin): historial con cada envío por separado (leídos, entregados,
  pendientes, no entregados y respuestas en 72 h). El detalle de cada campaña lista a cada
  destinatario con su estado y, si falló, el motivo (sin WhatsApp, límite de marketing de
  Meta…), si ya había fallado antes, y permite exportar a CSV, copiar los números y
  reintentar a quienes toparon con un límite temporal. No hay tabla de campañas: se arman
  agrupando los mensajes de una misma plantilla separados por menos de 30 min
  (`lib/campaignHistory.ts`). Los rechazos de Meta llegan por el webhook después del envío,
  por eso el resultado final tarda unos minutos. La vista **Por persona** clasifica cada
  número según su último mensaje de plantilla del último año (`lib/campaignPeople.ts`).
- **Números sin WhatsApp**: si lo último que respondió Meta sobre un número es que no tiene
  WhatsApp (error 131026), ya no se le envían plantillas: Campañas no deja elegirlo, el
  servidor lo omite (también en envíos desde Contactos) y la Bandeja lo marca y pide
  confirmación ("Intentar de todos modos"). No se borra porque puede ser un teléfono fijo.
  Vuelve a estar disponible solo si el cliente escribe o si un mensaje se le entrega.
- **Reglas de envío según la documentación oficial de Meta** (`lib/whatsappSafety.ts`):
  - **Límite real de Meta**: personas únicas contactadas fuera de la ventana de 24 h en 24 h
    móviles. El nivel (250, 2,000, 10,000, 100,000 o ilimitado) se lee en vivo de
    `whatsapp_business_manager_messaging_limit` y lo aplica la reserva atómica
    `reserve_whatsapp_template`. Quien escribió en las últimas 24 h no cuenta.
  - **Velocidad**: sin pausas artificiales. Se envía por lotes con poca concurrencia (Meta
    permite 80 mensajes/s por número) y se reintenta a los 4^X s ante 130429/131056.
  - **131049** (límite de marketing por persona): se omite a esa persona 24 h.
    **131050** o "BAJA", "STOP", "Detener promociones": baja automática.
  - Se consulta `health_status`: con BLOCKED no se envía. La campaña se detiene ante errores
    que afectan a todo el número o la plantilla (131048, 131031, 368, 131064, 132015, 190).
  - El selector muestra la calidad de cada plantilla y avisa si Meta la califica como baja.
- Notificación push al equipo cuando llega un mensaje (se puede desactivar por dispositivo).
- Enviar archivos desde el chat (clip 📎): fotos JPG/PNG, PDF, Word, Excel, PowerPoint, texto y
  video MP4 de hasta 4 MB (pasan por el servidor, que recibe 6 MB por petición), con comentario
  opcional y dentro de la ventana de 24 h. Se suben a Meta (`POST /{phone_number_id}/media`),
  se envían por su id y se guardan en el historial como los recibidos (`lib/whatsappFiles.ts`,
  `/api/whatsapp/conversations/[phone]/media`). Se revisa el contenido real del archivo, no
  solo la extensión.

## Avisos (notificaciones push)

Cada persona los activa en cada dispositivo (Configuración → Mi cuenta, o la barra que
aparece en la app mientras estén apagados). En iPhone solo funcionan con la app agregada a
la pantalla de inicio (iOS 16.4+).

| Aviso | Quién lo dispara |
|---|---|
| A la hora de cada recordatorio (solo a quien lo creó) | Worker de Cloudflare `matices-avisos` (`workers/avisos`): cada minuto lee en `/reloj.txt` la hora de lo siguiente y, solo cuando llega, llama a `/api/cron/reminders` con su llave (en la base solo su SHA-256, tabla `cron_keys`) |
| Resumen de la agenda a las 8:00 (cada quien lo suyo) | El mismo Worker, una vez al día → `/api/cron/agenda` |
| Mensaje nuevo de WhatsApp (todo el equipo de la tienda) | El webhook, al guardar el mensaje |

Las suscripciones son por dominio: **si cambia el dominio de la app**, cada persona debe
volver a activar los avisos en el dominio nuevo. Las suscripciones del dominio anterior siguen
llegando mientras ese dominio responda.

Los avisos personales (recordatorios y resumen) van solo a los dispositivos de su dueño y
mientras siga activo en la tienda; los de WhatsApp, a todos los del equipo que los tengan
encendidos en ese dispositivo.

La hora de `/reloj.txt` se calcula al guardar algo con hora (`lib/clock.ts`) y queda en la red de
Amplify: leerla no despierta al servidor ni a la base, que se duerme a los 5 minutos sin uso.
**Si cambia el dominio de la app**, actualiza `APP_URL` y `CLOCK_URL` del Worker. Si el reloj
falla, llega un aviso de error a las cuentas de `platform_admins`: lo detecta el resumen de las 8:00
(recordatorios del día anterior sin avisar) y, por si el Worker se detuvo por completo, también la
app mientras alguien la tiene abierta (`watchWorker` en `lib/clock.ts`: un recordatorio con más de
15 minutos sin avisar, o más de 26 horas sin que el Worker llame, según `cron_keys.last_used_at`).

## Base de datos

El esquema está en `migrations/`: un archivo con todo lo inicial y uno por cada cambio. Se aplican
solos al publicar y uno ya aplicado no se edita. Las pruebas arman con ellos una base en memoria
(`tests/test-db.cjs`).

Modelo de acceso: **toda** lectura y escritura pasa por `app/api/*`, que entra a la base
como `service_role` con la firma de AWS (no hay llave que guardar); `anon` y `authenticated` no tienen permisos sobre `public`. Cada ruta
resuelve la tienda activa con `requireStore()` (`lib/storeContext.ts`): valida la
sesión con el servicio de cuentas, la membresía activa en `store_members`, el rol y el estado de la
tienda, y **todas** las consultas filtran por `store_id`. Las llaves foráneas compuestas
`(store_id, id)` impiden que un registro apunte a datos de otra tienda.

Los teléfonos se guardan con **10 dígitos** (formato nacional); a WhatsApp se envían como
`52` + 10 dígitos.

## Estructura

```
app/
  (app)/          páginas con sesión: Inicio, Contactos, Comercial, Cotizaciones, Productos,
                  Agenda (recordatorios), WhatsApp, Campañas, Plantillas, Correo, Reportes,
                  Fórmulas y Configuración
  cotizacion/     página pública de una cotización enviada
  (auth)/         login, registro, recuperar, restablecer e invitación
  (legal)/        términos y aviso de privacidad
  inicio/         página de presentación (lo que ve quien entra sin sesión)
  bienvenida/     asistente de alta de una tienda
  auth/confirm/   destino de los enlaces de los correos
  api/            rutas del servidor (datos, tiendas, equipo, WhatsApp, push, cron, webhooks, auth)
components/       AppShell (navegación), AuthUI, Brand (logo), CrmUI, correo y componentes de WhatsApp
lib/              tiendas y planes, base y cuentas, cifrado, invitaciones, validación, Comercial, cotizaciones, WhatsApp, correo y push
proxy.ts          páginas públicas/privadas, CSRF y límite de peticiones por IP en /api
public/           service worker, manifest, íconos de la PWA, el símbolo de la marca y logos de tiendas
migrations/       esquema de la base
email-templates/  correos de acceso
workers/avisos/   reloj de las tareas automáticas (Cloudflare)
scripts/aws/      almacén de archivos, variables, cortafuegos y paquete para Amplify
```

Más detalles de seguridad en [SECURITY.md](SECURITY.md).
