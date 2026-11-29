-- Postgres no acepta más de 255 repeticiones en una expresión regular: los
-- checks con '^[a-z0-9_]{1,512}$' fallaban en cada insert con «invalid
-- repetition count(s)». Por eso no se podían guardar las plantillas nuevas
-- (Plantillas, 1.71.0) ni lo pendiente de una campaña (Campañas, 1.70.0).
-- Misma regla: 1 a 512 caracteres, solo minúsculas, números y guion bajo.

alter table public.whatsapp_template_meta drop constraint whatsapp_template_meta_name_check;
alter table public.whatsapp_template_meta add constraint whatsapp_template_meta_name_check
  check (char_length(name) between 1 and 512 and name ~ '^[a-z0-9_]+$');

alter table public.campaign_pending drop constraint campaign_pending_template_check;
alter table public.campaign_pending add constraint campaign_pending_template_check
  check (char_length(template) between 1 and 512 and template ~ '^[a-z0-9_]+$');
