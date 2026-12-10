-- Se conserva el registro de medios antiguos y sus referencias financieras.
update public.medios_pago
set estado = 'inactivo', predeterminado = false
where (tipo <> 'tarjeta' or marca is null or marca not in ('Visa','Mastercard','American Express','Otra'))
  and (estado <> 'inactivo' or predeterminado);

create or replace function public.restringir_medios_operativos()
returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if new.tipo = 'tarjeta' and new.marca in ('Visa','Mastercard','American Express','Otra') then
    -- Un medio histórico no se convierte en tarjeta: sus referencias deben seguir identificándolo.
    if tg_op = 'UPDATE' and (old.tipo <> 'tarjeta' or old.marca is null or old.marca not in ('Visa','Mastercard','American Express','Otra')) then
      raise exception 'medio_historico_incompatible' using errcode = '23514';
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.tipo is not distinct from old.tipo and new.marca is not distinct from old.marca
     and new.estado = 'inactivo' and not new.predeterminado then
    return new;
  end if;
  raise exception 'solo_tarjetas' using errcode = '23514';
end $$;
revoke all on function public.restringir_medios_operativos() from public, anon, authenticated;
drop trigger if exists restringir_medios_operativos on public.medios_pago;
create trigger restringir_medios_operativos before insert or update on public.medios_pago
for each row execute function public.restringir_medios_operativos();

drop policy if exists medios_leer_asistente on public.medios_pago;
create policy medios_leer_asistente on public.medios_pago for select to authenticated
  using ((select public.rol_actual()) = 'asistente' and estado = 'activo' and tipo = 'tarjeta'
         and marca in ('Visa','Mastercard','American Express','Otra'));

create or replace function public.seleccionar_medio_predeterminado(p_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if public.rol_actual() is distinct from 'gerente' then
    raise exception 'solo_gerente' using errcode = '42501';
  end if;
  lock table public.medios_pago in share row exclusive mode;
  if not exists (select 1 from public.medios_pago where id = p_id and estado = 'activo'
                 and tipo = 'tarjeta' and marca in ('Visa','Mastercard','American Express','Otra')) then
    raise exception 'medio_invalido' using errcode = '22023';
  end if;
  update public.medios_pago set predeterminado = false where predeterminado and id <> p_id;
  update public.medios_pago set predeterminado = true where id = p_id and not predeterminado;
end $$;
revoke all on function public.seleccionar_medio_predeterminado(uuid) from public, anon, authenticated;
grant execute on function public.seleccionar_medio_predeterminado(uuid) to authenticated;

-- Los destinos heredados siguen consultables y editables sin cambiarlos ni crear otros nuevos.
create or replace function public.restringir_destino_proveedor()
returns trigger language plpgsql set search_path = pg_catalog, public, pg_temp as $$
begin
  if new.destino not in ('Yape','Plin') then return new; end if;
  if tg_op = 'UPDATE' and new.destino = old.destino then return new; end if;
  raise exception 'destino_no_disponible' using errcode = '23514';
end $$;
revoke all on function public.restringir_destino_proveedor() from public, anon, authenticated;
drop trigger if exists restringir_destino_proveedor on public.proveedores;
create trigger restringir_destino_proveedor before insert or update on public.proveedores
for each row execute function public.restringir_destino_proveedor();
