# Matices

CRM para tiendas de pintura: cada tienda lleva a sus contactos, su seguimiento comercial y, si lo tiene contratado, su WhatsApp y sus campañas.

## Tienda y personas

**Tienda**:
El negocio que usa Matices, con su plan, su equipo y sus datos aparte de las demás.
_Avoid_: cuenta, empresa, cliente (para la tienda)

**Contacto**:
Una persona o negocio con quien la tienda trata, con su teléfono, su segmento y su responsable.
_Avoid_: cliente, lead, prospecto (como nombre de la entidad)

**Segmento**:
El tipo de contacto (pintor, ferretería, hotel…) con el que la tienda agrupa a su base.
_Avoid_: categoría, giro

## Sistema Comercial

**Avance**:
Dónde va un contacto con la tienda: Prospecto, Contactado, Cotización o Cliente, o fuera del camino como No interesado o Número incorrecto. Solo sube: una plática o una cotización nunca bajan a un Cliente ni a quien tiene una cotización abierta; lo mueven hacia atrás No interesado, Número incorrecto y perder la cotización, que de Cotización lo regresa a Contactado. Corregir el número le devuelve el que tenía; reabrir la cotización rechazada lo regresa a Cotización.
_Avoid_: etapa, estado comercial, pipeline, embudo

**Resultado**:
Cómo le fue al vendedor en una actividad (Sin contacto, Contactado, Cotización enviada, Venta, Cotización perdida, No interesado, Número incorrecto; en un correo, Enviado, Respondió o Correo incorrecto).
_Avoid_: respuesta, desenlace

**Seguimiento**:
La próxima acción con un contacto y su fecha; es lo que lo pone en la lista de Hoy.
_Avoid_: recordatorio (los recordatorios son aparte), tarea, pendiente

**Paso del seguimiento**:
Lo que le pasa a un contacto al registrar un resultado: a qué avance llega, cuál es su siguiente acción y cuándo. Borrar una actividad deshace su paso.
_Avoid_: transición, flujo

**Responsable**:
La persona del equipo que trabaja a un contacto; solo ella o un administrador cambia su seguimiento, y uno sin responsable lo puede tomar cualquiera.
_Avoid_: dueño, asignado, vendedor (como dueño del contacto)

## WhatsApp

**Salida de WhatsApp**:
Todo lo que la tienda manda por su número de WhatsApp y su registro en el historial: plantillas, envíos de campaña, texto y archivos.
_Avoid_: outbox, mensajería, envíos (en general)

**Plantilla**:
Mensaje aprobado por Meta, el único que se puede mandar fuera de la ventana de 24 h.
_Avoid_: template, mensaje masivo

**Ventana de 24 h**:
El plazo desde el último mensaje del contacto en el que se le puede escribir texto libre o archivos.
_Avoid_: ventana de atención, sesión

**Campaña**:
Una plantilla mandada a muchos contactos a la vez.
_Avoid_: difusión, broadcast, masivo

**Envío de campaña**:
Una campaña mandada a un segmento en un momento dado; el historial muestra cada envío por separado.
_Avoid_: lote (el lote es solo cómo se reparte el trabajo), batch

**Audiencia de campaña**:
Los contactos con celular a los que se les puede mandar una campaña, y para los demás, por qué no (baja, número incorrecto, sin WhatsApp o espera de Meta).
_Avoid_: destinatarios elegibles, público, lista de envío

**Baja**:
Un contacto que pidió no recibir campañas; ya no se le manda ninguna plantilla.
_Avoid_: opt-out, bloqueado

**Sin WhatsApp**:
Un número al que Meta no pudo entregar porque no tiene WhatsApp, o que la tienda marcó como fijo; se conserva para llamar, solo no se le envía.
_Avoid_: número inválido, número malo

**Límite de Meta**:
Cuántas personas distintas puede contactar la tienda con plantillas en 24 h fuera de la ventana de 24 h, según su nivel en Meta.
_Avoid_: cupo, cuota, tier

## Plataforma

**Observación**:
Lo que alguien de una tienda le cuenta a Matices desde el CRM: algo que falla o una idea, con fotos si hacen falta. Solo la lee quien opera la plataforma.
_Avoid_: ticket, reporte (los Reportes son otra sección), comentario, sugerencia
