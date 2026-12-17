# Cambio de Matices a AWS (Amplify)

Guía para pasar www.matices.app de Vercel y Supabase a AWS Amplify sin perder
datos. Nada de aquí afecta a los clientes hasta la **Parte 2**.

El repositorio es público: aquí no van llaves, correos ni datos de personas.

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

### 1. Pasar la cuenta a plan de pago y contratar Amplify Pro

La cuenta de AWS está en el plan gratuito, que **se cierra el 10 de mayo de
2027** o al acabarse los créditos. No puede sostener producción: pásala al plan
de pago en AWS Settings → Billing. Si ahí pones un límite de gasto, que sea
holgado, porque al alcanzarlo AWS pausa todo el proyecto.

Amplify Pro se contrata en la consola de Amplify y cuesta 20 USD al mes. Hace falta por tres cosas:

- **Cortafuegos propio.** El gratis responde 403 a textos legítimos: un mensaje de WhatsApp con un enlace a una IP, o un correo con HTML, se perdería.
- **Respaldo de 7 días** (el gratis guarda 1). Sin Pro, publicar en producción falla, porque `amplify.jsonc` ya pide 7.
- **Más base de datos.** Al agotar las horas del plan gratis, la base se apaga hasta el mes siguiente.

Pro incluye 300 horas de base al mes. De fábrica, al llegar al límite el
servicio **se detiene**. Activa el cobro por excedente con un tope (por
ejemplo, 10 USD) para que nunca se apague. En las pruebas, la vista previa gastó
1.1 horas en medio día; con el reloj de avisos tocándola cada minuto se
calculan unas 200 al mes. Es una estimación, por eso el tope. El consumo se ve así:

```powershell
aws amplifygen3 app get --app matices
```

### 2. Cortafuegos

Se cobra aparte de Amplify Pro: unos 9 USD al mes (5 del cortafuegos y 1 por
cada una de sus 4 reglas) más 0.60 USD por millón de peticiones. Desde el 1 de
febrero de 2027 AWS cambia el cobro a unos 7.30 USD al mes más las peticiones.

Primero revisa las reglas, luego lo crea, y el último comando lo conecta (usa
el ARN que imprime `apply`):

```powershell
node scripts/aws/firewall.mjs check
```
```powershell
node scripts/aws/firewall.mjs apply
```
```powershell
aws amplifygen3 app edit --firewall-web-acl <arn>
```

Protege a los dos ambientes, así que se prueba en la vista previa antes de que exista producción:

```powershell
node scripts/aws/firewall.mjs test https://preview-ejue--matices.amplify.app
```

Todos los textos legítimos deben pasar y todos los ataques dar 403.

### 3. Almacén de archivos

```powershell
node scripts/aws/files.mjs production https://www.matices.app
```

### 4. Variables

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

Al terminar, borra el archivo.

### 5. Publicar producción (sin dominio todavía)

```powershell
aws amplifygen3 deploy -e production
```

La primera vez crea la base: puede tardar hasta una hora. Queda en la dirección
`amplify.app` que imprime el comando, vacía y sin que nadie la conozca.

Ahí no se puede iniciar sesión: la protección contra robots (Turnstile) solo
acepta `matices.app` y sus subdominios. Producción se prueba en
`prueba.matices.app`, que ya tiene certificado; se pasa de la vista previa así:

```powershell
aws amplifygen3 domain edit prueba.matices.app -e production
```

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

En `workers/avisos/wrangler.amplify.toml` llena `DUE_URL`
(`<AMPLIFY_BACKEND_URL>/rest/v1/rpc/reminders_due`) y `DUE_KEY` (la llave
publicable, que es pública). Las dos salen de:

```powershell
aws amplifygen3 backend info --env production
```

Y desde `workers/avisos`:

```powershell
npx wrangler deploy -c wrangler.amplify.toml
```

### 6. Comprobar

```powershell
node scripts/aws/firewall.mjs test https://www.matices.app
```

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
| Se dañaron datos | `aws amplifygen3 backend restore --restore-to-time <hora>` crea una copia aparte, de hasta 7 días atrás | Nada: de ahí se rescata |

---

## Después

**La primera semana**

- Deja Vercel en pausa al menos 7 días, para que ningún aviso atrasado escriba en la base anterior. Luego borra el proyecto de Vercel.
- Pon caducidad a los registros, que pueden llevar datos de clientes:
  `aws logs put-retention-policy --log-group-name <grupo> --retention-in-days 30` en los grupos de `/aws/amplifygen3/matices/` que no la tengan.
- Revisa las horas de base a los 3 y a los 7 días.
- Confirma que se puede restaurar: `aws amplifygen3 backend restore-window`.

**Publicar como hoy, al subir a `main`**

```powershell
aws amplifygen3 app edit --git https://github.com/<cuenta>/<repositorio> --git-branch main
```

Pide autorizar a Amplify en GitHub. Mientras tanto se publica con `aws amplifygen3 deploy`.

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
