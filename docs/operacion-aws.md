# Matices en AWS: cómo se opera

El repositorio es público: aquí no van llaves, correos ni datos de personas.

## Qué vive dónde

| Pieza | Dónde |
|---|---|
| Sitio y servidor | Amplify, ambiente `production` (us-east-2) |
| Base de datos y cuentas | Backend de Amplify (`migrations/`, `amplify.jsonc`) |
| Archivos | S3, `matices-archivos-production` (privado) |
| Tareas automáticas | Worker de Cloudflare `matices-avisos` (`workers/avisos`) |
| Correos de acceso | Amplify por Resend (`email-templates/`) |
| Dominio | Cloudflare → Amplify (`matices.app` lleva a `www`) |
| Cortafuegos | AWS WAF propio, `matices` (`scripts/aws/firewall.mjs`) |
| WhatsApp, Stripe, Umami, Outlook y Gmail | Cada servicio, con la dirección `www.matices.app` |

La **vista previa** (ambiente `preview`) tiene su propio sitio, base, cuentas y
archivos, con datos inventados (`seed.sql`).

Todos los comandos se corren en la carpeta del proyecto, en PowerShell:

```powershell
$env:AWS_PROFILE = 'matices'; $env:AWS_REGION = 'us-east-2'
```

Si la sesión de AWS venció: `aws login --profile matices`.

## Publicar

Subir a `main` publica solo en producción, con sus migraciones. Para probar antes:

```powershell
aws amplifygen3 deploy -e preview
```

Si una publicación sale mal, se regresa a la anterior en segundos. No toca la base:

```powershell
aws amplifygen3 rollback --env production
```

**Los cambios de la base van en `migrations/`** y se aplican solos al publicar.
Uno ya aplicado no se edita: se agrega otro. Primero, la vista previa.

## Variables

Las llaves van en un archivo **fuera** del proyecto. El primer comando revisa el
archivo sin conectarse a nada ni mostrar valores; el segundo las guarda en AWS:

```powershell
node scripts/aws/variables.mjs file C:\ruta\fuera\matices.env
```

```powershell
node scripts/aws/variables.mjs apply production C:\ruta\fuera\matices.env
```

Cuentan desde la siguiente publicación. AWS no deja volver a leer las secretas:
guarda una copia en tu administrador de contraseñas. `CREDENTIALS_ENCRYPTION_KEY`
no se cambia: los correos y WhatsApp conectados pedirían conectarse otra vez.

## Plan y límites

Amplify Pro desde el 16 de diciembre de 2026 (20 USD al mes; se renueva el día 1).

| Amplify Pro, al mes | Qué pasa al pasarse |
|---|---|
| 300 horas de base | La base **se apaga** hasta el día 1 o hasta activar el cobro por excedente; hay que encenderla con `backend resume` |
| 10 GB de base (hoy usa 28 MB) | La base se apaga hasta borrar datos |
| 100 horas de procesador y 1,000 GB-hora de memoria, con las publicaciones incluidas | El servidor y las publicaciones se detienen hasta el mes siguiente |
| 1 millón de peticiones y 1 TB de tráfico | Aguanta hasta el triple en un mes; arriba de eso deja de responder |
| 7 días de respaldo | `amplify.jsonc` ya los pide |
| Cortafuegos propio, hasta 10 reglas | Incluido mientras esté conectado; suelto, se cobra aparte |

- **Horas de base.** En un día normal el equipo la tiene despierta unas 4.5
  horas: de 60 a 70 de las 300 al mes. Se duerme a los 5 minutos sin uso, y por
  eso nada le pregunta cada minuto (`lib/clock.ts`).
- **Cobro por excedente.** Viene apagado: nunca cobra de más, pero al acabarse
  algo se detiene. Se prende, con un tope, en la página de uso.
- **Regresar al plan gratis** exige antes quitar la línea `database` de
  `amplify.jsonc` y el cortafuegos propio.
- **La cuenta de AWS es otro plan y sigue en el gratuito**: se cierra el 10 de
  mayo de 2027 o al acabarse los créditos. Antes de esa fecha hay que pasarla al
  plan de pago en AWS Settings → Billing.

El consumo se ve en https://console.aws.amazon.com/amplifygen3/plan/usage.

## Cortafuegos

El que trae Amplify detenía textos legítimos (un correo con color de letra, un
mensaje de WhatsApp con `<script>` o un enlace a una IP). Desde el 16 de
diciembre de 2026 está conectado el propio, que deja pasar esos textos y sigue
deteniendo ataques en la dirección y las cabeceras.

```powershell
node scripts/aws/firewall.mjs check
```

```powershell
node scripts/aws/firewall.mjs test https://www.matices.app
```

`apply` guarda los cambios de las reglas. Para regresar al de Amplify:
`aws amplifygen3 app edit --firewall-web-acl ""`, y borrar el propio para que no se cobre.

## Archivos

Crear el almacén de un ambiente, o dejarlo como debe estar:

```powershell
node scripts/aws/files.mjs production https://www.matices.app
```

Las fotos de las observaciones van en `observation-files/`. La limpieza diaria
borra las de las observaciones que llevan 90 días cerradas; como todo lo que se
borra, la versión anterior se puede recuperar 30 días.

Para que otra persona reciba y revise las observaciones se agrega su cuenta a
`platform_admins`. También le llegan los avisos de errores.

## Respaldo

Para rescatar datos dañados se crea una copia aparte de la base, de cualquier
momento de los últimos 7 días, y de ahí se toma lo que haga falta:

```powershell
aws amplifygen3 backend restore-window
```

```powershell
aws amplifygen3 backend restore --restore-to-time <hora>
```

## Cerrar Matices un momento

`MATICES_PAUSA=1` y volver a publicar: la app muestra un aviso, y Meta y Stripe
reciben 503 y reintentan solos. El sitio de presentación sigue (`lib/pause.ts`).

## Lo que hay que saber de Amplify

- **No comprime ni entiende los cambios de sección por sí solo.** Lo resuelve `scripts/aws/package.mjs` al final de cada publicación. La versión de `@aws-amplifygen3/adapter-nextjs` está fija: al subirla, o al subir Next, se publica primero en la vista previa y se revisa que el cambio de sección no recargue la página.
- **Cada petición puede durar 60 segundos** y pesar 6 MB. Los archivos grandes suben directo a S3.
- **No hay tareas programadas:** las lanza el Worker de Cloudflare.
- **Todo vive en us-east-2.** Solo el cortafuegos va en us-east-1, porque así lo pide AWS.

## De dónde viene

Matices vivió en Vercel y Supabase hasta el **16 de diciembre de 2026**. Esa
noche, de 21:10 a 21:20, se copiaron 42,758 renglones de 35 tablas, idénticos, y
8 archivos. El último commit con el código anterior es `a896d35`.

Quedan dos piezas, que ya no usa nadie:

- **El proyecto de Vercel**, en pausa para que ningún aviso atrasado escriba en
  la base anterior. Se puede borrar desde el 23 de diciembre de 2026.
  `vercel.json` solo evita que publique mientras exista: se borra con él.
- **La base de Supabase**, como respaldo de ese momento. Al borrarla, borra
  **solo ese proyecto**: el plan Pro es de toda la organización y otro
  proyecto lo usa.
