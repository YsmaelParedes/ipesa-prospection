-- Cuándo llamó por última vez el Worker de workers/avisos: si pasa más de un día
-- sin llamar, la app avisa que se detuvo (watchWorker en lib/clock.ts).
alter table public.cron_keys add column last_used_at timestamp with time zone default now() not null;
