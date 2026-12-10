-- 0003 · Esquema: tablas nuevas y columnas nuevas. Solo aditivo.
-- No elimina ni reescribe nada. Las restricciones nuevas sobre tablas con datos se crean NOT VALID:
-- rigen para filas nuevas o modificadas y NO fallan por datos antiguos. Luego se validan a mano con
-- "alter table ... validate constraint ..." cuando se haya revisado el dato real (ver supabase/README.md).
-- Es segura de repetir.

-- ── Proveedores (a quién se le paga) ────────────────────────────────────────
create table if not exists public.proveedores (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null check (char_length(btrim(nombre)) between 3 and 60),
  destino     text not null check (destino in ('Yape','Plin','Cuenta bancaria','Efectivo','Otro')),
  celular     text check (celular is null or celular ~ '^[0-9]{9}$'),
  referencia  text check (referencia is null or char_length(referencia) <= 120),
  activo      boolean not null default true,
  creado_por  uuid references auth.users (id) on delete set null,
  creado_en   timestamptz not null default now(),
  version     integer not null default 0
);
create unique index if not exists proveedores_nombre_idx on public.proveedores (lower(btrim(nombre)));

-- ── Medios de pago de la empresa (los administra el gerente) ────────────────
-- Aquí SOLO va lo visible. Nunca PAN completo, CVV ni credenciales bancarias.
create table if not exists public.medios_pago (
  id              uuid primary key default gen_random_uuid(),
  -- alias y referencia: ni 5 dígitos seguidos ni 13 o más dígitos en total (un PAN tiene 13-19, aunque venga con espacios o guiones)
  alias           text not null check (char_length(btrim(alias)) between 3 and 60 and alias !~ '[0-9]{5,}'
                                       and char_length(regexp_replace(alias, '[^0-9]', '', 'g')) < 13),
  tipo            text not null check (tipo in ('tarjeta','billetera','cuenta')),
  marca           text check (marca is null or marca in ('Visa','Mastercard','American Express','Yape','Plin','Otra')),
  ultimos4        text check (ultimos4 is null or ultimos4 ~ '^[0-9]{4}$'),
  referencia      text check (referencia is null or (char_length(referencia) <= 120 and referencia !~ '[0-9]{5,}'
                                                     and char_length(regexp_replace(referencia, '[^0-9]', '', 'g')) < 13)),
  estado          text not null default 'activo' check (estado in ('activo','inactivo')),
  predeterminado  boolean not null default false,
  creado_por      uuid references auth.users (id) on delete set null,
  creado_en       timestamptz not null default now(),
  version         integer not null default 0,
  check (not predeterminado or estado = 'activo'),
  check (tipo <> 'tarjeta' or ultimos4 is not null)
);
create unique index if not exists medios_pago_predeterminado_idx on public.medios_pago (predeterminado) where predeterminado;

-- Referencia del proveedor de pagos (token / id de la pasarela). SOLO el servidor (llave de servicio) la toca:
-- tiene RLS activado y ninguna política, y no se concede ningún permiso a anon ni authenticated.
create table if not exists public.medios_pago_secreto (
  medio_id              uuid primary key references public.medios_pago (id) on delete cascade,
  referencia_proveedor  text not null,
  creado_en             timestamptz not null default now()
);
alter table public.medios_pago_secreto enable row level security;

-- ── Columnas nuevas en tablas existentes ────────────────────────────────────
alter table public.recibos   add column if not exists concepto     text;
alter table public.recibos   add column if not exists proveedor_id uuid references public.proveedores (id) on delete restrict;
alter table public.recibos   add column if not exists creado_por   uuid references auth.users (id) on delete set null;
alter table public.prestamos add column if not exists creado_por   uuid references auth.users (id) on delete set null;
-- Cancelación lógica de préstamos (y de sus cuotas): solo si no hay movimientos financieros; ver cancelar_prestamo()
alter table public.prestamos add column if not exists cancelado_en     timestamptz;
alter table public.prestamos add column if not exists cancelado_por    uuid;   -- sin FK: el rastro sobrevive a la baja del usuario
alter table public.prestamos add column if not exists cancelado_motivo text;
alter table public.recibos   add column if not exists cancelado_en     timestamptz;
alter table public.recibos   alter column id set default 'r_' || replace(gen_random_uuid()::text, '-', '');
alter table public.prestamos alter column id set default 'p_' || replace(gen_random_uuid()::text, '-', '');

-- Cuota de préstamo ↔ préstamo: una cuota por número
create unique index if not exists recibos_cuota_unica_idx on public.recibos (prestamo_id, cuota) where prestamo_id is not null;

-- Restricciones de integridad sobre datos existentes: NOT VALID (no revisan filas antiguas)
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'recibos_cuota_prestamo_chk') then
    alter table public.recibos add constraint recibos_cuota_prestamo_chk
      check ((prestamo_id is null) = (cuota is null)) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'recibos_tipo_prestamo_chk') then
    alter table public.recibos add constraint recibos_tipo_prestamo_chk
      check ((prestamo_id is not null) = (tipo = 'Préstamo')) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'recibos_monto_chk') then
    alter table public.recibos add constraint recibos_monto_chk check (monto > 0) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'recibos_codigo_chk') then
    alter table public.recibos add constraint recibos_codigo_chk
      check (char_length(codigo) between 1 and 20 and char_length(btrim(empresa)) between 3 and 60) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'recibos_concepto_chk') then
    alter table public.recibos add constraint recibos_concepto_chk
      check (concepto is null or char_length(concepto) <= 120) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'prestamos_valores_chk') then
    alter table public.prestamos add constraint prestamos_valores_chk
      check (monto_total > 0 and monto_cuota > 0 and num_cuotas between 1 and 120) not valid;
  end if;
end $$;

-- ── Transacciones de pasarela (solo las escribe el servidor; contrato en docs/backend/contratos.md) ──
-- Sin pasarela elegida todavía: la tabla existe para fijar el contrato, no hay endpoints ni webhooks.
create table if not exists public.transacciones_pago (
  id                  uuid primary key default gen_random_uuid(),
  recibo_id           text not null references public.recibos (id) on delete restrict,
  medio_pago_id       uuid references public.medios_pago (id) on delete restrict,
  proveedor_id        uuid references public.proveedores (id) on delete restrict,
  iniciada_por        uuid not null references auth.users (id),
  monto               numeric(12,2) not null check (monto > 0),   -- calculado en servidor, nunca enviado por el cliente
  moneda              text not null default 'PEN' check (moneda = 'PEN'),
  idempotency_key     text not null check (char_length(idempotency_key) between 16 and 100),
  pasarela            text,
  referencia_externa  text,
  -- RESULTADO FINANCIERO (qué pasó con el dinero). Nunca cambia por conciliar: una transacción conciliada
  -- sigue siendo 'aprobada' o 'rechazada'.
  estado              text not null default 'creada'
                      check (estado in ('creada','procesando','aprobada','rechazada','incierta','fallida')),
  -- CONCILIACIÓN (si ya se contrastó con el reporte del proveedor), independiente del resultado
  conciliacion        text not null default 'pendiente' check (conciliacion in ('pendiente','conciliada','discrepancia')),
  conciliada_en       timestamptz,
  codigo_resultado    text,
  iniciada_en         timestamptz not null default now(),
  actualizada_en      timestamptz not null default now(),
  confirmada_en       timestamptz,
  check (conciliacion = 'pendiente' or estado in ('aprobada','rechazada','fallida'))  -- no se concilia lo abierto o incierto
);
create unique index if not exists transacciones_idem_idx on public.transacciones_pago (idempotency_key);
create unique index if not exists transacciones_externa_idx on public.transacciones_pago (pasarela, referencia_externa) where referencia_externa is not null;
-- Una sola operación abierta por obligación (un timeout deja la transacción 'incierta', abierta, hasta conciliar)
create unique index if not exists transacciones_abierta_idx on public.transacciones_pago (recibo_id) where estado in ('creada','procesando','incierta');
alter table public.transacciones_pago enable row level security;

-- ── Pagos (reemplaza al jsonb recibos.pago) ─────────────────────────────────
-- Un pago nunca se edita ni se borra: se ANULA y, si corresponde, se crea otro que lo reemplaza.
create table if not exists public.pagos (
  id                uuid primary key default gen_random_uuid(),
  recibo_id         text not null references public.recibos (id) on delete restrict,
  monto             numeric(12,2) not null,
  interes           numeric(12,2) not null default 0 check (interes >= 0),
  fecha             date not null,
  medio             text not null check (char_length(btrim(medio)) between 1 and 40),
  origen            text not null default 'manual' check (origen in ('manual','pasarela','migrado')),
  comprobante_path  text,
  comprobante_hash  text check (comprobante_hash is null or comprobante_hash ~ '^[0-9a-f]{64}$'),
  transaccion_id    uuid references public.transacciones_pago (id) on delete restrict,
  registrado_por    uuid references auth.users (id),
  registrado_en     timestamptz not null default now(),
  anulado_en        timestamptz,
  anulado_por       uuid references auth.users (id),
  anulado_motivo    text,
  reemplaza_a       uuid references public.pagos (id),
  legacy_pago       jsonb,   -- copia del jsonb original (solo filas migradas), para poder verificar la migración
  check ((origen = 'migrado' and monto >= 0) or monto > 0),
  check (origen <> 'manual' or comprobante_path is not null),
  check (origen <> 'pasarela' or transaccion_id is not null),
  check (origen <> 'manual' or registrado_por is not null),
  check (anulado_en is null or anulado_motivo is not null)
);
create index if not exists pagos_recibo_idx on public.pagos (recibo_id);
-- Un solo pago vigente por obligación: es la barrera final contra pagos duplicados (incluso con concurrencia)
create unique index if not exists pagos_vigente_idx on public.pagos (recibo_id) where anulado_en is null;
-- Regla de negocio "cada pago tiene su propio voucher": la misma huella no puede estar en dos pagos vigentes.
-- LIMITACIÓN: la huella es SHA-256 del archivo que calcula el cliente; el servidor no puede verificarla contra el
-- archivo guardado, y una foto recomprimida, recortada o un PDF distinto del mismo voucher da otra huella.
-- Detecta el reuso del mismo archivo; NO es una garantía antifraude y NO es la clave de idempotencia de un pago.
create unique index if not exists pagos_hash_vigente_idx on public.pagos (comprobante_hash) where anulado_en is null and comprobante_hash is not null;
alter table public.pagos enable row level security;

-- ── Auditoría (historial existente, ahora con usuario y entidad) ────────────
alter table public.historial add column if not exists usuario_id uuid;   -- sin FK: el rastro sobrevive a la baja del usuario
alter table public.historial add column if not exists entidad    text;
alter table public.historial add column if not exists entidad_id text;
alter table public.historial add column if not exists operacion  text;
alter table public.historial add column if not exists detalle    jsonb;
alter table public.historial alter column id set default gen_random_uuid()::text;
-- Las operaciones hechas por el servidor o por un administrador (sin rol de aplicación) se registran como 'Sistema'
alter table public.historial drop constraint if exists historial_perfil_check;
alter table public.historial add constraint historial_perfil_check check (perfil in ('Asistente','Gerente','Sistema'));
create index if not exists historial_entidad_idx on public.historial (entidad, entidad_id);

-- ── Preferencias (una sola fila) ────────────────────────────────────────────
create table if not exists public.preferencias (
  id              boolean primary key default true check (id),
  correo_reportes text check (correo_reportes is null or (char_length(correo_reportes) <= 254 and correo_reportes ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  notificaciones  boolean not null default false,
  hora_aviso      time not null default '09:00'
);
insert into public.preferencias (id) values (true) on conflict do nothing;
alter table public.preferencias enable row level security;

-- ── Versión optimista y autoría en tablas nuevas ────────────────────────────
create or replace function public.fijar_creado_por() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if tg_op = 'INSERT' then new.creado_por := auth.uid(); else new.creado_por := old.creado_por; end if;
  return new;
end $$;
revoke all on function public.fijar_creado_por() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['recibos','prestamos','proveedores','medios_pago'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_creado_por' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger %I before insert or update on public.%I for each row execute function public.fijar_creado_por()', t || '_creado_por', t);
    end if;
  end loop;
  foreach t in array array['proveedores','medios_pago'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_version' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger %I before update on public.%I for each row execute function public.sumar_version()', t || '_version', t);
    end if;
  end loop;
end $$;
