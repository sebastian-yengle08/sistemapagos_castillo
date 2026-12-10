-- 0004 · Migración de datos: recibos.pago (jsonb) → public.pagos
-- NO ELIMINA NADA. La columna recibos.pago se conserva intacta; cada pago migrado guarda además una copia del
-- jsonb original en pagos.legacy_pago. Hay que ejecutar verificar_migracion_pagos() y revisar el resultado
-- ANTES de que alguien plantee quitar la columna antigua (decisión de una etapa posterior).
-- Es segura de repetir: solo migra recibos que todavía no tienen fila en pagos.
--
-- Qué hace con las inconsistencias:
--  · pago con monto o fecha ilegibles/inválidos     → NO se migra; queda listado en verificar_migracion_pagos().
--  · estado 'Pagado' sin pago jsonb                 → no hay dato que migrar; NO se cambia el estado; queda listado.
--  · estado 'Pendiente' con pago jsonb              → se migra el pago y se deja el estado como está; queda listado.
--  · huella de comprobante repetida entre pagos     → solo el primero conserva la huella (el índice único la exige);
--                                                     la huella original sigue en legacy_pago.
--  · pagos sin comprobante                          → se migran con origen 'migrado' (la regla "manual exige voucher"
--                                                     no aplica a lo histórico).

create or replace function pg_temp.a_numero(t text) returns numeric
language plpgsql immutable as $$ begin return t::numeric; exception when others then return null; end $$;
create or replace function pg_temp.a_fecha(t text) returns date
language plpgsql immutable as $$ begin return t::date; exception when others then return null; end $$;

insert into public.pagos (recibo_id, monto, interes, fecha, medio, origen, comprobante_path, comprobante_hash, registrado_en, legacy_pago)
select x.id, x.monto, x.interes, x.fecha, x.medio, 'migrado', x.ruta,
       case when x.huella ~ '^[0-9a-f]{64}$' and row_number() over (partition by x.huella order by x.id) = 1 then x.huella end,
       x.fecha::timestamptz, x.pago
  from (
    select r.id, r.pago,
           round(pg_temp.a_numero(r.pago ->> 'monto'), 2)                         as monto,
           round(coalesce(pg_temp.a_numero(r.pago ->> 'interes'), 0), 2)           as interes,
           pg_temp.a_fecha(r.pago ->> 'fecha')                                    as fecha,
           left(coalesce(nullif(btrim(r.pago ->> 'medio'), ''), 'Sin dato'), 40)  as medio,
           nullif(r.pago ->> 'fotoPath', '')                                      as ruta,
           nullif(r.pago ->> 'fotoHash', '')                                      as huella
      from public.recibos r
     where r.pago is not null
       and jsonb_typeof(r.pago) = 'object'
       and not exists (select 1 from public.pagos p where p.recibo_id = r.id)
  ) x
 where x.monto is not null and x.monto >= 0 and x.monto < 10000000000
   and x.interes >= 0 and x.interes < 10000000000
   and x.fecha is not null;

-- Revisión posterior a la migración (solo administrador: se ejecuta en el SQL Editor)
create or replace function public.verificar_migracion_pagos()
returns table (chequeo text, cantidad bigint, ejemplos text[])
language sql stable as $$
  select 'recibos_con_pago_json', count(*), null::text[] from public.recibos where pago is not null
  union all
  select 'pagos_migrados', count(*), null::text[] from public.pagos where origen = 'migrado'
  union all
  select 'json_sin_migrar (monto o fecha ilegibles)', count(*), (array_agg(r.id))[1:10]
    from public.recibos r where r.pago is not null and not exists (select 1 from public.pagos p where p.recibo_id = r.id)
  union all
  select 'pagado_sin_pago', count(*), (array_agg(r.id))[1:10]
    from public.recibos r where r.estado = 'Pagado' and not exists (select 1 from public.pagos p where p.recibo_id = r.id and p.anulado_en is null)
  union all
  select 'pendiente_con_pago_vigente', count(*), (array_agg(r.id))[1:10]
    from public.recibos r where r.estado = 'Pendiente' and exists (select 1 from public.pagos p where p.recibo_id = r.id and p.anulado_en is null)
  union all
  select 'pagos_sin_comprobante', count(*), (array_agg(p.recibo_id))[1:10]
    from public.pagos p where p.comprobante_path is null and p.anulado_en is null
  union all
  select 'comprobantes_sin_archivo', count(*), (array_agg(p.recibo_id))[1:10]
    from public.pagos p
   where p.comprobante_path is not null and p.anulado_en is null
     and not exists (select 1 from storage.objects o where o.bucket_id = 'vouchers' and o.name = p.comprobante_path)
  union all
  select 'monto_distinto_del_recibo (sin mora)', count(*), (array_agg(r.id))[1:10]
    from public.pagos p join public.recibos r on r.id = p.recibo_id
   where p.anulado_en is null and r.prestamo_id is null and p.monto <> r.monto
$$;
revoke all on function public.verificar_migracion_pagos() from public, anon, authenticated;
