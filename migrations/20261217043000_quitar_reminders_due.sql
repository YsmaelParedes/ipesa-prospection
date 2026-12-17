-- El reloj de los avisos ya no pregunta a la base: lee /reloj.txt (lib/clock.ts).
-- Esta función era la única que un visitante podía llamar.
drop function if exists public.reminders_due(text);
