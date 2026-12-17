# Cambio de Matices a AWS (Amplify)

Guía para pasar www.matices.app de Vercel y Supabase a AWS Amplify sin perder
datos. Nada de aquí afecta a los clientes hasta la **Parte 2**.

El repositorio es público: aquí no van llaves, correos ni datos de personas.

> **Hecho el 16 de diciembre de 2026, de 21:10 a 21:20 (hora de México).**
> `www.matices.app` y `matices.app` ya viven en Amplify. Se copiaron 42,758
> renglones de 35 tablas, idénticos, y 8 archivos. Vercel quedó en pausa
> (`MATICES_PAUSA=1`) y Supabase, sin tocar, como respaldo de ese momento.
> Subir a `main` ya publica solo en producción. Sigue la sección «Después».

## Cómo queda

| Pieza | Hoy | Después |
|---|---|---|
| Sitio y servidor | Vercel | Amplify, ambiente `production` (us-east-2) |
| Base de datos y cuentas | Supabase | Backend de Amplify (`migrations/`, `amplify.jsonc`) |
| Archivos | Supabase Storage | S3, `matices-archivos-production` (privado) |
| Tareas automáticas | Worker de Cloudflare + `vercel.json` | El mismo Worker con `wrangler.amplify.toml` |
| Correos de acceso | Supabase por Resend | Amplify por Resend (`email-templates/`) |
| Dominio | Cloudflare → Vercel | Cloudflare → Amplify |
| WhatsApp, Stripe, Resend, Umami, Outlook, Gmail | igual | igual: la dirección no cambia |

Un solo interruptor, `MATICES_DB=amplify`, mueve juntos datos, cuentas y
archivos. Sin él, el mismo código funciona en Vercel exactamente como hoy.

## Antes de empezar

Todos los comandos se corren en la carpeta del proyecto, en PowerShell:

```powershell
$env:AWS_PROFILE = 'matices'; $env:AWS_REGION = 'us-east-2'
```

Si la sesión de AWS venció: `aws login --profile matices`.

---

## Parte 1 · Preparar (los clientes no notan nada)

### 1. Plan gratis de Amplify: qué implica

El 16 de diciembre de 2026 se decidió publicar **sin Amplify Pro y sin
cortafuegos propio**. Lo que hay que vigilar:

| Qué trae el plan gratis | Qué pasa al pasarse |
|---|---|
| 100 horas de base al mes (200 horas despierta) | La base **se apaga** hasta el día 1; hay que encenderla con `backend resume` |
| 1 GB de base (hoy usa 28 MB) | La base se apaga hasta borrar datos o subir de plan |
| 5 horas de procesador y 400 GB-hora de memoria, con las publicaciones incluidas | El servidor se detiene hasta el mes siguiente |
| 1 millón de peticiones y 100 GB de tráfico | El sitio deja de responder hasta el mes siguiente |
| 1 día de respaldo | Un daño que se note después no se puede deshacer |

- **Horas de base.** En un día normal el equipo la tuvo despierta unas 4.5
  horas: de 60 a 70 de las 100 al mes. La base se duerme a los 5 minutos sin
  uso, y una pantalla de Matices abierta y a la vista cuenta como uso. El reloj
  de avisos ya no la despierta (`lib/clock.ts`) y el correo nuevo se revisa
  cada hora, de 8 a 20 h.
- **Cortafuegos de fábrica.** No se puede ajustar ni apagar, y responde 403 a
  algunos textos legítimos. Ver «Textos que detiene el cortafuegos», abajo.
- **La cuenta de AWS también está en el plan gratuito**: se cierra el 10 de
  mayo de 2027 o al acabarse los créditos. Antes de esa fecha hay que pasarla al
  plan de pago en AWS Settings → Billing.

El consumo se ve así, y en la página de uso de la consola de Amplify
(https://console.aws.amazon.com/amplifygen3/plan/usage):

```powershell
aws amplifygen3 app get --app matices
```

Amplify Pro cuesta 20 USD al mes y trae 300 horas de base y 7 días de respaldo.
Al contratarlo, agrega en `amplify.jsonc` la línea `database` que ahí está
comentada y activa el cobro por excedente con un tope.

### 2. Textos que detiene el cortafuegos

Probado el 16 de diciembre de 2026 en `prueba.matices.app`. Pasan los mensajes
de WhatsApp de todos los días (emojis, enlaces, mapas, precios, RFC), las notas,
las cotizaciones y los correos con negritas, listas, enlaces y logo. **No pasan:**

- Un correo con color o tamaño de letra, ni la respuesta a un correo que trae el original citado con formato.
- Un mensaje de WhatsApp con código (`<script>`), rutas como `../../` o un enlace a una dirección IP.

Con Amplify Pro se quita poniendo el cortafuegos propio, unos 9 USD más al mes
(`firewall.mjs check`, `apply`, `app edit --firewall-web-acl <arn>` y `test <sitio>`).

### 3. Almacén de archivos (hecho el 16 de diciembre de 2026)

```powershell
node scripts/aws/files.mjs production https://www.matices.app
```

### 4. Variables (hecho el 16 de diciembre de 2026)

Las llaves van en archivos **fuera** del proyecto. Primero se exportan de Vercel:

```powershell
vercel env pull C:\ruta\fuera\vercel.env --environment=production --cwd C:\ruta\del\proyecto
```

Las marcadas «Sensitive» no salen: se copian del panel de cada servicio a un
segundo archivo, `matices.env`. Este comando junta los dos, dice qué falta y no
se conecta a nada ni muestra valores:

```powershell
node scripts/aws/variables.mjs file C:\ruta\fuera\vercel.env C:\ruta\fuera\matices.env
```

Cuando diga que está completo, se guardan en AWS:

```powershell
node scripts/aws/variables.mjs apply production C:\ruta\fuera\vercel.env C:\ruta\fuera\matices.env
```

Si falta alguna o es de prueba, no guarda nada y dice cuál. Vercel ya no deja ver las de hoy, así que dos son **nuevas** (hechas el 16 de diciembre de 2026, solo para AWS):

- `CREDENTIALS_ENCRYPTION_KEY`: los correos conectados piden «Vuelve a conectarlo». Ese día eran 2 de Outlook y ninguna tienda tenía WhatsApp guardado con ella. Vuelve a contarlo antes del cambio: `select count(*) from store_whatsapp where access_token_enc is not null`. Si ya hay alguna, también tiene que reconectar WhatsApp.
- El par `VAPID`: cada dispositivo con avisos se registra solo en cuanto su dueño vuelve a entrar.

AWS no deja volver a leer las llaves. Antes de borrar los dos archivos, guarda `matices.env` en tu administrador de contraseñas.

### 5. Publicar producción, sin dominio todavía (hecho el 16 de diciembre de 2026)

```powershell
aws amplifygen3 deploy -e production
```

Queda en https://matices.amplify.app, con la base vacía.

Ahí no se puede iniciar sesión: la protección contra robots (Turnstile) solo
acepta `matices.app` y sus subdominios. Producción se prueba en
`prueba.matices.app`, que ya tiene certificado y ya apunta a producción. Lo que
se registre ahí es de ensayo: la copia de datos lo borra, junto con sus cuentas.
Para probar un cambio nuevo, publícalo primero en la vista previa y luego aquí.

### 6. Ensayar el dominio con una dirección de prueba

**Hecho el 16 de diciembre de 2026.** El permiso para Amazon ya está en
Cloudflare. El certificado salió unos 3 minutos después de poner sus registros,
**antes** de apuntar la dirección. Al apuntarla, AWS respondió 404 unos 3 minutos
y luego el sitio cargó con su certificado. Ese será el corte al mover `www`.

**Antes que nada, el permiso para Amazon.** `matices.app` limita quién puede
emitir sus certificados (registros CAA) y el 16 de diciembre de 2026 Amazon no
estaba: sin él, el certificado falla. En Cloudflare se **agrega** un registro
CAA con nombre `@`, etiqueta `issue` y valor `amazon.com`. No se borra ninguno:
Vercel y Cloudflare usan los que ya están. Se comprueba así (debe salir
`amazon.com` y seguir `letsencrypt.org`):

```powershell
(Invoke-RestMethod 'https://dns.google/resolve?name=matices.app&type=CAA').Answer.data
```

El sitio obliga a usar HTTPS, así que el certificado debe estar listo **antes**
de mover www. Se ensaya con `prueba.matices.app` en la vista previa:

```powershell
aws amplifygen3 domain add prueba.matices.app -e preview --dns-type manual
```

Los registros que imprime se agregan en Cloudflare, con la nube en gris («DNS
only»): primero el CNAME del certificado y el TXT, y el que apunta al sitio solo
cuando el certificado ya salió. Se queda para probar producción y se quita al final del cambio:

```powershell
aws amplifygen3 domain remove prueba.matices.app
```

### 7. Pasar el código a `main`

Se fusiona la rama `amplify`. Vercel publica lo mismo de hoy, y el sitio actual ya sabe ponerse en pausa.

### 8. Certificado de www (máximo 72 horas antes)

```powershell
aws amplifygen3 domain add www.matices.app -e production --dns-type manual
```

En Cloudflare agrega **solo** los registros de validación. El de `www` no se toca.

### 9. Ensayo de la copia (el mismo día)

Lee Supabase y compara todo en la memoria de la computadora. No escribe en ningún lado:

```powershell
node --env-file=C:\ruta\a\.env.local scripts/aws/copy-data.mjs ensayo
```

Debe terminar sin diferencias. Último ensayo, 16 de diciembre de 2026: 42,746 renglones de 35 tablas, idénticos, en 26 segundos.

---

## Parte 2 · El cambio (unos 30 minutos, de noche)

Avisa antes al equipo: Matices no estará disponible y cada persona creará su contraseña de nuevo.

### 1. Poner el sitio actual en pausa

En Vercel, agrega `MATICES_PAUSA` = `1` (Production) y vuelve a publicar.
Desde ese momento nadie escribe en la base anterior. WhatsApp y Stripe reciben
503 y **reintentan solos**, así que sus avisos llegan al sitio nuevo.

Comprueba que contesta 503:

```powershell
curl.exe -s -o NUL -w "%{http_code}" https://www.matices.app/api/version
```

### 2. Copiar los datos

```powershell
node --env-file=C:\ruta\a\.env.local scripts/aws/copy-data.mjs production
```

Copia tablas, archivos y cuentas. Compara renglón por renglón y, si algo no
quedó idéntico, no guarda nada. Si hubo una copia anterior, agrega `--borrar-destino`.

### 3. Revisar antes de abrir

En `prueba.matices.app`, ya apuntando a producción, con tu cuenta:

1. En «¿La olvidaste?» pide el correo. Confirma que llega por Resend con el diseño de Matices.
2. El enlace apunta a www, que sigue en pausa. Cambia `www.matices.app` por `prueba.matices.app` y crea tu contraseña.
3. Revisa Contactos, Sistema Comercial, una cotización con su PDF, los chats de WhatsApp y Configuración → Plan.

Si algo no cuadra, para aquí: quita `MATICES_PAUSA` en Vercel, publica, y todo vuelve a como estaba.

### 4. Mover el dominio

En Cloudflare, cambia el registro `www` por el que dio `domain add`, en gris («DNS only»). Hoy son dos registros A: se quitan y se pone el CNAME.
Durante unos 3 minutos AWS responde 404 (medido en el ensayo); WhatsApp y Stripe
reintentan. Espera a que quede activo:

```powershell
aws amplifygen3 domain verify www.matices.app --watch --timeout 10m
```

Después, la dirección sin www:

```powershell
aws amplifygen3 domain add matices.app --redirect-to www.matices.app --dns-type manual
```

### 5. Cambiar el reloj de las tareas

Desde `workers/avisos`. La hora de cada tarea la lee de `www.matices.app/reloj.txt`, así que va después de mover el dominio:

```powershell
npx wrangler deploy -c wrangler.amplify.toml
```

### 6. Comprobar

- [ ] Entrar, salir y volver a entrar.
- [ ] Mandar un WhatsApp al número de la tienda: aparece en el chat y llega el aviso.
- [ ] Contestarlo desde Matices.
- [ ] Subir una cotización en PDF y abrirla.
- [ ] Descargar el PDF de una cotización y ver el logo.
- [ ] Correo: abrir la bandeja conectada.
- [ ] Configuración → Plan: abre el portal de Stripe.
- [ ] En Stripe y en Meta, los avisos pendientes ya salen entregados.
- [ ] Un recordatorio para dentro de 3 minutos llega como aviso.

### 7. Contraseñas

Las contraseñas no se pueden copiar. Cada persona entra en «¿La olvidaste?» y crea una. El resto de su cuenta queda igual. Quien tenía Outlook en Correo lo conecta otra vez.

---

## Si hay que regresar

| Momento | Qué hacer | Qué se pierde |
|---|---|---|
| Antes de mover el dominio | Quitar `MATICES_PAUSA` en Vercel y publicar | Nada |
| Dominio movido, pero nadie ha escrito | Regresar el registro `www` a Vercel, quitar la pausa y `npx wrangler deploy` | Nada |
| La gente ya trabajó en el sitio nuevo | **No regresar**: lo capturado solo está en AWS. Se corrige hacia adelante | — |
| Una publicación nueva salió mal | `aws amplifygen3 rollback --env production` | Nada (no toca la base) |
| Se dañaron datos | `aws amplifygen3 backend restore --restore-to-time <hora>` crea una copia aparte, de hasta 1 día atrás (7 con Pro) | Nada: de ahí se rescata |

---

## Después

**La primera semana**

- Deja Vercel en pausa al menos 7 días, para que ningún aviso atrasado escriba en la base anterior. Luego borra el proyecto de Vercel.
- Pon caducidad a los registros, que pueden llevar datos de clientes:
  `aws logs put-retention-policy --log-group-name <grupo> --retention-in-days 30` en los grupos de `/aws/amplifygen3/matices/` que no la tengan.
- Revisa las horas de base a los 3 y a los 7 días: si van arriba de 3.2 al día, no alcanzan para el mes.
- Confirma que se puede restaurar: `aws amplifygen3 backend restore-window`.

**Publicar**

Subir a `main` publica solo en producción, con sus migraciones. Se comprobó el
día del cambio. Para probar antes: `aws amplifygen3 deploy -e preview`.

**La dirección de ensayo (quitada el 16 de diciembre de 2026)**

`prueba.matices.app` ya no existe: se borró de Amplify, sus 3 registros de
Cloudflare y su permiso para subir archivos. Los pasos de arriba la mencionan
porque así se ensayó. Los cambios nuevos se prueban en la vista previa.

**Cuando ya no haga falta regresar (un mes)**

- Guarda una última copia de Supabase y borra **solo este proyecto**. El plan Pro de Supabase es de toda la organización: si otro proyecto lo usa, no lo canceles.
- Quita del código lo que ya no se usa: `lib/accounts/supabase.ts`, `lib/supabase-server.ts`, los paquetes `@supabase/*`, `vercel.json`, `wrangler.toml`, `supabase/migrations/` y el interruptor `MATICES_DB`.

---

## Lo que hay que saber de Amplify

- **No comprime ni entiende los cambios de sección por sí solo.** Lo resuelve `scripts/aws/package.mjs` al final de cada publicación. La versión de `@aws-amplifygen3/adapter-nextjs` está fija: al subirla, se publica primero en la vista previa y se revisa que el cambio de sección no recargue la página.
- **Cada petición puede durar 60 segundos** (en Vercel eran 300) y pesar 6 MB. Los archivos grandes ya suben directo a S3.
- **No hay tareas programadas:** las lanza el Worker de Cloudflare.
- **Los cambios de la base van en `migrations/`** y se aplican solos al publicar. Uno ya aplicado no se edita. Se publica primero en la vista previa.
- **Todo vive en us-east-2.** Solo el cortafuegos va en us-east-1, porque así lo pide AWS.
