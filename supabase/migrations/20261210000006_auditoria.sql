-- 0006 · Auditoría de operaciones relevantes, hecha por disparadores de la base (no por el cliente).
-- Cada fila de historial identifica usuario (auth.uid()), rol, operación, entidad y fecha. El cliente NO puede
-- insertar, editar ni borrar historial (ver 0007: ningún permiso de escritura para authenticated).
-- Qué NO se guarda: contraseñas ni tokens (no existen en estas tablas), el jsonb legado recibos.pago ni
-- pagos.legacy_pago (se recortan), ni el contenido de medios_pago_secreto (solo se anota que cambió).
-- No hay valores de tarjeta en ninguna de estas tablas: medios_pago solo guarda alias, marca y últimos 4.
-- Es segura de repetir.

create or replace function public.auditar() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_rol     text := public.rol_actual();
  v_old     jsonb;
  v_new     jsonb;
  v_antes   jsonb := '{}'::jsonb;
  v_despues jsonb := '{}'::jsonb;
  v_fila    jsonb;
  v_verbo   text;
  v_texto   text;
  v_accion  text;
  k         text;
begin
  v_old := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) - 'pago' - 'legacy_pago' end;
  v_new := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) - 'pago' - 'legacy_pago' end;
  v_fila := coalesce(v_new, v_old);

  -- Las cuotas de un préstamo las cubre la fila del préstamo (evita decenas de filas por cada alta o edición)
  if tg_table_name = 'recibos' and v_fila ->> 'prestamo_id' is not null then
    return null;
  end if;
  -- El secreto del medio de pago nunca se copia: solo se anota que cambió
  if tg_table_name = 'medios_pago_secreto' then
    v_old := null; v_new := null; v_fila := jsonb_build_object('id', coalesce(v_fila ->> 'medio_id', ''));
  end if;

  if tg_op = 'INSERT' then
    v_despues := coalesce(v_new, '{}'::jsonb);
  elsif tg_op = 'DELETE' then
    v_antes := coalesce(v_old, '{}'::jsonb);
  elsif tg_table_name = 'medios_pago_secreto' then
    v_despues := jsonb_build_object('cambio', true);      -- del secreto solo se anota que cambió, nunca su valor
  else
    for k in select jsonb_object_keys(v_new) loop
      if k <> 'version' and v_new -> k is distinct from v_old -> k then
        v_antes := v_antes || jsonb_build_object(k, v_old -> k);
        v_despues := v_despues || jsonb_build_object(k, v_new -> k);
      end if;
    end loop;
    if v_despues = '{}'::jsonb then return null; end if;   -- solo cambió la versión: nada que anotar
  end if;

  v_verbo := case tg_op when 'INSERT' then 'Registró' when 'UPDATE' then 'Modificó' else 'Eliminó' end;
  if tg_table_name = 'pagos' and tg_op = 'UPDATE' and v_despues ? 'anulado_en' then v_verbo := 'Anuló'; end if;

  v_texto := case tg_table_name
    when 'recibos'              then format('%s el recibo de %s (%s) por S/ %s', v_verbo, v_fila ->> 'empresa', v_fila ->> 'codigo', v_fila ->> 'monto')
    when 'prestamos'            then format('%s el préstamo de %s', v_verbo, v_fila ->> 'entidad')
    when 'pagos'                then format('%s el pago de S/ %s del recibo %s', v_verbo, v_fila ->> 'monto', v_fila ->> 'recibo_id')
    when 'proveedores'          then format('%s el proveedor %s', v_verbo, v_fila ->> 'nombre')
    when 'medios_pago'          then format('%s el medio de pago %s', v_verbo, v_fila ->> 'alias')
    when 'medios_pago_secreto'  then format('%s los datos privados de un medio de pago', v_verbo)
    when 'transacciones_pago'   then format('%s la transacción de pago del recibo %s (%s)', v_verbo, v_fila ->> 'recibo_id', v_fila ->> 'estado')
    when 'preferencias'         then format('%s las preferencias', v_verbo)
    else format('%s %s', v_verbo, tg_table_name)
  end;
  v_accion := tg_table_name || '.' || case when v_verbo = 'Anuló' then 'anular' else lower(tg_op) end;

  insert into public.historial (perfil, accion, texto, usuario_id, entidad, entidad_id, operacion, detalle)
  values (coalesce(initcap(v_rol), 'Sistema'), v_accion, v_texto, auth.uid(), tg_table_name,
          coalesce(v_fila ->> 'id', v_fila ->> 'medio_id'), tg_op,
          jsonb_strip_nulls(jsonb_build_object('antes', v_antes, 'despues', v_despues)));
  return null;
end $$;
revoke all on function public.auditar() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['recibos','prestamos','pagos','proveedores','medios_pago','medios_pago_secreto','transacciones_pago','preferencias'] loop
    if not exists (select 1 from pg_trigger where tgname = t || '_auditoria' and tgrelid = ('public.' || t)::regclass) then
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.auditar()', t || '_auditoria', t);
    end if;
  end loop;
end $$;
