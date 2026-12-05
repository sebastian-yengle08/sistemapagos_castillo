-- Pedidos de Comercial Melissa.
-- Las líneas van como JSON (cada docena lleva su composición) para empezar simple;
-- se normalizan en pedido_items cuando haga falta reportar por producto.
-- Solo el servidor (clave de servicio) lee y escribe: RLS activado y SIN políticas
-- para los roles anon y authenticated, así el navegador nunca toca estas tablas.

create table if not exists public.pedidos (
  codigo          text primary key check (codigo ~ '^CM-[A-HJ-NP-Z2-9]{6}$'),
  nombre          text not null check (char_length(nombre) between 2 and 80),
  telefono        text not null check (telefono ~ '^9[0-9]{8}$'),
  entrega         text not null check (entrega in ('recojo', 'envio')),
  direccion       text check (direccion is null or char_length(direccion) between 5 and 160),
  pago            text not null check (pago in ('yape', 'tarjeta', 'transferencia')),
  estado          text not null default 'recibido'
                  check (estado in ('recibido', 'preparando', 'listo', 'entregado')),
  -- céntimos; null = todavía sin precios definidos, total por confirmar
  total_centimos  integer check (total_centimos is null or total_centimos >= 0),
  lineas          jsonb not null check (jsonb_typeof(lineas) = 'array'),
  creado          timestamptz not null default now(),
  constraint envio_con_direccion check (entrega <> 'envio' or direccion is not null)
);

create index if not exists pedidos_creado_idx on public.pedidos (creado desc);
create index if not exists pedidos_estado_idx on public.pedidos (estado);

create table if not exists public.pedido_estados_log (
  id        bigint generated always as identity primary key,
  codigo    text not null references public.pedidos (codigo) on delete cascade,
  estado    text not null check (estado in ('recibido', 'preparando', 'listo', 'entregado')),
  cambiado  timestamptz not null default now()
);

create index if not exists pedido_estados_log_codigo_idx on public.pedido_estados_log (codigo);

alter table public.pedidos enable row level security;
alter table public.pedido_estados_log enable row level security;

-- Por si el proyecto da permisos por defecto a esos roles:
revoke all on public.pedidos from anon, authenticated;
revoke all on public.pedido_estados_log from anon, authenticated;
