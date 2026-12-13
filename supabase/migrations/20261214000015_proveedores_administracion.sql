-- Campos opcionales: no alteran los proveedores históricos.
alter table public.proveedores add column if not exists documento text;
alter table public.proveedores add column if not exists correo text;
alter table public.proveedores add column if not exists telefono text;
alter table public.proveedores drop constraint if exists proveedor_documento_valido;
alter table public.proveedores add constraint proveedor_documento_valido check (documento is null or documento ~ '^([0-9]{8}|[0-9]{11})$');
alter table public.proveedores drop constraint if exists proveedor_correo_valido;
alter table public.proveedores add constraint proveedor_correo_valido check (correo is null or (length(correo) <= 254 and correo ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'));
alter table public.proveedores drop constraint if exists proveedor_telefono_valido;
alter table public.proveedores add constraint proveedor_telefono_valido check (telefono is null or telefono ~ '^\+?[0-9]{7,15}$');

-- La referencia bancaria heredada queda preservada, sin acceso directo de los clientes.
revoke select on public.proveedores from authenticated;
revoke insert (referencia,celular), update (referencia,celular) on public.proveedores from authenticated;
grant select (id,nombre,destino,activo,creado_por,creado_en,version,documento,correo,telefono) on public.proveedores to authenticated;
grant insert (documento,correo,telefono), update (documento,correo,telefono) on public.proveedores to authenticated;
-- Los detalles de auditoría históricos pueden contener referencias financieras.
revoke select on public.historial from authenticated;
grant select (id,perfil,accion,texto,ts,usuario_id,entidad,entidad_id,operacion) on public.historial to authenticated;

-- Acceso explícito al detalle de auditoría, con los destinos heredados omitidos.
create or replace function public.historial_seguro()
returns table (id text, perfil text, accion text, texto text, ts timestamptz, usuario_id uuid, entidad text, entidad_id text, operacion text, detalle jsonb)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if public.rol_actual() is distinct from 'gerente' then
    raise exception 'solo_gerente' using errcode = '42501';
  end if;
  return query select h.id, h.perfil, h.accion, h.texto, h.ts, h.usuario_id, h.entidad, h.entidad_id, h.operacion,
    case when h.entidad = 'proveedores' then h.detalle #- '{antes,referencia}' #- '{despues,referencia}' #- '{antes,celular}' #- '{despues,celular}' else h.detalle end
    from public.historial h;
end $$;
revoke all on function public.historial_seguro() from public, anon, authenticated;
grant execute on function public.historial_seguro() to authenticated;

create or replace function public.validar_proveedor_activo() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if new.proveedor_id is not null and (tg_op = 'INSERT' or new.proveedor_id is distinct from old.proveedor_id) then
    perform 1 from public.proveedores where id = new.proveedor_id and activo for share;
    if not found then raise exception 'proveedor_inactivo' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
revoke all on function public.validar_proveedor_activo() from public, anon, authenticated;
drop trigger if exists validar_proveedor_activo on public.recibos;
create trigger validar_proveedor_activo before insert or update of proveedor_id on public.recibos
for each row execute function public.validar_proveedor_activo();
