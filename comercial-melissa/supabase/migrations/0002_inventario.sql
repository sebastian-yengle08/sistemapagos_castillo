-- Marcas, gamas y stock. Todo editable por la dueña desde el panel.
-- Los productos siguen definidos en el código hasta que Erika entregue la lista real;
-- aquí solo se guardan los ajustes por producto (marca, gama, stock).
-- Solo el servidor (clave de servicio) lee y escribe: RLS activado y sin políticas.

create table if not exists public.marcas (
  id      bigint generated always as identity primary key,
  nombre  text not null check (char_length(nombre) between 2 and 40)
);
create unique index if not exists marcas_nombre_uq on public.marcas (lower(nombre));

create table if not exists public.gamas (
  id      bigint generated always as identity primary key,
  nombre  text not null check (char_length(nombre) between 2 and 40)
);
create unique index if not exists gamas_nombre_uq on public.gamas (lower(nombre));

-- stock null = no se controla (es opcional). Se cuenta en la unidad de venta del
-- producto: docenas, planchas o unidades.
create table if not exists public.producto_ajustes (
  slug      text primary key,
  marca_id  bigint references public.marcas (id) on delete set null,
  gama_id   bigint references public.gamas (id) on delete set null,
  stock     integer check (stock is null or stock >= 0)
);

create table if not exists public.stock_movimientos (
  id      bigint generated always as identity primary key,
  slug    text not null,
  delta   integer not null check (delta <> 0),
  motivo  text not null check (motivo in ('pedido', 'ajuste', 'devolucion')),
  creado  timestamptz not null default now()
);
create index if not exists stock_movimientos_slug_idx on public.stock_movimientos (slug, creado desc);

-- Descuento atómico: si hay stock controlado y no alcanza, no descuenta y devuelve false.
-- Sin fila de ajustes o con stock null, el producto no se controla y devuelve true.
create or replace function public.descontar_stock(p_slug text, p_cantidad integer)
returns boolean
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_stock integer;
begin
  if p_cantidad is null or p_cantidad < 1 then
    return false;
  end if;
  select stock into v_stock from public.producto_ajustes where slug = p_slug for update;
  if not found or v_stock is null then
    return true;
  end if;
  if v_stock < p_cantidad then
    return false;
  end if;
  update public.producto_ajustes set stock = stock - p_cantidad where slug = p_slug;
  insert into public.stock_movimientos (slug, delta, motivo) values (p_slug, -p_cantidad, 'pedido');
  return true;
end;
$$;

alter table public.marcas enable row level security;
alter table public.gamas enable row level security;
alter table public.producto_ajustes enable row level security;
alter table public.stock_movimientos enable row level security;

revoke all on public.marcas, public.gamas, public.producto_ajustes, public.stock_movimientos from anon, authenticated;
revoke execute on function public.descontar_stock(text, integer) from public, anon, authenticated;
