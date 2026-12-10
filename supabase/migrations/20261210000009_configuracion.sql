-- Lectura administrativa limitada y cambio atómico del medio predeterminado.
create or replace function public.listar_cuentas()
returns table (id uuid, correo text, rol text, bloqueada boolean)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if public.rol_actual() is distinct from 'gerente' then
    raise exception 'solo_gerente' using errcode = '42501';
  end if;
  return query select u.id, u.email::text, u.raw_app_meta_data ->> 'rol',
    (u.deleted_at is not null or coalesce(u.banned_until > now(), false))
    from auth.users u order by u.email;
end $$;
revoke all on function public.listar_cuentas() from public, anon, authenticated;
grant execute on function public.listar_cuentas() to authenticated;

create or replace function public.seleccionar_medio_predeterminado(p_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if public.rol_actual() is distinct from 'gerente' then
    raise exception 'solo_gerente' using errcode = '42501';
  end if;
  lock table public.medios_pago in share row exclusive mode;
  if not exists (select 1 from public.medios_pago where id = p_id and estado = 'activo') then
    raise exception 'medio_invalido' using errcode = '22023';
  end if;
  update public.medios_pago set predeterminado = false where predeterminado and id <> p_id;
  update public.medios_pago set predeterminado = true where id = p_id and not predeterminado;
end $$;
revoke all on function public.seleccionar_medio_predeterminado(uuid) from public, anon, authenticated;
grant execute on function public.seleccionar_medio_predeterminado(uuid) to authenticated;
