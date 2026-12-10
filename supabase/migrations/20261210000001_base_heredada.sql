-- 0001 · Base heredada del prototipo
-- ATENCIÓN: esta migración NO es un reflejo verificado del esquema remoto. Nadie ha inspeccionado la base real.
-- Crea las tablas del prototipo SOLO si no existen y agrega las columnas que el prototipo fue sumando.
-- En una base que ya las tiene no cambia nada (todo es "if not exists"), salvo recrear la función sumar_version
-- (misma lógica). Antes de aplicar en la base real hay que comparar contra una exportación del esquema remoto
-- (ver supabase/README.md, "Antes de aplicar en la base real").
-- Es segura de repetir. No borra ni modifica datos.

create table if not exists public.prestamos (
  id            text primary key,
  entidad       text not null,
  monto_total   numeric(12,2) not null,
  num_cuotas    integer not null,
  monto_cuota   numeric(12,2) not null,
  primera_fecha date not null,
  correlativo   integer not null,
  creado_en     timestamptz not null default now()
);

create table if not exists public.recibos (
  id            text primary key,
  tipo          text not null check (tipo in ('Servicio','Proveedor','Impuesto','Préstamo')),
  empresa       text not null,
  codigo        text not null,
  fecha_limite  date not null,
  monto         numeric(12,2) not null,
  igv           numeric(12,2),
  estado        text not null check (estado in ('Pendiente','Pagado')),
  pago          jsonb,  -- LEGADO: el pago ahora vive en public.pagos. No se borra hasta verificar la migración.
  prestamo_id   text references public.prestamos(id) on delete cascade,
  cuota         integer,
  creado_en     timestamptz not null default now()
);

create table if not exists public.historial (
  id      text primary key,
  ts      timestamptz not null default now(),
  perfil  text not null check (perfil in ('Asistente','Gerente')),
  accion  text not null,
  texto   text not null
);

-- Columnas que el prototipo fue agregando
alter table public.recibos   add column if not exists titular text;
alter table public.prestamos add column if not exists titular text;
alter table public.recibos   add column if not exists version integer not null default 0;
alter table public.prestamos add column if not exists version integer not null default 0;
alter table public.recibos   alter column estado set default 'Pendiente';

create index if not exists recibos_fecha_idx on public.recibos (fecha_limite);
create index if not exists historial_ts_idx  on public.historial (ts desc);

-- Control de versiones: el cliente lo usa para no pisar cambios hechos desde otro dispositivo
create or replace function public.sumar_version() returns trigger
language plpgsql as $$
begin
  new.version := old.version + 1;
  return new;
end $$;

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'recibos_version' and tgrelid = 'public.recibos'::regclass) then
    create trigger recibos_version before update on public.recibos for each row execute function public.sumar_version();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'prestamos_version' and tgrelid = 'public.prestamos'::regclass) then
    create trigger prestamos_version before update on public.prestamos for each row execute function public.sumar_version();
  end if;
end $$;

-- Unicidad (si la base real tuviera datos repetidos, el índice falla en voz alta y no toca nada: corregir y repetir)
create unique index if not exists recibos_codigo_unico_idx
  on public.recibos (lower(replace(codigo, ' ', '')))
  where prestamo_id is null;
create unique index if not exists prestamos_correlativo_idx on public.prestamos (correlativo);
