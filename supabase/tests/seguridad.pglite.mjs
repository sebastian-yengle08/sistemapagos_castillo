// Pruebas de seguridad e integridad de las migraciones de Supabase, sobre PostgreSQL real (PGlite, en WASM).
//
// Cómo correrlas (no están en package.json a propósito: no se agrega ninguna dependencia al proyecto):
//   npm i --no-save @electric-sql/pglite        (o define PGLITE_PATH con la URL file:// del index.js de PGlite)
//   node supabase/tests/seguridad.pglite.mjs
//
// QUÉ SON Y QUÉ NO: ejecutan las migraciones tal cual contra PostgreSQL, con los roles anon/authenticated/service_role
// y los esquemas auth/storage de Supabase EMULADOS (ver ARMAZON). Prueban RLS, permisos, funciones, restricciones y
// auditoría. NO prueban: GoTrue (login real, JWT firmados), la API de Storage (tipos MIME y tamaño máximo del bucket,
// URL firmadas) ni PostgREST. Tampoco concurrencia real (una sola conexión): la barrera contra el pago doble
// simultáneo es el índice único pagos_vigente_idx, que sí se prueba por inserción directa.
import test, { describe, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { randomUUID, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const { PGlite } = await import(process.env.PGLITE_PATH ?? '@electric-sql/pglite')
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const migraciones = readdirSync(path.join(raiz, 'migrations')).filter((f) => f.endsWith('.sql')).sort()
const leer = (f) => readFileSync(path.join(raiz, 'migrations', f), 'utf8').replace(/^﻿/, '')   // la 00020 trae BOM
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())

// ── Emulación mínima de lo que Supabase ya trae ─────────────────────────────
const ARMAZON = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text,
    raw_app_meta_data jsonb not null default '{}', raw_user_meta_data jsonb not null default '{}',
    banned_until timestamptz, deleted_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(coalesce(current_setting('request.jwt.claim.sub', true),
                           (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id),
    name text, owner uuid default auth.uid());
  alter table storage.objects enable row level security;
  grant usage on schema public, auth, storage to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant all on all tables in schema storage to service_role;
  -- Supabase concede todo a estos roles sobre lo que se crea en public; las migraciones deben recortarlo
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`
const G = '00000000-0000-4000-8000-0000000000a1'   // gerente
const A = '00000000-0000-4000-8000-0000000000b1'   // asistente
const A2 = '00000000-0000-4000-8000-0000000000b2'  // segundo asistente (varias cuentas por rol)
const N = '00000000-0000-4000-8000-0000000000c1'   // sin rol
const U = '00000000-0000-4000-8000-0000000000c2'   // rol solo en user_metadata (no vale)

async function nuevaBase({ hasta = 99, antes } = {}) {
  const db = new PGlite()
  await db.exec(ARMAZON)
  await db.exec(`
    insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
      ('${G}', 'g@prueba.test',  '{"rol":"gerente"}',  '{}'),
      ('${A}', 'a@prueba.test',  '{"rol":"asistente"}', '{}'),
      ('${A2}','a2@prueba.test', '{"rol":"asistente"}', '{}'),
      ('${N}', 'n@prueba.test',  '{}', '{}'),
      ('${U}', 'u@prueba.test',  '{}', '{"rol":"gerente"}')`)
  for (const [i, f] of migraciones.entries()) {
    if (i + 1 > hasta) break
    await db.exec(leer(f))
    if (antes && i + 1 === antes.despuesDe) await antes.hacer(db)
  }
  return db
}
async function sesion(db, quien) {
  await db.exec('reset role')
  if (quien === 'admin') return db.exec(`select set_config('request.jwt.claims', '', false)`)
  if (quien === 'anon') return db.exec(`select set_config('request.jwt.claims', '', false); set role anon`)
  const claims = typeof quien === 'object' ? quien : { sub: quien, role: 'authenticated' }
  return db.exec(`select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false); set role authenticated`)
}
async function intentar(db, sql, params = []) {
  try {
    const r = await db.query(sql, params)
    return { ok: true, rows: r.rows, n: r.rows.length || r.affectedRows || 0 }
  } catch (e) {
    return { ok: false, codigo: e.code, msg: String(e.message) }
  }
}
const como = async (db, quien, sql, params) => { await sesion(db, quien); return intentar(db, sql, params) }
const exito = (r, m) => assert.ok(r.ok, `${m ?? 'debía funcionar'}: ${r.msg}`)
const falla = (r, patron, m) => { assert.ok(!r.ok, m ?? 'debía fallar'); if (patron) assert.match(r.codigo + ' ' + r.msg, patron) }
const sinFilas = (r, m) => { assert.ok(r.ok, `${m ?? ''}: ${r.msg}`); assert.equal(r.n, 0, m ?? 'no debía afectar filas') }

// Ayudantes de negocio
const subir = async (db, uid = A) => {
  const nombre = `${randomUUID()}.jpg`
  exito(await como(db, uid, `insert into storage.objects (bucket_id, name) values ('vouchers', $1)`, [nombre]), 'subir voucher')
  return nombre
}
const numOp = () => String(Math.floor(Math.random() * 1e12)).padStart(12, '0')
const huella = () => randomBytes(32).toString('hex')
const nuevoRecibo = async (db, { codigo, monto = 100, empresa = 'Empresa Prueba', tipo = 'Servicio' } = {}) => {
  const id = `r_${randomUUID().replace(/-/g, '')}`
  exito(await como(db, A, `insert into recibos (id, tipo, empresa, codigo, fecha_limite, monto) values ($1,$2,$3,$4,'2026-12-31',$5)`,
    [id, tipo, empresa, codigo ?? `C-${Math.floor(Math.random() * 1e9)}`, monto]), 'crear recibo')
  return id
}
const pagar = async (db, reciboId, { quien = A, interes = 0, fecha = hoy, medio = 'Yape', ruta, hash, operacion } = {}) => {
  ruta ??= await subir(db, A)
  return como(db, quien, `select public.registrar_pago($1,$2,$3::date,$4,$5,$6,null,$7) as id`, [reciboId, interes, fecha, medio, ruta, hash ?? huella(), operacion ?? numOp()])
}
const admin = async (db, sql, params) => como(db, 'admin', sql, params)

test('3.4.C.2.A proveedores y medios: permisos, privacidad e integridad', async () => {
  const db = await nuevaBase()
  const r = await como(db, A, `insert into proveedores (nombre,destino,documento,correo,telefono) values ('Proveedor prueba','Cuenta bancaria','12345678','contacto@example.test','987654321') returning id`)
  exito(r)
  const id = r.rows[0].id
  exito(await como(db, A, `update proveedores set correo='nuevo@example.test' where id=$1`, [id]))
  falla(await como(db, A, `update proveedores set documento='123' where id=$1`, [id]), /23514/)
  falla(await como(db, A, `update proveedores set correo='incorrecto' where id=$1`, [id]), /23514/)
  falla(await como(db, A, `update proveedores set telefono='abc' where id=$1`, [id]), /23514/)
  falla(await como(db, G, `insert into proveedores (nombre,destino) values ('Gerente','Otro')`), /42501/)
  sinFilas(await como(db, G, `update proveedores set activo=false where id=$1`, [id]))
  falla(await como(db, A, `select referencia from proveedores`), /42501/)
  falla(await como(db, G, `select referencia from proveedores`), /42501/)
  falla(await como(db, A, `select celular from proveedores`), /42501/)
  falla(await como(db, G, `select detalle from historial`), /42501/)
  falla(await como(db, A, `update proveedores set referencia='secreto' where id=$1`, [id]), /42501/)
  exito(await como(db, A, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto,proveedor_id) values ('hist','Proveedor','Proveedor prueba','C-1','2026-12-31',10,$1)`, [id]))
  exito(await como(db, A, `update proveedores set activo=false where id=$1`, [id]))
  falla(await como(db, A, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto,proveedor_id) values ('nuevo','Proveedor','Proveedor prueba','C-2','2026-12-31',10,$1)`, [id]), /proveedor_inactivo/)
  exito(await como(db, A, `update recibos set monto=11 where id='hist'`))
  assert.equal((await como(db, A, `select proveedor_id from recibos where id='hist'`)).rows[0].proveedor_id, id)
  exito(await pagar(db, 'hist'))
  exito(await como(db, A, `update proveedores set activo=true where id=$1`, [id]))
  exito(await como(db, A, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto,proveedor_id) values ('nuevo','Proveedor','Proveedor prueba','C-2','2026-12-31',10,$1)`, [id]))
  falla(await como(db, A, `delete from proveedores where id=$1`, [id]), /42501/)
  const medio = await como(db, G, `insert into medios_pago (alias,tipo,marca,ultimos4) values ('Tarjeta prueba','tarjeta','Visa','1234') returning id`)
  exito(medio)
  exito(await como(db, G, `select seleccionar_medio_predeterminado($1)`, [medio.rows[0].id]))
  sinFilas(await como(db, A, `update medios_pago set estado='inactivo' where id=$1`, [medio.rows[0].id]))
  falla(await como(db, A, `insert into medios_pago (alias,tipo,marca,ultimos4) values ('Tarjeta asistente','tarjeta','Visa','1234')`), /42501/)
  falla(await como(db, G, `insert into medios_pago (alias,tipo,marca,ultimos4) values ('4111111111111111','tarjeta','Visa','1234')`), /23514/)
  await db.close()
})

test('activación: reserva agrupada de obligaciones individuales sin confirmar el dispositivo', async () => {
  const db = await nuevaBase()
  await admin(db, `update preferencias set notificaciones = true where id = true`)
  const ids = []
  for (let i = 0; i < 2; i++) {
    const id = await nuevoRecibo(db)
    await admin(db, `update recibos set fecha_limite = $1::date where id = $2`, [hoy, id])
    ids.push(id)
  }
  const s = (await admin(db, `select registrar_suscripcion_push($1::uuid, $2, $3, $4) id`, [A, 'https://fcm.googleapis.com/fcm/send/pendiente', 'B' + 'A'.repeat(86), 'C'.repeat(22)])).rows[0].id
  falla(await admin(db, `select * from reservar_vencimientos_programados($1::uuid,$2::uuid,$3::date,$4::text[])`, [s,A,hoy,ids]), /suscripcion_no_confirmada/)
  falla(await como(db, A, `select * from reservar_vencimientos_programados($1::uuid,$2::uuid,$3::date,$4::text[])`, [s,A,hoy,ids]), /42501/)
  const pendientes = await admin(db, `select * from vencimientos_activacion($1::uuid,$2::uuid,$3::date)`, [s,A,hoy])
  assert.deepEqual(pendientes.rows.map(x => x.recibo_id), [...ids].sort())
  falla(await como(db, A, `select * from vencimientos_activacion($1::uuid,$2::uuid,$3::date)`, [s,A,hoy]), /42501/)
  falla(await admin(db, `select * from vencimientos_activacion($1::uuid,$2::uuid,$3::date)`, [s,G,hoy]), /suscripcion_inexistente/)
  const r = await admin(db, `select * from reservar_vencimientos_activacion($1::uuid, $2::uuid, $3::date, $4::text[])`, [s, A, hoy, ids])
  exito(r)
  assert.equal(r.rows[0].reservados.length, 2)
  assert.equal((await admin(db, `select confirmada_en from push_suscripciones where id=$1`, [s])).rows[0].confirmada_en, null)
  const d = await admin(db, `select recibo_id from push_envios where grupo_aviso=$1 order by recibo_id`, [r.rows[0].grupo])
  assert.deepEqual(d.rows.map(x => x.recibo_id), [...ids].sort())
  const again = await admin(db, `select * from reservar_vencimientos_activacion($1::uuid, $2::uuid, $3::date, $4::text[])`, [s, A, hoy, ids])
  assert.equal(again.rows[0].reservados.length, 0)
  const cron = await admin(db, `select * from reservar_aviso_push($1::uuid,$2::uuid,$3::date,'vence_hoy_resumen',null)`, [s, A, hoy])
  assert.equal(cron.rows[0].motivo, 'solapamiento_historico')
  for (const quien of ['anon', A]) {
    falla(await como(db, quien, `select * from reservar_vencimientos_activacion($1::uuid,$2::uuid,$3::date,$4::text[])`, [s,A,hoy,ids]), /42501/)
    falla(await como(db, quien, `select finalizar_lote_activacion($1::uuid,$2::uuid,'enviado',null)`, [r.rows[0].grupo,A]), /42501/)
  }
  falla(await admin(db, `select * from reservar_vencimientos_activacion($1::uuid,$2::uuid,$3::date,$4::text[])`, [s,G,hoy,ids]), /suscripcion_inexistente/)
  exito(await admin(db, `select finalizar_lote_activacion($1::uuid,$2::uuid,'enviado',null)`, [r.rows[0].grupo,A]))
  assert.ok((await admin(db, `select confirmada_en from push_suscripciones where id=$1`, [s])).rows[0].confirmada_en)
  exito(await admin(db, `select * from reservar_vencimientos_programados($1::uuid,$2::uuid,$3::date,$4::text[])`, [s,A,hoy,ids]))
  falla(await admin(db, `select finalizar_lote_activacion($1::uuid,$2::uuid,'enviado',null)`, [r.rows[0].grupo,A]), /reserva_perdida/)
  await db.close()
})

test('activación: historial, exclusión, preferencia y aislamiento por dispositivo', async () => {
  const db = await nuevaBase()
  const reg = async (suffix) => (await admin(db, `select registrar_suscripcion_push($1::uuid,$2,$3,$4) id`, [A, `https://fcm.googleapis.com/fcm/send/${suffix}`, 'B'+'A'.repeat(86), 'C'.repeat(22)])).rows[0].id
  const s1 = await reg('hist'), s2 = await reg('otro')
  const id = await nuevoRecibo(db)
  await admin(db, `update recibos set fecha_limite=$1::date where id=$2`, [hoy,id])
  const reserva = (s, ids = [id]) => admin(db, `select * from reservar_vencimientos_activacion($1::uuid,$2::uuid,$3::date,$4::text[])`, [s,A,hoy,ids])
  assert.equal((await reserva(s1)).rows[0].motivo, 'avisos_desactivados')
  await admin(db, `update preferencias set notificaciones=true where id=true`)
  const pagada = await nuevoRecibo(db)
  await admin(db, `update recibos set fecha_limite=$1::date where id=$2`, [hoy,pagada])
  exito(await pagar(db, pagada))
  falla(await reserva(s2, [pagada]), /recibo_no_elegible/)
  await admin(db, `insert into push_envios(suscripcion_id,usuario_id,fecha,evento,estado) values ($1,$2,$3,'vence_hoy_resumen','enviado')`, [s1,A,hoy])
  assert.equal((await reserva(s1)).rows[0].motivo, 'resumen_historico')
  const lote = await reserva(s2); assert.deepEqual(lote.rows[0].reservados, [id])
  exito(await admin(db, `select finalizar_lote_activacion($1::uuid,$2::uuid,'fallido','push_500')`, [lote.rows[0].grupo,A]))
  assert.equal((await admin(db, `select confirmada_en from push_suscripciones where id=$1`, [s2])).rows[0].confirmada_en, null)
  await admin(db, `update recibos set cancelado_en=now() where id=$1`, [id])
  falla(await reserva(s2), /recibo_no_elegible/)
  assert.equal((await admin(db, `select count(*)::int n from push_envios where suscripcion_id=$1 and evento='vence_hoy_resumen'`, [s1])).rows[0].n, 1)
  await db.close()
})

test('3.4.C.2.A conserva referencias financieras históricas sin exponerlas', async () => {
  const db = await nuevaBase({ antes: { despuesDe: 12, hacer: async d => {
    await d.exec(`insert into proveedores (nombre,destino,referencia) values ('Proveedor heredado','Cuenta bancaria','cuenta sensible')`)
    await d.exec(`update proveedores set referencia='cuenta nueva' where nombre='Proveedor heredado'`)
    await d.exec(`insert into historial (perfil,accion,texto,entidad,detalle) values ('Sistema','test','Prueba','recibos','{"despues":{"monto":10}}')`)
  } } })
  assert.equal((await admin(db, `select referencia from proveedores where nombre='Proveedor heredado'`)).rows[0].referencia, 'cuenta nueva')
  falla(await como(db, G, `select referencia from proveedores`), /42501/)
  falla(await como(db, G, `select detalle from historial`), /42501/)
  const auditoria = await como(db, G, `select detalle from public.historial_seguro() where entidad='proveedores'`)
  exito(auditoria)
  assert.ok(auditoria.rows.length > 0)
  assert.doesNotMatch(JSON.stringify(auditoria.rows), /cuenta sensible|cuenta nueva/)
  assert.match(JSON.stringify(auditoria.rows), /Proveedor heredado/)
  const otros = await como(db, G, `select detalle from public.historial_seguro() where entidad='recibos'`)
  assert.equal(otros.rows[0].detalle.despues.monto, 10)
  falla(await como(db, A, `select * from public.historial_seguro()`), /solo_gerente|42501/)
  falla(await como(db, 'anon', `select * from public.historial_seguro()`), /42501/)
  await db.close()
})

// ═══ 0. Migraciones ═════════════════════════════════════════════════════════
describe('0 · migraciones', () => {
  test('se aplican en orden y repetirlas no falla ni duplica datos', async () => {
    const db = await nuevaBase()
    for (const f of migraciones) await db.exec(leer(f))   // segunda pasada completa
    const r = await admin(db, `select (select count(*) from preferencias)::int as pref, (select count(*) from storage.buckets where id='vouchers')::int as b`)
    assert.deepEqual(r.rows[0], { pref: 1, b: 1 })
  })
  test('schema.sql ya no contiene sentencias ejecutables (no puede reintroducir políticas anónimas)', () => {
    const sql = readFileSync(path.join(raiz, 'schema.sql'), 'utf8')
    const sinComentarios = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('').trim()
    assert.equal(sinComentarios, '')
  })
  test('migración de pagos legados: preserva, no borra y reporta inconsistencias', async () => {
    const hash = 'ab'.repeat(32)
    const db = await nuevaBase({
      antes: {
        despuesDe: 2,
        hacer: async (d) => {
          await d.exec(`
            insert into recibos (id, tipo, empresa, codigo, fecha_limite, monto, estado, pago) values
              ('l_ok',    'Servicio','Luz Sur','L-1','2026-03-10', 100, 'Pagado',   '{"monto":100,"interes":0,"fecha":"2026-03-09","medio":"Yape","fotoPath":"11111111-1111-4111-8111-111111111111.jpg","fotoHash":"${hash}"}'),
              ('l_dup',   'Servicio','Agua Sur','L-2','2026-03-10', 50,  'Pagado',   '{"monto":50,"interes":0,"fecha":"2026-03-09","medio":"Visa","fotoHash":"${hash}"}'),
              ('l_malo',  'Servicio','Gas Sur','L-3','2026-03-10', 70,  'Pagado',   '{"monto":"abc","fecha":"2026-03-09","medio":"Yape"}'),
              ('l_fecha', 'Servicio','Net Sur','L-4','2026-03-10', 80,  'Pagado',   '{"monto":80,"fecha":"2026-02-31","medio":"Yape"}'),
              ('l_sinpago','Servicio','Tel Sur','L-5','2026-03-10', 90, 'Pagado',   null),
              ('l_pend',  'Servicio','Cable Sur','L-6','2026-03-10', 60, 'Pendiente','{"monto":60,"fecha":"2026-03-09","medio":"Efectivo"}'),
              ('l_cero',  'Servicio','Cero Sur','L-7','2026-03-10', 0,  'Pendiente', null)`)
        },
      },
    })
    const pagos = (await admin(db, `select recibo_id, monto, medio, origen, comprobante_hash, legacy_pago is not null as copia from pagos order by recibo_id`)).rows
    assert.deepEqual(pagos.map((p) => p.recibo_id), ['l_dup', 'l_ok', 'l_pend'])
    assert.ok(pagos.every((p) => p.origen === 'migrado' && p.copia))
    assert.equal(pagos.filter((p) => p.comprobante_hash).length, 1, 'la huella repetida solo se conserva una vez')
    // La columna antigua sigue intacta
    const json = (await admin(db, `select count(*)::int as n from recibos where pago is not null`)).rows[0].n
    assert.equal(json, 5)
    const v = Object.fromEntries((await admin(db, `select chequeo, cantidad::int as n from verificar_migracion_pagos()`)).rows.map((r) => [r.chequeo, r.n]))
    assert.equal(v['pagos_migrados'], 3)
    assert.equal(v['json_sin_migrar (monto o fecha ilegibles)'], 2)
    assert.equal(v['pagado_sin_pago'], 3)           // l_malo, l_fecha y l_sinpago: Pagado sin fila en pagos
    assert.equal(v['pendiente_con_pago_vigente'], 1) // l_pend
    // Los clientes no pueden ejecutar la verificación
    falla(await como(db, G, `select * from verificar_migracion_pagos()`), /42501/)
  })
})

// ═══ Escenario común para el resto ═════════════════════════════════════════
test('medios heredados se conservan inactivos y solo las tarjetas son operativas', async () => {
  const db = await nuevaBase({ antes: { despuesDe: 11, hacer: async d => {
    await d.exec(`insert into medios_pago (alias,tipo,marca,ultimos4,estado,predeterminado) values ('Billetera antigua','billetera','Yape',null,'activo',true), ('Cuenta antigua','cuenta',null,null,'activo',false), ('Tarjeta antigua','tarjeta','Plin','1234','activo',false)`)
    await d.exec(`insert into proveedores (nombre,destino,celular) values ('Proveedor histórico','Yape','999000111')`)
  } } })
  const anteriores = (await como(db, G, `select alias, estado, predeterminado from medios_pago order by alias`)).rows
  assert.equal(anteriores.length, 3)
  assert.ok(anteriores.every(m => m.estado === 'inactivo' && !m.predeterminado))
  assert.equal((await como(db, A, `select * from medios_pago`)).n, 0)
  falla(await como(db, G, `insert into medios_pago (alias,tipo,marca) values ('Nueva billetera','billetera','Yape')`), /23514/)
  falla(await como(db, G, `insert into medios_pago (alias,tipo,marca,ultimos4) values ('Falsa tarjeta','tarjeta','Plin','1234')`), /23514/)
  falla(await como(db, G, `update medios_pago set estado='activo' where alias='Billetera antigua'`), /23514/)
  falla(await como(db, G, `update medios_pago set predeterminado=true where alias='Billetera antigua'`), /23514/)
  const viejo = (await como(db, G, `select id from medios_pago where alias='Billetera antigua'`)).rows[0].id
  falla(await como(db, G, `select public.seleccionar_medio_predeterminado($1)`, [viejo]), /medio_invalido/)
  exito(await como(db, G, `insert into medios_pago (alias,tipo,marca,ultimos4) values ('Tarjeta válida','tarjeta','Visa','4321')`))
  assert.equal((await como(db, A, `select * from medios_pago`)).n, 1)
  falla(await como(db, A, `insert into medios_pago (alias,tipo,marca,ultimos4) values ('Tarjeta asistente','tarjeta','Visa','4321')`), /42501/)
  falla(await como(db, A, `insert into proveedores (nombre,destino) values ('Proveedor nuevo','Plin')`), /23514/)
  exito(await como(db, A, `update proveedores set nombre='Proveedor histórico editado' where destino='Yape'`))
  assert.equal((await admin(db, `select celular from proveedores where destino='Yape'`)).rows[0].celular, '999000111')
  falla(await como(db, A, `select celular from proveedores`), /42501/)
  falla(await como(db, A, `update proveedores set destino='Plin' where destino='Yape'`), /23514/)
})

describe('Seguridad e integridad', () => {
  let db
  before(async () => { db = await nuevaBase() })

  // ── 1 · Acceso anónimo ──────────────────────────────────────────────────
  test('1 · anónimo: no lee ni escribe nada, no llama funciones ni ve comprobantes', async () => {
    for (const t of ['recibos','prestamos','historial','pagos','proveedores','medios_pago','medios_pago_secreto','transacciones_pago','preferencias','perfiles']) {
      falla(await como(db, 'anon', `select * from public.${t}`), /42501/, `anon leyó ${t}`)
    }
    falla(await como(db, 'anon', `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto) values ('x','Servicio','Prueba','X1','2026-12-31',1)`), /42501/)
    falla(await como(db, 'anon', `select public.registrar_pago('x',0,'${hoy}','Yape','x','x')`), /42501/)
    falla(await como(db, 'anon', `select public.crear_prestamo('Banco',  'Titular', 1, 10, '${hoy}')`), /42501/)
    falla(await como(db, 'anon', `select public.rol_actual()`), /42501/)
    falla(await como(db, 'anon', `select * from storage.objects`), /42501/)
    const b = (await admin(db, `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'vouchers'`)).rows[0]
    assert.equal(b.public, false, 'el bucket debe ser privado')
  })

  // ── 3 · Escrituras permitidas ───────────────────────────────────────────
  let reciboLibre
  test('3 · el asistente crea, edita y elimina obligaciones; la autoría la fija el servidor', async () => {
    reciboLibre = await nuevoRecibo(db, { codigo: 'LIBRE-1', empresa: 'Empresa Libre' })
    const fila = (await admin(db, `select creado_por, estado from recibos where id = $1`, [reciboLibre])).rows[0]
    assert.equal(fila.creado_por, A)
    assert.equal(fila.estado, 'Pendiente')
    exito(await como(db, A, `update recibos set monto = 120 where id = $1`, [reciboLibre]))
    falla(await como(db, A, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto,creado_por) values ('r_f','Servicio','Prueba','F1','2026-12-31',1,'${G}')`), /42501/, 'no se puede fijar creado_por')
    // Otro asistente también puede (varias cuentas por rol)
    exito(await como(db, A2, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto) values ('r_a2','Servicio','Empresa Dos','A2-1','2026-12-31',5)`))
    const eliminable = await nuevoRecibo(db, { codigo: 'BORRAR-1', empresa: 'Empresa Borrable' })
    const d = await como(db, A, `delete from recibos where id = $1`, [eliminable])
    assert.equal(d.n, 1)
  })
  test('3 · asistente: proveedores; gerente: medios de pago y preferencias', async () => {
    exito(await como(db, A, `insert into proveedores (nombre, destino) values ('Proveedor Uno','Cuenta bancaria')`))
    exito(await como(db, A, `update proveedores set telefono = '987654321' where nombre = 'Proveedor Uno'`))
    exito(await como(db, G, `insert into medios_pago (alias, tipo, marca, ultimos4, estado, predeterminado) values ('Visa de la empresa','tarjeta','Visa','1234','activo',true)`))
    exito(await como(db, G, `insert into medios_pago (alias, tipo, marca, ultimos4, estado) values ('Tarjeta inactiva','tarjeta','Visa','5678','inactivo')`))
    exito(await como(db, G, `update preferencias set correo_reportes = 'reportes@prueba.test', hora_aviso = '08:30'`))
  })

  // ── 2 · Lecturas por rol ────────────────────────────────────────────────
  test('2 · lecturas: cada rol ve solo lo suyo y quien no tiene rol no ve nada', async () => {
    for (const quien of [G, A]) {
      assert.ok((await como(db, quien, `select 1 from recibos`)).n >= 2, 'ambos roles leen obligaciones')
      assert.ok((await como(db, quien, `select 1 from proveedores`)).n >= 1)
      assert.ok((await como(db, quien, `select 1 from perfiles`)).ok)
    }
    assert.ok((await como(db, G, `select 1 from historial`)).n > 0, 'el gerente ve la auditoría')
    assert.equal((await como(db, A, `select 1 from historial`)).n, 0, 'el asistente no ve la auditoría')
    assert.equal((await como(db, G, `select 1 from preferencias`)).n, 1)
    assert.equal((await como(db, A, `select 1 from preferencias`)).n, 0)
    assert.equal((await como(db, G, `select 1 from medios_pago`)).n, 2, 'el gerente ve activos e inactivos')
    const delAsistente = await como(db, A, `select alias, estado from medios_pago`)
    assert.deepEqual(delAsistente.rows.map((r) => r.estado), ['activo'], 'el asistente solo ve medios activos')
    for (const quien of [N, U]) {   // sin rol, o con rol solo en user_metadata
      for (const t of ['recibos','proveedores','pagos','medios_pago','historial','preferencias','perfiles']) {
        assert.equal((await como(db, quien, `select 1 from ${t}`)).n, 0, `${quien} vio ${t}`)
      }
    }
  })

  // ── 4 · Escrituras prohibidas ───────────────────────────────────────────
  test('4 · el gerente no registra obligaciones, pagos, préstamos ni proveedores', async () => {
    falla(await como(db, G, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto) values ('r_g','Servicio','Prueba','G1','2026-12-31',1)`), /42501/)
    sinFilas(await como(db, G, `update recibos set monto = 1 where id = $1`, [reciboLibre]))
    sinFilas(await como(db, G, `delete from recibos where id = $1`, [reciboLibre]))
    falla(await como(db, G, `select public.registrar_pago($1,0,'${hoy}','Yape','x','x')`, [reciboLibre]), /solo_asistente/)
    falla(await como(db, G, `select public.crear_prestamo('Banco Uno','Titular',2,10,'${hoy}')`), /solo_asistente/)
    falla(await como(db, G, `select public.editar_prestamo('p_x','Banco Uno','Titular',10,'${hoy}')`), /solo_asistente/)
    falla(await como(db, G, `select public.corregir_pago('${randomUUID()}','${hoy}','Yape',null,null)`), /solo_asistente/)
    falla(await como(db, G, `insert into proveedores (nombre, destino) values ('Proveedor Gerente','Cuenta bancaria')`), /42501/)
  })
  test('4 · el asistente no administra medios de pago, preferencias, usuarios, pagos ni préstamos directamente', async () => {
    falla(await como(db, A, `insert into medios_pago (alias, tipo, marca, ultimos4, estado) values ('Medio asistente','tarjeta','Visa','1234','activo')`), /42501/)
    sinFilas(await como(db, A, `update medios_pago set alias = 'Cambiado'`))
    sinFilas(await como(db, A, `update preferencias set correo_reportes = 'otro@prueba.test'`))
    assert.equal((await admin(db, `select correo_reportes from preferencias`)).rows[0].correo_reportes, 'reportes@prueba.test')
    falla(await como(db, A, `update recibos set estado = 'Pagado' where id = $1`, [reciboLibre]), /42501/, 'estado solo lo cambian las funciones')
    falla(await como(db, A, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto,estado) values ('r_p','Servicio','Prueba','P1','2026-12-31',1,'Pagado')`), /42501/)
    falla(await como(db, A, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto,prestamo_id,cuota) values ('r_q','Préstamo','Prueba','Q1','2026-12-31',1,'p_x',1)`), /42501/)
    for (const sql of [
      `insert into pagos (recibo_id, monto, fecha, medio, origen, registrado_por) values ('${reciboLibre}', 1, '${hoy}', 'Yape', 'pasarela', '${A}')`,
      `update pagos set monto = 1`, `delete from pagos`,
      `insert into prestamos (entidad, monto_total, num_cuotas, monto_cuota, primera_fecha, correlativo) values ('Banco',1,1,1,'${hoy}',99)`,
      `update prestamos set entidad = 'X'`, `delete from prestamos`,
      `insert into transacciones_pago (recibo_id, iniciada_por, monto, idempotency_key) values ('${reciboLibre}','${A}',1,'${'k'.repeat(20)}')`,
      `insert into perfiles (id, nombre) values ('${A}', 'Yo')`, `update perfiles set nombre = 'x'`,
    ]) falla(await como(db, A, sql), /42501/, sql)
  })

  // ── 5 · Elevación de privilegios ────────────────────────────────────────
  test('5 · nadie puede elevar privilegios ni leer/editar auth.users', async () => {
    falla(await como(db, A, `update auth.users set raw_app_meta_data = '{"rol":"gerente"}' where id = '${A}'`), /42501/)
    falla(await como(db, A, `select * from auth.users`), /42501/)
    // (No se prueba "set role service_role": la sesión de PGlite es superusuario y PostgreSQL valida SET ROLE contra la
    //  sesión original; en Supabase la sesión es `authenticator`, que no pertenece a service_role.)
    // Un JWT con app_metadata.rol falsificado no cambia nada: el rol sale de la base
    const falso = await como(db, { sub: A, role: 'authenticated', app_metadata: { rol: 'gerente' } }, `select public.rol_actual() as rol`)
    assert.equal(falso.rows[0].rol, 'asistente')
    // Un rol puesto en user_metadata (editable por el propio usuario) no vale
    assert.equal((await como(db, U, `select public.rol_actual() as rol`)).rows[0].rol, null)
    // Sin sesión no hay rol
    assert.equal((await como(db, { role: 'authenticated' }, `select public.rol_actual() as rol`)).rows[0].rol, null)
  })
  test('5 · un cambio de rol, un bloqueo o una baja rigen de inmediato, sin esperar a que expire la sesión', async () => {
    await admin(db, `update auth.users set raw_app_meta_data = '{}' where id = '${A2}'`)
    assert.equal((await como(db, A2, `select 1 from recibos`)).n, 0, 'sin rol, sin acceso')
    falla(await como(db, A2, `select public.crear_prestamo('Banco Dos','T',1,10,'${hoy}')`), /solo_asistente/)
    await admin(db, `update auth.users set raw_app_meta_data = '{"rol":"gerente"}' where id = '${A2}'`)
    exito(await como(db, A2, `select 1 from historial`), 'ahora es gerente')
    assert.ok((await como(db, A2, `select 1 from historial`)).n > 0)
    falla(await como(db, A2, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto) values ('r_z','Servicio','Prueba','Z1','2026-12-31',1)`), /42501/, 'gerente ya no escribe obligaciones')
    await admin(db, `update auth.users set banned_until = now() + interval '1 day' where id = '${A2}'`)
    assert.equal((await como(db, A2, `select 1 from historial`)).n, 0, 'bloqueado')
    await admin(db, `update auth.users set banned_until = null, deleted_at = now() where id = '${A2}'`)
    assert.equal((await como(db, A2, `select 1 from recibos`)).n, 0, 'dado de baja')
    await admin(db, `update auth.users set raw_app_meta_data = '{"rol":"asistente"}', deleted_at = null where id = '${A2}'`)
  })

  // ── 6 · Registro de pagos consistente ───────────────────────────────────
  let pagoBase, reciboBase, rutaBase, hashBase
  test('6 · registrar_pago: pago + estado atómicos, importe calculado por el servidor, autoría fijada', async () => {
    reciboBase = await nuevoRecibo(db, { codigo: 'PAGO-1', monto: 100, empresa: 'Luz del Sur' })
    rutaBase = await subir(db)
    hashBase = huella()
    // El cliente intenta colar una mora en un recibo que no es cuota: se ignora
    const r = await pagar(db, reciboBase, { interes: 999, ruta: rutaBase, hash: hashBase })
    exito(r, 'registrar pago')
    pagoBase = r.rows[0].id
    const p = (await admin(db, `select monto, interes, origen, registrado_por, anulado_en from pagos where id = $1`, [pagoBase])).rows[0]
    assert.equal(Number(p.monto), 100)
    assert.equal(Number(p.interes), 0)
    assert.equal(p.origen, 'manual')
    assert.equal(p.registrado_por, A)
    assert.equal(p.anulado_en, null)
    assert.equal((await admin(db, `select estado from recibos where id = $1`, [reciboBase])).rows[0].estado, 'Pagado')
  })
  test('6 · registrar_pago: rechaza datos inválidos y no deja el recibo a medias', async () => {
    const id = await nuevoRecibo(db, { codigo: 'PAGO-2' })
    falla(await pagar(db, id, { fecha: '2999-01-01' }), /fecha_invalida/)
    falla(await pagar(db, id, { fecha: '2025-12-30' }), /fecha_invalida/, 'más de un año antes del vencimiento (2026-12-31)')
    falla(await pagar(db, id, { medio: '  ' }), /medio_invalido/)
    falla(await como(db, A, `select public.registrar_pago($1,0,'${hoy}','Yape',null,null)`, [id]), /comprobante_requerido/)
    falla(await como(db, A, `select public.registrar_pago($1,0,'${hoy}','Yape','../../etc/passwd',null)`, [id]), /comprobante_requerido/)
    falla(await pagar(db, id, { ruta: `${randomUUID()}.jpg` }), /comprobante_no_subido/, 'el archivo debe existir en Storage')
    falla(await pagar(db, id, { hash: 'no-es-sha256' }), /huella_invalida/)
    falla(await pagar(db, 'r_no_existe'), /recibo_inexistente/)
    assert.equal((await admin(db, `select estado from recibos where id = $1`, [id])).rows[0].estado, 'Pendiente')
    assert.equal((await admin(db, `select count(*)::int as n from pagos where recibo_id = $1`, [id])).rows[0].n, 0)
  })

  // ── 7 · Pagos duplicados ────────────────────────────────────────────────
  test('7 · no se paga dos veces el mismo recibo ni se reutiliza el mismo voucher', async () => {
    falla(await pagar(db, reciboBase), /ya_pagado/)
    const otro = await nuevoRecibo(db, { codigo: 'PAGO-3' })
    falla(await pagar(db, otro, { hash: hashBase }), /comprobante_repetido/)
    assert.equal((await admin(db, `select count(*)::int as n from pagos where recibo_id = $1`, [otro])).rows[0].n, 0)
    exito(await pagar(db, otro, { hash: huella() }), 'con otro voucher sí')
  })
  test('7 · barrera final en la base: dos pagos vigentes del mismo recibo o la misma huella son imposibles', async () => {
    falla(await admin(db, `insert into pagos (recibo_id, monto, fecha, medio, origen, comprobante_path, registrado_por) values ($1, 100, '${hoy}', 'Yape', 'manual', $2, '${A}')`, [reciboBase, rutaBase]), /23505/)
    const libre = await nuevoRecibo(db, { codigo: 'PAGO-4' })
    falla(await admin(db, `insert into pagos (recibo_id, monto, fecha, medio, origen, comprobante_path, comprobante_hash, registrado_por) values ($1, 100, '${hoy}', 'Yape', 'manual', $2, $3, '${A}')`, [libre, rutaBase, hashBase]), /23505/)
  })
  test('7 · un pago en proceso en la pasarela bloquea pagar y editar la obligación', async () => {
    const id = await nuevoRecibo(db, { codigo: 'PAGO-5', monto: 40 })
    exito(await admin(db, `insert into transacciones_pago (recibo_id, iniciada_por, monto, idempotency_key, estado) values ($1, '${A}', 40, $2, 'procesando')`, [id, 'idem-' + randomUUID()]))
    falla(await pagar(db, id), /pago_en_proceso/)
    sinFilas(await como(db, A, `update recibos set monto = 1 where id = $1`, [id]), 'el importe no cambia con un pago en curso')
    falla(await admin(db, `insert into transacciones_pago (recibo_id, iniciada_por, monto, idempotency_key, estado) values ($1, '${A}', 40, $2, 'creada')`, [id, 'idem-' + randomUUID()]), /23505/, 'una sola operación abierta por obligación')
    falla(await como(db, A, `delete from recibos where id = $1`, [id]), /2300[1]|23503/, 'con transacciones no se elimina')
  })

  // ── 8 · Correcciones trazables ──────────────────────────────────────────
  test('8 · corregir_pago anula el anterior, crea el nuevo enlazado y deja rastro', async () => {
    const nuevaRuta = await subir(db)
    const nuevaHuella = huella()
    const r = await como(db, A, `select public.corregir_pago($1, $2::date, 'Plin', $3, $4, 'Foto equivocada') as id`, [pagoBase, hoy, nuevaRuta, nuevaHuella])
    exito(r, 'corregir')
    const nuevo = r.rows[0].id
    const viejo = (await admin(db, `select anulado_en, anulado_por, anulado_motivo from pagos where id = $1`, [pagoBase])).rows[0]
    assert.ok(viejo.anulado_en); assert.equal(viejo.anulado_por, A); assert.equal(viejo.anulado_motivo, 'Foto equivocada')
    const n = (await admin(db, `select reemplaza_a, monto, medio, anulado_en from pagos where id = $1`, [nuevo])).rows[0]
    assert.equal(n.reemplaza_a, pagoBase); assert.equal(Number(n.monto), 100); assert.equal(n.medio, 'Plin'); assert.equal(n.anulado_en, null)
    assert.equal((await admin(db, `select count(*)::int as n from pagos where recibo_id = $1 and anulado_en is null`, [reciboBase])).rows[0].n, 1)
    assert.equal((await admin(db, `select estado from recibos where id = $1`, [reciboBase])).rows[0].estado, 'Pagado')
    const a = (await admin(db, `select accion, usuario_id, perfil from historial where entidad = 'pagos' and detalle -> 'antes' ? 'anulado_en' or accion = 'pagos.anular'`)).rows
    assert.ok(a.some((x) => x.accion === 'pagos.anular' && x.usuario_id === A && x.perfil === 'Asistente'), 'anulación auditada')
    // El voucher anterior sigue en Storage (inmutable) y el cliente no puede borrarlo
    assert.equal((await admin(db, `select count(*)::int as n from storage.objects where name = $1`, [rutaBase])).rows[0].n, 1)
    // Reglas: no se puede reusar la misma foto, ni una usada en otro pago, ni corregir un pago ya anulado
    falla(await como(db, A, `select public.corregir_pago($1, $2::date, 'Plin', $3, $4)`, [nuevo, hoy, await subir(db), nuevaHuella]), /misma_foto|comprobante_repetido/)
    falla(await como(db, A, `select public.corregir_pago($1, $2::date, 'Plin', null, null)`, [pagoBase, hoy]), /pago_no_vigente/)
    // Sin cambios no se crea nada
    const igual = await como(db, A, `select public.corregir_pago($1, $2::date, 'Plin', null, null) as id`, [nuevo, hoy])
    exito(igual); assert.equal(igual.rows[0].id, nuevo)
    assert.equal((await admin(db, `select count(*)::int as n from pagos where recibo_id = $1`, [reciboBase])).rows[0].n, 2)
  })
  test('8 · un pago de la pasarela no se corrige desde aquí', async () => {
    const id = await nuevoRecibo(db, { codigo: 'PAGO-6', monto: 10 })
    const t = (await admin(db, `insert into transacciones_pago (recibo_id, iniciada_por, monto, idempotency_key, estado) values ($1,'${A}',10,$2,'aprobada') returning id`, [id, 'idem-' + randomUUID()])).rows[0].id
    const p = (await admin(db, `insert into pagos (recibo_id, monto, fecha, medio, origen, transaccion_id) values ($1,10,'${hoy}','Yape','pasarela',$2) returning id`, [id, t])).rows[0].id
    falla(await como(db, A, `select public.corregir_pago($1, $2::date, 'Plin', null, null)`, [p, hoy]), /pago_pasarela_no_editable/)
  })

  // ── 9 · Restricciones de eliminación ────────────────────────────────────
  test('9 · solo se elimina lo pendiente y sin rastro financiero; la eliminación queda auditada', async () => {
    sinFilas(await como(db, A, `delete from recibos where id = $1`, [reciboBase]), 'un recibo pagado no se elimina')
    falla(await admin(db, `delete from recibos where id = $1`, [reciboBase]), /2300[1]|23503/, 'ni siquiera con acceso total: tiene pagos')
    const h = (await admin(db, `select detalle -> 'antes' ->> 'empresa' as empresa, usuario_id from historial where accion = 'recibos.delete' order by ts desc limit 1`)).rows[0]
    assert.equal(h.empresa, 'Empresa Borrable'); assert.equal(h.usuario_id, A)
  })

  // ── 10 · Préstamos y cuotas ─────────────────────────────────────────────
  let prestamo
  test('10 · crear_prestamo genera las cuotas completas y de forma atómica', async () => {
    const r = await como(db, A, `select public.crear_prestamo('  Banco   de   Prueba ','Titular Uno', 3, 100, '2026-01-31') as id`)
    exito(r); prestamo = r.rows[0].id
    const cuotas = (await admin(db, `select cuota, codigo, fecha_limite::text as f, monto::float as m, estado, titular from recibos where prestamo_id = $1 order by cuota`, [prestamo])).rows
    assert.deepEqual(cuotas.map((c) => c.f), ['2026-01-31', '2026-02-28', '2026-03-31'], 'mismo día cada mes; si no existe, último día del mes')
    assert.deepEqual(cuotas.map((c) => c.codigo), ['PRE-0001-C1/3', 'PRE-0001-C2/3', 'PRE-0001-C3/3'])
    assert.ok(cuotas.every((c) => c.m === 100 && c.estado === 'Pendiente' && c.titular === 'Titular Uno'))
    const p = (await admin(db, `select entidad, monto_total::float as t, correlativo from prestamos where id = $1`, [prestamo])).rows[0]
    assert.deepEqual(p, { entidad: 'Banco de Prueba', t: 300, correlativo: 1 })
    falla(await como(db, A, `select public.crear_prestamo('banco de prueba','Titular Uno', 3, 100, '2026-01-31')`), /prestamo_repetido/)
    falla(await como(db, A, `select public.crear_prestamo('Banco Tres','',3,100,'2026-01-31')`), /titular_invalido/)
    falla(await como(db, A, `select public.crear_prestamo('Banco Tres','T',121,100,'2026-01-31')`), /cuotas_invalidas/)
    falla(await como(db, A, `select public.crear_prestamo('Banco Tres','T',2,9999999999,'2026-01-31')`), /monto_invalido/)
    const dos = (await como(db, A, `select public.crear_prestamo('Banco Dos','T',1,50,'2026-05-10') as id`)).rows[0].id
    assert.equal((await admin(db, `select correlativo from prestamos where id = $1`, [dos])).rows[0].correlativo, 2)
    assert.equal((await admin(db, `select count(*)::int as n from historial where entidad = 'recibos' and entidad_id in (select id from recibos where prestamo_id = $1)`, [prestamo])).rows[0].n, 0, 'las cuotas no inundan la auditoría')
  })
  test('10 · las cuotas se pagan en orden, con mora y dentro de su rango de fechas', async () => {
    const cuotas = (await admin(db, `select id, cuota from recibos where prestamo_id = $1 order by cuota`, [prestamo])).rows
    falla(await pagar(db, cuotas[1].id, { fecha: '2026-02-10' }), /cuota_anterior_pendiente/)
    exito(await pagar(db, cuotas[0].id, { fecha: '2026-02-10' }), 'cuota 1')
    falla(await pagar(db, cuotas[1].id, { fecha: '2026-02-01' }), /fecha_fuera_de_rango/, 'no antes del pago de la cuota anterior')
    falla(await pagar(db, cuotas[1].id, { fecha: '2026-03-01', interes: 101 }), /interes_invalido/)
    exito(await pagar(db, cuotas[1].id, { fecha: '2026-03-01', interes: 10 }), 'cuota 2 con mora')
    const m = (await admin(db, `select monto::float as m, interes::float as i from pagos where recibo_id = $1`, [cuotas[1].id])).rows[0]
    assert.deepEqual(m, { m: 110, i: 10 }, 'monto = cuota + mora, calculado en servidor')
  })
  test('10 · editar_prestamo respeta lo ya pagado; no se tocan cuotas ni préstamos por fuera de las funciones', async () => {
    falla(await como(db, A, `select public.editar_prestamo($1,'Banco de Prueba','Titular Uno',150,'2026-04-30')`, [prestamo]), /cuota_con_pagos/)
    falla(await como(db, A, `select public.editar_prestamo($1,'Banco de Prueba','Titular Uno',100,'2026-01-01')`, [prestamo]), /fecha_anterior_a_pagada/)
    exito(await como(db, A, `select public.editar_prestamo($1,'Banco Renombrado','Titular Dos',100,'2026-04-30')`, [prestamo]))
    const c = (await admin(db, `select cuota, fecha_limite::text as f, empresa, titular from recibos where prestamo_id = $1 order by cuota`, [prestamo])).rows
    assert.equal(c[2].f, '2026-04-30'); assert.ok(c.every((x) => x.empresa === 'Banco Renombrado' && x.titular === 'Titular Dos'))
    assert.equal(c[0].f, '2026-01-31', 'las cuotas pagadas conservan su fecha')
    sinFilas(await como(db, A, `update recibos set monto = 1 where prestamo_id = $1`, [prestamo]), 'las cuotas no se editan directamente')
    sinFilas(await como(db, A, `delete from recibos where prestamo_id = $1`, [prestamo]), 'ni se eliminan')
    falla(await como(db, A, `delete from prestamos where id = $1`, [prestamo]), /42501/)
    falla(await admin(db, `delete from prestamos where id = $1`, [prestamo]), /2300[1]|23503/, 'ni con acceso total: sus cuotas tienen pagos')
    falla(await admin(db, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto,prestamo_id,cuota) values ('r_dup','Préstamo','X Banco','DUP-1','2026-12-31',1,$1,1)`, [prestamo]), /23505/, 'una cuota por número')
    falla(await admin(db, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto,prestamo_id) values ('r_sc','Préstamo','X Banco','SC-1','2026-12-31',1,$1)`, [prestamo]), /23514/, 'cuota sin número')
  })

  // ── 11 · Comprobantes ───────────────────────────────────────────────────
  test('11 · comprobantes: privados, solo el asistente sube con nombre válido, nadie edita ni borra', async () => {
    const b = (await admin(db, `select public, file_size_limit::float as lim, allowed_mime_types as mimes from storage.buckets where id = 'vouchers'`)).rows[0]
    assert.equal(b.public, false); assert.equal(b.lim, 10485760)
    assert.deepEqual([...b.mimes].sort(), ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
    falla(await como(db, G, `insert into storage.objects (bucket_id, name) values ('vouchers', '${randomUUID()}.jpg')`), /42501/, 'el gerente no sube')
    falla(await como(db, A, `insert into storage.objects (bucket_id, name) values ('vouchers', 'foto.jpg')`), /42501/, 'nombre fuera del formato')
    falla(await como(db, A, `insert into storage.objects (bucket_id, name) values ('vouchers', '${randomUUID()}.exe')`), /42501/, 'extensión no permitida')
    falla(await como(db, A, `insert into storage.objects (bucket_id, name) values ('otro', '${randomUUID()}.jpg')`), /2300[1]|23503|42501/)
    for (const ext of ['pdf', 'jpeg', 'png', 'webp']) exito(await como(db, A, `insert into storage.objects (bucket_id, name) values ('vouchers', '${randomUUID()}.${ext}')`), ext)
    assert.ok((await como(db, G, `select 1 from storage.objects`)).n > 0, 'el gerente ve los comprobantes')
    assert.equal((await como(db, N, `select 1 from storage.objects`)).n, 0, 'sin rol no ve ninguno')
    const antes = (await admin(db, `select count(*)::int as n from storage.objects`)).rows[0].n
    sinFilas(await como(db, A, `delete from storage.objects`)); sinFilas(await como(db, G, `delete from storage.objects`))
    sinFilas(await como(db, A, `update storage.objects set name = '${randomUUID()}.jpg'`))
    assert.equal((await admin(db, `select count(*)::int as n from storage.objects`)).rows[0].n, antes)
  })

  // ── 12 · Referencias sensibles de medios de pago ────────────────────────
  test('12 · medios de pago: nunca PAN ni referencias del proveedor visibles para la app', async () => {
    falla(await como(db, G, `insert into medios_pago (alias, tipo, marca, ultimos4) values ('Tarjeta 4111111111111111','tarjeta','Visa','1234')`), /23514/, 'alias con número largo')
    falla(await como(db, G, `insert into medios_pago (alias, tipo, marca, ultimos4, referencia) values ('Tarjeta empresa','tarjeta','Visa','1234','4111 1111 1111 1111')`), /23514/, 'referencia con número largo')
    falla(await como(db, G, `insert into medios_pago (alias, tipo, marca, ultimos4) values ('Visa mala','tarjeta','Visa','12AB')`), /23514/, 'últimos cuatro inválidos')
    falla(await como(db, G, `insert into medios_pago (alias, tipo, marca) values ('Visa sin cifras','tarjeta','Visa')`), /23514/, 'tarjeta sin últimos cuatro')
    falla(await como(db, G, `insert into medios_pago (alias, tipo, marca, ultimos4, predeterminado) values ('Otra tarjeta','tarjeta','Otra','9999',true)`), /23505/, 'un solo predeterminado')
    falla(await como(db, G, `insert into medios_pago (alias, tipo, marca, ultimos4, estado, predeterminado) values ('Inactivo pred','tarjeta','Visa','1234','inactivo',true)`), /23514/, 'el predeterminado debe estar activo')
    const id = (await admin(db, `select id from medios_pago where alias = 'Visa de la empresa'`)).rows[0].id
    exito(await admin(db, `insert into medios_pago_secreto (medio_id, referencia_proveedor) values ($1, 'tok_SECRETO_de_pasarela')`, [id]))
    exito(await admin(db, `update medios_pago_secreto set referencia_proveedor = 'tok_SECRETO_rotado' where medio_id = $1`, [id]))
    for (const quien of [G, A, N, 'anon']) falla(await como(db, quien, `select * from medios_pago_secreto`), /42501/, `${quien} leyó el secreto`)
    falla(await como(db, G, `insert into medios_pago_secreto (medio_id, referencia_proveedor) values ('${id}', 'x')`), /42501/)
    // Ni el secreto ni su valor aparecen en la auditoría
    const aud = (await admin(db, `select count(*)::int as n from historial where detalle::text ilike '%SECRETO%' or texto ilike '%SECRETO%'`)).rows[0].n
    assert.equal(aud, 0)
    assert.ok((await admin(db, `select count(*)::int as n from historial where entidad = 'medios_pago_secreto'`)).rows[0].n >= 2, 'pero sí queda anotado que cambió')
  })

  // ── 13 · Auditoría infalsificable ───────────────────────────────────────
  test('13 · el historial no se inserta, edita ni borra desde el cliente', async () => {
    for (const quien of [G, A]) {
      falla(await como(db, quien, `insert into historial (perfil, accion, texto) values ('Gerente','x','falso')`), /42501/)
      falla(await como(db, quien, `update historial set texto = 'x'`), /42501/)
      falla(await como(db, quien, `delete from historial`), /42501/)
    }
    falla(await como(db, 'anon', `insert into historial (perfil, accion, texto) values ('Gerente','x','falso')`), /42501/)
  })
  test('13 · cada operación relevante deja usuario, rol, entidad, operación y fecha; sin datos innecesarios', async () => {
    const f = (await admin(db, `select perfil, usuario_id, entidad, entidad_id, operacion, ts, detalle from historial where entidad = 'recibos' and operacion = 'UPDATE' and entidad_id = $1 order by ts desc limit 1`, [reciboLibre])).rows[0]
    assert.equal(f.perfil, 'Asistente'); assert.equal(f.usuario_id, A); assert.ok(f.ts)
    assert.deepEqual(Object.keys(f.detalle.despues), ['monto'], 'solo los campos que cambiaron')
    const pref = (await admin(db, `select perfil, usuario_id from historial where entidad = 'preferencias' order by ts desc limit 1`)).rows[0]
    assert.deepEqual(pref, { perfil: 'Gerente', usuario_id: G })
    const medio = (await admin(db, `select perfil, usuario_id from historial where entidad = 'medios_pago' and operacion = 'INSERT' order by ts limit 1`)).rows[0]
    assert.deepEqual(medio, { perfil: 'Gerente', usuario_id: G })
    const sinSecretos = (await admin(db, `select count(*)::int as n from historial where detalle::text ~* '(legacy_pago|"pago"|password|token)'`)).rows[0].n
    assert.equal(sinSecretos, 0)
    assert.ok((await admin(db, `select count(*)::int as n from historial where entidad = 'pagos' and operacion = 'INSERT'`)).rows[0].n >= 3, 'cada pago queda registrado')
    assert.ok((await admin(db, `select count(*)::int as n from historial where entidad = 'prestamos' and operacion = 'INSERT' and usuario_id = '${A}'`)).rows[0].n >= 2)
  })
})

// ═══ Ajustes de la etapa 3.1.B ═══════════════════════════════════════════════
describe('Ajustes 3.1.B', () => {
  let db
  before(async () => { db = await nuevaBase() })

  test('fecha de pago: sin fecha mínima fija; permite históricos; nunca futura ni absurda respecto al vencimiento', async () => {
    // Un recibo antiguo (vencía en 2019) puede registrarse como pagado en 2019: no hay piso de calendario
    const viejo = `r_${randomUUID().replace(/-/g, '')}`
    exito(await como(db, A, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto) values ($1,'Servicio','Agua Histórica','H-1','2019-05-10',30)`, [viejo]))
    exito(await pagar(db, viejo, { fecha: '2019-05-08' }), 'pago histórico legítimo')
    // Un recibo reciente: tope superior (hoy) y tope inferior relativo (1 año antes del vencimiento)
    const r = await nuevoRecibo(db, { codigo: 'FECHA-1' })   // vence 2026-12-31
    falla(await pagar(db, r, { fecha: '2025-12-30' }), /fecha_invalida/)
    falla(await pagar(db, r, { fecha: '2999-01-01' }), /fecha_invalida/)
    exito(await pagar(db, r, { fecha: '2025-12-31' }), 'justo en el límite inferior')
    // corregir_pago aplica la misma regla
    const p = (await admin(db, `select id from pagos where recibo_id = $1`, [r])).rows[0].id
    falla(await como(db, A, `select public.corregir_pago($1,'2025-01-01','Yape',null,null)`, [p]), /fecha_invalida/)
  })

  test('cancelar_prestamo: solo sin movimientos, auditado, sin eliminación física', async () => {
    const mk = async (entidad, cuotas = 2) => (await como(db, A, `select public.crear_prestamo($1,'Titular',$2,100,'2026-01-15') as id`, [entidad, cuotas])).rows[0].id
    const libre = await mk('Banco Libre')
    falla(await como(db, G, `select public.cancelar_prestamo($1,'Motivo suficiente')`, [libre]), /solo_asistente/)
    falla(await como(db, A, `select public.cancelar_prestamo($1,'no')`, [libre]), /motivo_invalido/)
    exito(await como(db, A, `select public.cancelar_prestamo($1,'Se registró por error')`, [libre]))
    const pre = (await admin(db, `select cancelado_en, cancelado_por, cancelado_motivo from prestamos where id = $1`, [libre])).rows[0]
    assert.ok(pre.cancelado_en); assert.equal(pre.cancelado_por, A); assert.equal(pre.cancelado_motivo, 'Se registró por error')
    assert.equal((await admin(db, `select count(*)::int as n from recibos where prestamo_id = $1 and cancelado_en is not null`, [libre])).rows[0].n, 2)
    const aud = (await admin(db, `select usuario_id, perfil, detalle -> 'despues' ->> 'cancelado_motivo' as motivo from historial where entidad = 'prestamos' and entidad_id = $1 and operacion = 'UPDATE'`, [libre])).rows
    assert.ok(aud.some((x) => x.usuario_id === A && x.perfil === 'Asistente' && x.motivo === 'Se registró por error'), 'cancelación auditada')
    // Cancelado: ni se paga, ni se edita, ni se cancela dos veces, y se conserva (no se borra)
    const cuota = (await admin(db, `select id from recibos where prestamo_id = $1 and cuota = 1`, [libre])).rows[0].id
    falla(await pagar(db, cuota, { fecha: '2026-01-10' }), /obligacion_cancelada/)
    falla(await como(db, A, `select public.editar_prestamo($1,'Banco Libre','Titular',100,'2026-02-15')`, [libre]), /prestamo_cancelado/)
    falla(await como(db, A, `select public.cancelar_prestamo($1,'Otra vez cancelado')`, [libre]), /prestamo_cancelado/)
    falla(await como(db, A, `delete from prestamos where id = $1`, [libre]), /42501/)
    exito(await como(db, A, `select public.crear_prestamo('Banco Libre','Titular',2,100,'2026-01-15')`), 'el mismo préstamo se puede registrar de nuevo tras cancelarlo')
    // Con un pago no se puede cancelar
    const conPago = await mk('Banco Con Pago')
    const c1 = (await admin(db, `select id from recibos where prestamo_id = $1 and cuota = 1`, [conPago])).rows[0].id
    exito(await pagar(db, c1, { fecha: '2026-01-14' }))
    falla(await como(db, A, `select public.cancelar_prestamo($1,'Intento con pagos')`, [conPago]), /prestamo_con_movimientos/)
    assert.equal((await admin(db, `select cancelado_en from prestamos where id = $1`, [conPago])).rows[0].cancelado_en, null)
    // Con una transacción de pasarela (de cualquier estado) tampoco
    const conTx = await mk('Banco Con Tx')
    const t1 = (await admin(db, `select id from recibos where prestamo_id = $1 and cuota = 1`, [conTx])).rows[0].id
    exito(await admin(db, `insert into transacciones_pago (recibo_id, iniciada_por, monto, idempotency_key, estado) values ($1,'${A}',100,$2,'rechazada')`, [t1, 'idem-' + randomUUID()]))
    falla(await como(db, A, `select public.cancelar_prestamo($1,'Intento con transacción')`, [conTx]), /prestamo_con_movimientos/)
  })

  test('transacciones: el resultado financiero se conserva al conciliar; lo incierto sigue bloqueando', async () => {
    const id = await nuevoRecibo(db, { codigo: 'TX-1', monto: 25 })
    const tx = (await admin(db, `insert into transacciones_pago (recibo_id, iniciada_por, monto, idempotency_key, estado) values ($1,'${A}',25,$2,'incierta') returning id`, [id, 'idem-' + randomUUID()])).rows[0].id
    falla(await pagar(db, id), /pago_en_proceso/, 'un timeout (incierta) bloquea nuevos intentos')
    falla(await admin(db, `update transacciones_pago set conciliacion = 'conciliada' where id = $1`, [tx]), /23514/, 'no se concilia lo incierto')
    exito(await admin(db, `update transacciones_pago set estado = 'aprobada' where id = $1`, [tx]))
    exito(await admin(db, `update transacciones_pago set conciliacion = 'conciliada', conciliada_en = now() where id = $1`, [tx]))
    assert.deepEqual((await admin(db, `select estado, conciliacion from transacciones_pago where id = $1`, [tx])).rows[0], { estado: 'aprobada', conciliacion: 'conciliada' })
    falla(await admin(db, `update transacciones_pago set estado = 'conciliada' where id = $1`, [tx]), /23514/, 'conciliada ya no es un resultado financiero')
    // La idempotencia sigue siendo única por clave
    const clave = 'idem-' + randomUUID()
    exito(await admin(db, `insert into transacciones_pago (recibo_id, iniciada_por, monto, idempotency_key, estado) values ($1,'${A}',25,$2,'fallida')`, [id, clave]))
    falla(await admin(db, `insert into transacciones_pago (recibo_id, iniciada_por, monto, idempotency_key, estado) values ($1,'${A}',25,$2,'fallida')`, [id, clave]), /23505/)
  })
})

// ═══ Revisión de seguridad ═══════════════════════════════════════════════════
describe('Revisión de seguridad', () => {
  let db
  before(async () => { db = await nuevaBase() })

  test('EXECUTE y SECURITY DEFINER: anon no ejecuta nada; authenticated solo los puntos de entrada; search_path fijo', async () => {
    const f = (await admin(db, `select p.proname as n, has_function_privilege('anon', p.oid, 'execute') as anon,
        has_function_privilege('authenticated', p.oid, 'execute') as auth, p.prosecdef as def, coalesce(p.proconfig::text, '') as cfg
      from pg_proc p join pg_namespace s on s.oid = p.pronamespace where s.nspname = 'public'`)).rows
    assert.ok(f.length >= 10)
    assert.deepEqual(f.filter((x) => x.anon).map((x) => x.n), [], 'anon no ejecuta ninguna función')
    assert.deepEqual(f.filter((x) => x.auth).map((x) => x.n).sort(),
      ['cancelar_prestamo', 'corregir_pago', 'crear_prestamo', 'editar_prestamo', 'historial_seguro', 'listar_cuentas', 'registrar_pago', 'rol_actual', 'seleccionar_medio_predeterminado'])
    for (const x of f.filter((y) => y.def)) assert.match(x.cfg, /search_path=pg_catalog, public, pg_temp/, `${x.n} sin search_path fijo`)
  })

  test('solo el gerente consulta cuentas y selecciona el medio predeterminado', async () => {
    falla(await como(db, 'anon', 'select * from public.listar_cuentas()'), /42501/)
    falla(await como(db, A, 'select * from public.listar_cuentas()'), /solo_gerente/)
    const cuentas = await como(db, G, 'select * from public.listar_cuentas()')
    exito(cuentas)
    assert.ok(cuentas.rows.some(c => c.rol === 'gerente'))
    falla(await como(db, A, "select public.seleccionar_medio_predeterminado(gen_random_uuid())"), /solo_gerente/)
    falla(await como(db, G, "select public.seleccionar_medio_predeterminado(gen_random_uuid())"), /medio_invalido/)
  })

  test('permisos de columna: el cliente solo escribe lo previsto', async () => {
    const rows = (await admin(db, `select table_name as t, privilege_type as p, string_agg(column_name, ',' order by column_name) as c
      from information_schema.column_privileges where grantee = 'authenticated' and table_schema = 'public' and privilege_type in ('INSERT','UPDATE')
      group by 1, 2 order by 1, 2`)).rows
    const medios = 'alias,estado,marca,predeterminado,referencia,tipo,ultimos4'
    const rec = 'codigo,concepto,empresa,fecha_limite,igv,monto,proveedor_id,tipo,titular'
    assert.deepEqual(rows.map((r) => `${r.t}:${r.p}:${r.c}`), [
      `medios_pago:INSERT:${medios}`, `medios_pago:UPDATE:${medios}`,
      'preferencias:UPDATE:correo_reportes,hora_aviso,notificaciones',
      'proveedores:INSERT:correo,destino,documento,nombre,telefono', 'proveedores:UPDATE:activo,correo,destino,documento,nombre,telefono',
      `recibos:INSERT:${[...rec.split(','), 'id'].sort().join(',')}`, `recibos:UPDATE:${rec}`,
    ])
    const tabla = (await admin(db, `select table_name as t, privilege_type as p from information_schema.role_table_grants
      where grantee = 'authenticated' and table_schema = 'public' and privilege_type not in ('SELECT','INSERT','UPDATE')`)).rows
    assert.deepEqual(tabla, [{ t: 'recibos', p: 'DELETE' }], 'sin TRUNCATE/REFERENCES/TRIGGER ni DELETE salvo recibos')
    assert.deepEqual((await admin(db, `select table_name as t from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public'`)).rows, [])
  })

  test('Storage: solo las dos políticas esperadas; verificar_seguridad no halla nada en una base limpia', async () => {
    const pol = (await admin(db, `select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' order by 1`)).rows.map((r) => r.policyname)
    assert.deepEqual(pol, ['vouchers_subir', 'vouchers_ver'])
    assert.deepEqual((await admin(db, `select * from verificar_seguridad()`)).rows, [])
    for (const quien of [G, A]) falla(await como(db, quien, `select * from verificar_seguridad()`), /42501/)
  })

  test('políticas antiguas: se eliminan las del prototipo y se señala lo demás (push_suscripciones, Storage sin bucket)', async () => {
    const d = await nuevaBase({ hasta: 6 })
    await d.exec(`
      alter table public.recibos enable row level security;
      create policy "prototipo recibos" on public.recibos for all to anon using (true) with check (true);
      create policy "prototipo historial" on public.historial for all to anon using (true) with check (true);
      update storage.buckets set public = true where id = 'vouchers';
      insert into storage.buckets (id, name, public) values ('vouchers','vouchers', true) on conflict (id) do nothing;
      create policy "prototipo voucher anon" on storage.objects for all to anon using (bucket_id = 'vouchers') with check (bucket_id = 'vouchers');
      create policy "acceso general" on storage.objects for select to authenticated using (true);
      create table public.push_suscripciones (endpoint text primary key, datos jsonb not null, usuario_id uuid);
      alter table public.push_suscripciones enable row level security;
      create policy "push abierta" on public.push_suscripciones for all to anon using (true);`)
    await d.exec(leer(migraciones[6]))
    falla(await como(d, 'anon', `select * from public.recibos`), /42501/, 'la política abierta de anon ya no sirve')
    falla(await como(d, 'anon', `select * from public.historial`), /42501/)
    assert.equal((await admin(d, `select public from storage.buckets where id = 'vouchers'`)).rows[0].public, false)
    const hallazgos = (await admin(d, `select hallazgo, objeto from verificar_seguridad() order by 1, 2`)).rows
    const tiene = (h, o) => hallazgos.some((x) => x.hallazgo === h && x.objeto.includes(o))
    assert.ok(tiene('politica_storage_sin_bucket', 'acceso general'), 'la política sin bucket NO se borra a ciegas: se señala')
    assert.ok(tiene('politica_permisiva_publica', 'push abierta'), 'política abierta en push_suscripciones')
    assert.ok(tiene('permiso_anon_en_tabla', 'push_suscripciones'), 'anon tiene permisos sobre push_suscripciones')
    assert.ok(!tiene('politica_permisiva_publica', 'prototipo'), 'las políticas del prototipo desaparecieron')
    // La migración 8 (aditiva) cierra push_suscripciones sin borrar la tabla ni sus filas
    await d.exec(leer(migraciones[7]))
    const h2 = (await admin(d, `select hallazgo, objeto from verificar_seguridad() where objeto like '%push%'`)).rows
    assert.deepEqual(h2, [], 'tras la 8, push_suscripciones queda sin política ni permisos abiertos')
  })

  test('sin perfil, rol inválido, rol con otra capitalización o inexistente: acceso denegado en todo', async () => {
    await admin(db, `insert into auth.users (id, email, raw_app_meta_data) values ('00000000-0000-4000-8000-0000000000d1','x@prueba.test','{"rol":"superadmin"}'),
                     ('00000000-0000-4000-8000-0000000000d2','y@prueba.test','{"rol":"Gerente"}')`)
    for (const u of ['00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000d2', N, U, randomUUID()]) {
      assert.equal((await como(db, u, `select public.rol_actual() as r`)).rows[0].r, null, `rol inválido aceptado: ${u}`)
      assert.equal((await como(db, u, `select 1 from recibos`)).n, 0)
      falla(await como(db, u, `insert into recibos (id,tipo,empresa,codigo,fecha_limite,monto) values ('r_n','Servicio','Prueba','N1','2026-12-31',1)`), /42501/)
      falla(await como(db, u, `select public.registrar_pago('x',0,'${hoy}','Yape','x','x')`), /solo_asistente/)
      assert.equal((await como(db, u, `select 1 from storage.objects`)).n, 0)
    }
  })
})

// ═══ 9. Escenario A: instalación limpia ═════════════════════════════════════
describe('9 · escenario A: instalación limpia', () => {
  test('crea todas las estructuras, cierra reportes/push y no deja hallazgos', async () => {
    const db = await nuevaBase()
    const tablas = (await admin(db, `select tablename t from pg_tables where schemaname='public' order by 1`)).rows.map((r) => r.t)
    for (const t of ['recibos','prestamos','historial','pagos','proveedores','medios_pago','medios_pago_secreto','transacciones_pago',
                     'preferencias','perfiles','reportes_enviados','push_suscripciones']) assert.ok(tablas.includes(t), `falta ${t}`)
    assert.deepEqual((await admin(db, `select * from verificar_seguridad()`)).rows, [])
    falla(await como(db, 'anon', `select * from reportes_enviados`), /42501/)
    assert.equal((await como(db, A, `select 1 from reportes_enviados`)).n, 0)  // la política solo deja ver al gerente
  })
  test('reportes_enviados: el gerente lee, el asistente no ve filas, nadie del cliente escribe; push_suscripciones cerrada', async () => {
    const db = await nuevaBase()
    await admin(db, `insert into reportes_enviados (mes, origen) values ('2026-11','manual')`)
    assert.equal((await como(db, G, `select 1 from reportes_enviados`)).n, 1)
    assert.equal((await como(db, A, `select 1 from reportes_enviados`)).n, 0)
    falla(await como(db, G, `insert into reportes_enviados (mes, origen) values ('2026-12','manual')`), /42501/)
    falla(await como(db, G, `delete from reportes_enviados`), /42501/)
    for (const quien of ['anon', G, A]) falla(await como(db, quien, `select * from push_suscripciones`), /42501/)
  })
})

// ═══ 10. Escenario B: actualización desde el esquema heredado ═══════════════
// Reconstruye el esquema del prototipo (rama feat/avisos-push) con políticas abiertas, bucket público y datos sintéticos.
// NO es una exportación del remoto real: la compatibilidad con la base real sigue SIN declararse hasta inspeccionarla.
describe('10 · escenario B: actualización desde el esquema heredado', () => {
  const fixture = readFileSync(path.join(raiz, 'tests', 'fixtures', 'esquema_heredado.sql'), 'utf8')
  let db
  const antes = {}
  before(async () => {
    db = new PGlite()
    await db.exec(ARMAZON)
    await db.exec(`insert into auth.users (id, email, raw_app_meta_data) values
      ('${G}','g@prueba.test','{"rol":"gerente"}'), ('${A}','a@prueba.test','{"rol":"asistente"}')`)
    await db.exec(fixture)
    await db.exec(`
      insert into public.prestamos (id, entidad, monto_total, num_cuotas, monto_cuota, primera_fecha, correlativo, titular)
        values ('p_viejo','Banco Prueba',300,3,100,'2026-10-15',1,'Titular Uno');
      insert into public.recibos (id,tipo,empresa,codigo,fecha_limite,monto,igv,estado,pago,prestamo_id,cuota) values
        ('r_pend','Servicio','Luz Prueba','LUZ-1','2026-12-20',150.50,null,'Pendiente',null,null,null),
        ('r_pag','Proveedor','Prov Prueba','PROV-1','2026-11-30',200,36,'Pagado',
           '{"monto":205,"interes":5,"fecha":"2026-11-28","medio":"Yape","fotoPath":"viejo/a.jpg"}',null,null),
        ('r_c1','Préstamo','Banco Prueba','PRE-0001-1','2026-10-15',100,null,'Pagado',
           '{"monto":100,"interes":0,"fecha":"2026-10-14","medio":"Transferencia"}','p_viejo',1),
        ('r_c2','Préstamo','Banco Prueba','PRE-0001-2','2026-11-15',100,null,'Pendiente',null,'p_viejo',2),
        ('r_c3','Préstamo','Banco Prueba','PRE-0001-3','2026-12-15',100,null,'Pendiente',null,'p_viejo',3),
        ('r_malo','Servicio','Agua Prueba','AGUA-1','2026-11-10',80,null,'Pagado','{"monto":"abc","fecha":"ayer"}',null,null);
      insert into public.historial (id, perfil, accion, texto) values ('h1','Asistente','pago','Pagó r_pag'), ('h2','Gerente','x','texto');
      insert into public.reportes_enviados (mes, origen, pagos, total) values ('2026-10','automatico',3,450);
      insert into public.push_suscripciones (endpoint, datos, rol) values ('https://push.ejemplo.test/1','{"keys":{}}','asistente');
      insert into storage.objects (bucket_id, name) values ('vouchers','viejo/a.jpg');`)
    // Estado heredado antes de migrar (para comparar después)
    antes.recibos = (await db.query(`select id, tipo, empresa, codigo, fecha_limite::text f, monto::text m, estado, prestamo_id, cuota from recibos order by id`)).rows
    antes.hist = (await db.query(`select count(*)::int n from historial`)).rows[0].n
    antes.expuesto = (await db.query(`select count(*)::int n from pg_policies where policyname like 'prototipo%' or policyname like 'acceso%'`)).rows[0].n
    for (const f of migraciones) await db.exec(leer(f))
  })

  test('el esquema heredado era realmente inseguro antes de migrar (la prueba parte de una base abierta)', () => {
    assert.ok(antes.expuesto >= 6)
  })
  test('conserva todos los registros y relaciones, sin pérdida', async () => {
    const despues = (await admin(db, `select id, tipo, empresa, codigo, fecha_limite::text f, monto::text m, estado, prestamo_id, cuota from recibos order by id`)).rows
    assert.deepEqual(despues, antes.recibos)
    assert.equal((await admin(db, `select count(*)::int n from prestamos where id='p_viejo'`)).rows[0].n, 1)
    assert.equal((await admin(db, `select count(*)::int n from recibos where prestamo_id='p_viejo'`)).rows[0].n, 3)
    assert.ok((await admin(db, `select count(*)::int n from historial where id in ('h1','h2')`)).rows[0].n === 2)
    assert.equal((await admin(db, `select count(*)::int n from reportes_enviados`)).rows[0].n, 1)
    assert.equal((await admin(db, `select count(*)::int n from push_suscripciones`)).rows[0].n, 1)
    assert.equal((await admin(db, `select count(*)::int n from storage.objects where name='viejo/a.jpg'`)).rows[0].n, 1)
    assert.equal((await admin(db, `select count(*)::int n from recibos where pago is not null`)).rows[0].n, 3, 'recibos.pago no se borra')
  })
  test('migra los pagos jsonb legibles; el ilegible queda reportado, nada se inventa', async () => {
    const p = (await admin(db, `select recibo_id, monto::text m, interes::text i, fecha::text f, medio, origen from pagos order by recibo_id`)).rows
    assert.deepEqual(p.map((x) => x.recibo_id), ['r_c1', 'r_pag'])
    const pag = p.find((x) => x.recibo_id === 'r_pag')
    assert.deepEqual([pag.m, pag.i, pag.f, pag.medio, pag.origen], ['205.00', '5.00', '2026-11-28', 'Yape', 'migrado'])
    const v = (await admin(db, `select chequeo, cantidad::int c from verificar_migracion_pagos()`)).rows
    const get = (k) => v.find((x) => x.chequeo.startsWith(k))?.c
    assert.equal(get('json_sin_migrar'), 1)
    assert.equal(get('pagado_sin_pago'), 1)
    assert.equal(get('pagos_migrados'), 2)
  })
  test('elimina las políticas inseguras: anon no ve nada, el bucket queda privado, sin hallazgos', async () => {
    for (const t of ['recibos', 'prestamos', 'historial', 'pagos', 'reportes_enviados', 'push_suscripciones']) {
      falla(await como(db, 'anon', `select * from ${t}`), /42501/, `anon aún lee ${t}`)
    }
    assert.equal((await admin(db, `select public from storage.buckets where id='vouchers'`)).rows[0].public, false)
    const anonStorage = await como(db, 'anon', `select 1 from storage.objects`)
    assert.ok(!anonStorage.ok || anonStorage.n === 0, 'anon no ve comprobantes')
    const hallazgos = (await admin(db, `select * from verificar_seguridad()`)).rows
    assert.deepEqual(hallazgos, [])
    // El "authenticated using (true)" de acceso.sql tampoco sobrevive: una cuenta sin rol no ve nada
    assert.equal((await como(db, N, `select 1 from recibos`)).n, 0)
    assert.equal((await como(db, A, `select 1 from reportes_enviados`)).n, 0)
  })
  test('las restricciones nuevas aceptan lo heredado y la base sigue funcionando (RPC sobre datos migrados)', async () => {
    assert.equal((await como(db, A, `select count(*)::int n from recibos`)).rows[0].n, 6)
    // pagar la cuota 2 del préstamo heredado
    const ruta = await subir(db, A)
    const r = await como(db, A, `select public.registrar_pago('r_c2', 0, '${hoy}'::date, 'Yape', $1, $2, null, $3) as id`, [ruta, huella(), numOp()])
    exito(r, 'registrar_pago sobre cuota heredada')
    assert.equal((await admin(db, `select estado from recibos where id='r_c2'`)).rows[0].estado, 'Pagado')
    // el recibo pendiente heredado se puede editar y pagar
    exito(await como(db, A, `update recibos set monto = 151 where id = 'r_pend'`))
    exito(await pagar(db, 'r_pend'), 'pagar recibo heredado')
    // la auditoría registra lo nuevo y conserva el historial viejo
    assert.ok((await admin(db, `select count(*)::int n from historial`)).rows[0].n > antes.hist)
    assert.equal((await admin(db, `select count(*)::int n from historial where id='h1'`)).rows[0].n, 1)
    // crear un préstamo nuevo no choca con el correlativo heredado
    const c = await como(db, A, `select public.crear_prestamo('Banco Dos', 'Titular Dos', 2, 100, '2027-01-15'::date) as id`)
    exito(c, 'crear_prestamo con correlativo heredado')
    assert.equal((await admin(db, `select count(*)::int n from recibos where prestamo_id = $1`, [c.rows[0].id])).rows[0].n, 2)
  })
  test('repetir las migraciones sobre la base ya migrada no cambia nada', async () => {
    const antesN = (await admin(db, `select (select count(*) from pagos)::int p, (select count(*) from recibos)::int r`)).rows[0]
    for (const f of migraciones) await db.exec(leer(f))
    assert.deepEqual((await admin(db, `select (select count(*) from pagos)::int p, (select count(*) from recibos)::int r`)).rows[0], antesN)
    assert.deepEqual((await admin(db, `select * from verificar_seguridad()`)).rows, [])
  })
})

// ═══ 11. Reporte mensual automático (migración 10) ══════════════════════════
describe('11 · reporte mensual: reserva atómica, estados e idempotencia', () => {
  // La llave de servicio de Supabase entra a PostgreSQL con el rol service_role
  const servicio = async (db, sql, params) => { await db.exec(`reset role; select set_config('request.jwt.claims', '', false); set role service_role`); return intentar(db, sql, params) }
  const reservar = (db, mes, origen, solicitud = null, por = null) =>
    servicio(db, `select * from public.reservar_reporte($1, $2, $3::uuid, $4::uuid)`, [mes, origen, solicitud, por])
  const finalizar = (db, id, estado, extra = {}) =>
    servicio(db, `select public.finalizar_reporte($1::uuid, $2, $3, $4, $5, $6, $7)`,
      [id, estado, extra.pagos ?? 0, extra.total ?? 0, extra.destinatario ?? null, extra.mensaje ?? null, extra.error ?? null])
  const fila = async (db, id) => (await admin(db, `select * from reportes_enviados where id = $1`, [id])).rows[0]
  const previo = (n) => { const [a, m] = hoy.split('-').map(Number); const t = a * 12 + m - 1 - n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}` }
  const MES = previo(1)

  test('conserva los registros históricos; los duplicados automáticos se marcan, no se borran', async () => {
    const db = await nuevaBase({ hasta: 9 })
    await admin(db, `insert into reportes_enviados (mes, origen, pagos, total, enviado_en) values
      ('2026-09','automatico',3,450,'2026-10-01T13:00:00Z'), ('2026-09','automatico',3,450,'2026-10-01T13:05:00Z'),
      ('2026-09','manual',3,450,'2026-10-02T10:00:00Z'), ('2026-10','automatico',5,800,'2026-11-01T13:00:00Z')`)
    for (const f of migraciones.slice(9)) await db.exec(leer(f))
    for (const f of migraciones.slice(9)) await db.exec(leer(f))   // repetible
    const filas = (await admin(db, `select mes, origen, estado, duplicado_historico d, creado_en = enviado_en c from reportes_enviados order by enviado_en`)).rows
    assert.equal(filas.length, 4)
    assert.deepEqual(filas.map((f) => [f.mes, f.origen, f.estado, f.d, f.c]), [
      ['2026-09', 'automatico', 'enviado', false, true], ['2026-09', 'automatico', 'enviado', true, true],
      ['2026-09', 'manual', 'enviado', false, true], ['2026-10', 'automatico', 'enviado', false, true]])
    // un mes ya enviado históricamente no se vuelve a enviar automáticamente
    falla(await reservar(db, '2026-10', 'automatico'), /ya_registrado/)
    assert.deepEqual((await admin(db, `select * from verificar_seguridad()`)).rows, [])
  })

  test('solo el servidor ejecuta las funciones; el gerente solo lee el registro', async () => {
    const db = await nuevaBase()
    for (const quien of ['anon', G, A]) {
      falla(await como(db, quien, `select * from public.reservar_reporte('${MES}', 'automatico')`), /42501/)
      falla(await como(db, quien, `select public.marcar_inicio_smtp(gen_random_uuid())`), /42501/)
      falla(await como(db, quien, `select public.finalizar_reporte(gen_random_uuid(), 'enviado')`), /42501/)
    }
    const r = await reservar(db, MES, 'automatico'); exito(r)
    assert.equal((await como(db, G, `select 1 from reportes_enviados`)).n, 1)
    assert.equal((await como(db, A, `select 1 from reportes_enviados`)).n, 0)
    falla(await como(db, G, `update reportes_enviados set estado = 'enviado'`), /42501/)
    const seguras = (await admin(db, `select proname, prosecdef, proconfig::text cfg from pg_proc where proname in ('reservar_reporte','marcar_inicio_smtp','finalizar_reporte')`)).rows
    assert.equal(seguras.length, 3)
    for (const f of seguras) { assert.ok(f.prosecdef); assert.match(f.cfg, /search_path=pg_catalog, public, pg_temp/) }
    assert.deepEqual((await admin(db, `select * from verificar_seguridad()`)).rows, [])
  })

  test('un solo envío automático por mes: duplicado bloqueado; fallido permite reintento (máximo 3)', async () => {
    const db = await nuevaBase()
    const r1 = await reservar(db, MES, 'automatico'); exito(r1)
    falla(await reservar(db, MES, 'automatico'), /ya_registrado/, 'segunda reserva mientras procesa')
    exito(await finalizar(db, r1.rows[0].id, 'fallido', { error: 'smtp_535' }))
    const r2 = await reservar(db, MES, 'automatico'); exito(r2)
    assert.equal(r2.rows[0].intento, 2)
    exito(await finalizar(db, r2.rows[0].id, 'sin_destinatario', { error: 'sin_destinatario' }))
    const r3 = await reservar(db, MES, 'automatico'); exito(r3)
    exito(await finalizar(db, r3.rows[0].id, 'fallido'))
    falla(await reservar(db, MES, 'automatico'), /intentos_agotados/)
    // otro mes es independiente
    exito(await reservar(db, previo(2), 'automatico'))
  })

  test('enviado bloquea el automático; un reenvío manual intencional sí se permite', async () => {
    const db = await nuevaBase()
    const r = await reservar(db, MES, 'automatico')
    exito(await servicio(db, `select public.marcar_inicio_smtp($1::uuid)`, [r.rows[0].id]))
    exito(await finalizar(db, r.rows[0].id, 'enviado', { pagos: 4, total: 1250.5, destinatario: 'ge***@empresa.pe', mensaje: '<m@x>' }))
    const f = await fila(db, r.rows[0].id)
    assert.deepEqual([f.estado, f.pagos, f.total, f.destinatario, f.mensaje_id], ['enviado', 4, '1250.50', 'ge***@empresa.pe', '<m@x>'])
    assert.ok(f.enviado_en)
    falla(await reservar(db, MES, 'automatico'), /ya_registrado/)
    exito(await reservar(db, MES, 'manual', randomUUID(), G), 'reenvío manual del gerente')
    // un resultado ya cerrado no se reescribe
    falla(await finalizar(db, r.rows[0].id, 'fallido'), /reserva_perdida/)
  })

  test('el índice único parcial es la barrera final aunque se salte la función', async () => {
    const db = await nuevaBase()
    exito(await admin(db, `insert into reportes_enviados (mes, origen, estado) values ('${MES}','automatico','procesando')`))
    falla(await admin(db, `insert into reportes_enviados (mes, origen, estado) values ('${MES}','automatico','incierto')`), /23505/)
    exito(await admin(db, `insert into reportes_enviados (mes, origen, estado) values ('${MES}','automatico','fallido')`))
  })

  test('recuperación de reservas vencidas: sin SMTP iniciado → fallido (reintentable); con SMTP iniciado → incierto (no se reintenta solo)', async () => {
    const db = await nuevaBase()
    const a = await reservar(db, previo(1), 'automatico')
    const b = await reservar(db, previo(2), 'automatico')
    exito(await servicio(db, `select public.marcar_inicio_smtp($1::uuid)`, [b.rows[0].id]))
    await admin(db, `update reportes_enviados set reservado_hasta = now() - interval '1 second' where estado = 'procesando'`)
    // marcar inicio sobre una reserva vencida falla: no se envía
    falla(await servicio(db, `select public.marcar_inicio_smtp($1::uuid)`, [a.rows[0].id]), /reserva_perdida/)
    exito(await reservar(db, previo(3), 'automatico'))   // cualquier reserva dispara la recuperación
    assert.deepEqual([(await fila(db, a.rows[0].id)).estado, (await fila(db, a.rows[0].id)).error_codigo], ['fallido', 'reserva_vencida'])
    assert.equal((await fila(db, b.rows[0].id)).estado, 'incierto')
    exito(await reservar(db, previo(1), 'automatico'), 'el fallido se reintenta')
    falla(await reservar(db, previo(2), 'automatico'), /ya_registrado/, 'el incierto NO se reintenta automáticamente')
    // si la confirmación del proveedor llega tarde, el incierto por vencimiento pasa a enviado
    exito(await finalizar(db, b.rows[0].id, 'enviado'))
    assert.equal((await fila(db, b.rows[0].id)).estado, 'enviado')
  })

  test('manual: solo gerente vigente, solicitud idempotente, uno a la vez y con límite de frecuencia', async () => {
    const db = await nuevaBase()
    falla(await reservar(db, MES, 'manual', randomUUID(), A), /solo_gerente/)
    falla(await reservar(db, MES, 'manual', randomUUID(), N), /solo_gerente/)
    falla(await reservar(db, MES, 'manual', randomUUID(), U), /solo_gerente/, 'rol en user_metadata no vale')
    falla(await reservar(db, MES, 'manual', null, G), /solicitud_invalida/)
    const s = randomUUID()
    const r = await reservar(db, MES, 'manual', s, G); exito(r)
    falla(await reservar(db, MES, 'manual', randomUUID(), G), /envio_en_curso/)
    exito(await finalizar(db, r.rows[0].id, 'enviado'))
    falla(await reservar(db, MES, 'manual', s, G), /solicitud_repetida/, 'doble clic / reintento de red')
    for (let i = 0; i < 2; i++) { const x = await reservar(db, MES, 'manual', randomUUID(), G); exito(x); exito(await finalizar(db, x.rows[0].id, 'enviado')) }
    falla(await reservar(db, MES, 'manual', randomUUID(), G), /limite_envios/)
    // gerente bloqueado ya no puede
    await admin(db, `update reportes_enviados set creado_en = now() - interval '2 days'`)
    await admin(db, `update auth.users set banned_until = now() + interval '1 day' where id = '${G}'`)
    falla(await reservar(db, MES, 'manual', randomUUID(), G), /solo_gerente/)
  })

  test('valida mes, origen y estado; no acepta meses futuros', async () => {
    const db = await nuevaBase()
    falla(await reservar(db, '2026-13', 'automatico'), /mes_invalido/)
    falla(await reservar(db, '2999-01', 'automatico'), /mes_futuro/)
    falla(await reservar(db, MES, 'otro'), /origen_invalido/)
    const r = await reservar(db, MES, 'automatico')
    falla(await finalizar(db, r.rows[0].id, 'procesando'), /estado_invalido/)
    exito(await finalizar(db, r.rows[0].id, 'fallido', { error: 'x'.repeat(80) }))
    assert.equal((await fila(db, r.rows[0].id)).error_codigo.length, 40, 'el código de error se recorta, nunca se guarda una respuesta larga')
  })
})

// ═══ 12. Avisos push (migración 11) ═════════════════════════════════════════
describe('12 · avisos push: suscripciones por usuario, vencimientos de hoy e idempotencia', () => {
  const servicio = async (db, sql, params) => { await db.exec(`reset role; select set_config('request.jwt.claims', '', false); set role service_role`); return intentar(db, sql, params) }
  const P256 = 'B' + 'A'.repeat(86)   // 87 caracteres base64url (65 bytes)
  const AUTH = 'C'.repeat(22)         // 22 caracteres base64url (16 bytes)
  const ep = (n) => `https://fcm.googleapis.com/fcm/send/prueba-${n}`
  const registrar = (db, usuario, endpoint, p = P256, a = AUTH) =>
    servicio(db, `select public.registrar_suscripcion_push($1::uuid, $2, $3, $4) as id`, [usuario, endpoint, p, a])
  const confirmar = (db, id, usuario) => servicio(db, `select public.confirmar_suscripcion_push($1::uuid, $2::uuid)`, [id, usuario])
  const estado = async (db, usuario, endpoint) => (await servicio(db, `select public.estado_suscripcion_push($1::uuid, $2) as e`, [usuario, endpoint])).rows[0].e
  const delDia = (db, fecha = hoy) => servicio(db, `select * from public.avisos_push_del_dia($1::date)`, [fecha])
  const reservar = (db, sus, usuario, evento = 'vence_hoy', recibo = null, fecha = hoy) =>
    servicio(db, `select * from public.reservar_aviso_push($1::uuid, $2::uuid, $3::date, $4, $5)`, [sus, usuario, fecha, evento, recibo])
  const finalizar = (db, id, est, error = null) => servicio(db, `select public.finalizar_aviso_push($1::uuid, $2, $3)`, [id, est, error])
  const activarAvisos = (db, valor = true) => admin(db, `update preferencias set notificaciones = $1 where id = true`, [valor])
  const reciboHoy = async (db, extra = {}) => {
    const id = await nuevoRecibo(db, extra)
    await admin(db, `update recibos set fecha_limite = $1::date where id = $2`, [hoy, id])
    return id
  }
  async function dispositivo(db, usuario, n) {
    const r = await registrar(db, usuario, ep(n)); exito(r)
    exito(await confirmar(db, r.rows[0].id, usuario))
    return r.rows[0].id
  }

  test('tablas cerradas al cliente; funciones solo para el servidor, con search_path fijo; sin hallazgos', async () => {
    const db = await nuevaBase()
    for (const quien of ['anon', G, A]) {
      for (const t of ['push_suscripciones', 'push_envios', 'push_eventos']) {
        falla(await como(db, quien, `select * from ${t}`), /42501/, `${t} legible por ${quien}`)
        falla(await como(db, quien, `delete from ${t}`), /42501/)
      }
      falla(await como(db, quien, `select public.registrar_suscripcion_push('${A}'::uuid, '${ep(1)}', '${P256}', '${AUTH}')`), /42501/)
      falla(await como(db, quien, `select * from public.avisos_push_del_dia('${hoy}'::date)`), /42501/)
      falla(await como(db, quien, `select * from public.reservar_aviso_push(gen_random_uuid(), '${A}'::uuid, '${hoy}'::date, 'vence_hoy_resumen')`), /42501/)
      falla(await como(db, quien, `select public.quitar_suscripcion_push('${A}'::uuid, '${ep(1)}')`), /42501/)
    }
    const f = (await admin(db, `select proname, prosecdef, proconfig::text cfg from pg_proc where proname like '%push%'`)).rows
    assert.equal(f.length, 16)   // 13 + reservar/finalizar/invocar de la repetición (00021)
    for (const x of f) { assert.ok(x.prosecdef, x.proname); assert.match(x.cfg, /search_path=pg_catalog, public, pg_temp/) }
    assert.deepEqual((await admin(db, `select * from verificar_seguridad()`)).rows, [])
  })

  test('suscripciones: varios dispositivos por usuario; sin confirmar hasta la prueba; nadie administra las de otro', async () => {
    const db = await nuevaBase()
    const s1 = await registrar(db, A, ep(1)); exito(s1)
    assert.equal(await estado(db, A, ep(1)), 'pendiente', 'no se muestra activa antes de confirmar')
    exito(await confirmar(db, s1.rows[0].id, A))
    assert.equal(await estado(db, A, ep(1)), 'confirmada')
    exito(await registrar(db, A, ep(2)), 'segundo dispositivo del mismo usuario')
    exito(await registrar(db, G, ep(3)), 'el gerente también')
    // el mismo endpoint de otra cuenta: no se reasigna ni se confirma
    falla(await registrar(db, G, ep(1)), /suscripcion_ajena/)
    falla(await confirmar(db, s1.rows[0].id, G), /suscripcion_inexistente/)
    assert.equal(await estado(db, G, ep(1)), 'ajena')
    assert.equal((await servicio(db, `select public.quitar_suscripcion_push($1::uuid, $2) q`, [G, ep(1)])).rows[0].q, false, 'el gerente no quita la del asistente')
    assert.equal(await estado(db, A, ep(1)), 'confirmada')
    // renovar con las mismas claves conserva la confirmación; con claves nuevas vuelve a pendiente
    exito(await registrar(db, A, ep(1)))
    assert.equal(await estado(db, A, ep(1)), 'confirmada')
    exito(await registrar(db, A, ep(1), 'B' + 'Z'.repeat(86)))
    assert.equal(await estado(db, A, ep(1)), 'pendiente')
    // el dueño sí la quita
    assert.equal((await servicio(db, `select public.quitar_suscripcion_push($1::uuid, $2) q`, [A, ep(1)])).rows[0].q, true)
    assert.equal(await estado(db, A, ep(1)), 'inexistente')
  })

  test('suscripciones: rechaza cuentas sin acceso, datos inválidos y más de 10 dispositivos', async () => {
    const db = await nuevaBase()
    for (const u of [N, U, randomUUID()]) falla(await registrar(db, u, ep(1)), /sin_acceso/)
    await admin(db, `update auth.users set banned_until = now() + interval '1 day' where id = '${A2}'`)
    falla(await registrar(db, A2, ep(1)), /sin_acceso/, 'cuenta bloqueada')
    falla(await registrar(db, A, 'http://fcm.googleapis.com/x'), /suscripcion_invalida/)
    falla(await registrar(db, A, ep(1), 'corta'), /suscripcion_invalida/)
    falla(await registrar(db, A, ep(1), P256, 'x'), /suscripcion_invalida/)
    falla(await registrar(db, A, `https://fcm.googleapis.com/${'x'.repeat(1100)}`), /suscripcion_invalida/)
    for (let i = 0; i < 10; i++) exito(await registrar(db, A, ep(`lim-${i}`)))
    falla(await registrar(db, A, ep('lim-10')), /limite_dispositivos/)
    exito(await registrar(db, A, ep('lim-3')), 'renovar uno existente no cuenta como nuevo')
  })

  test('filas heredadas: se conservan sin confirmar, no reciben avisos y el dispositivo puede reactivarlas', async () => {
    const db = await nuevaBase({ hasta: 10 })
    await admin(db, `insert into push_suscripciones (endpoint, datos, rol) values ($1, '{"keys":{}}', 'asistente')`, [ep('vieja')])
    for (const f of migraciones.slice(10)) await db.exec(leer(f))
    for (const f of migraciones.slice(10)) await db.exec(leer(f))   // repetible
    const v = (await admin(db, `select id, confirmada_en, usuario_id from push_suscripciones`)).rows
    assert.equal(v.length, 1); assert.ok(v[0].id); assert.equal(v[0].confirmada_en, null)
    await activarAvisos(db); await reciboHoy(db)
    assert.equal((await delDia(db)).rows.length, 0, 'una suscripción heredada sin confirmar no recibe avisos')
    assert.equal(await estado(db, A, ep('vieja')), 'inexistente')
    exito(await registrar(db, A, ep('vieja')), 'el dispositivo la vuelve a activar con su cuenta')
    assert.equal(await estado(db, A, ep('vieja')), 'pendiente')
    assert.deepEqual((await admin(db, `select * from verificar_seguridad()`)).rows, [])
  })

  test('vencimientos de hoy: solo pendientes sin pago vigente ni cancelación; respeta la preferencia y el acceso vigente', async () => {
    const db = await nuevaBase()
    const sA = await dispositivo(db, A, 'a'), sG = await dispositivo(db, G, 'g')
    const pend = await reciboHoy(db)
    const pagada = await reciboHoy(db); exito(await pagar(db, pagada))
    const otroDia = await nuevoRecibo(db)                                         // vence el 2026-12-31 (no hoy)
    const cancelada = await reciboHoy(db); await admin(db, `update recibos set cancelado_en = now() where id = $1`, [cancelada])
    const conPagoVigente = await reciboHoy(db)
    await admin(db, `update recibos set estado = 'Pendiente' where id = $1`, [conPagoVigente])
    exito(await pagar(db, conPagoVigente)); await admin(db, `update recibos set estado = 'Pendiente' where id = $1`, [conPagoVigente])
    await registrar(db, A2, ep('sin-confirmar'))                                   // no confirmada: no recibe

    assert.equal((await delDia(db)).rows.length, 0, 'con notificaciones desactivadas no hay avisos')
    await activarAvisos(db)
    const filas = (await delDia(db)).rows
    assert.deepEqual(filas.map((f) => [f.suscripcion_id, f.recibo_id]).sort(), [[sA, pend], [sG, pend]].sort(),
      'gerente y asistente reciben solo la obligación pendiente de hoy')
    assert.ok(filas.every((f) => f.p256dh === P256 && f.auth === AUTH && f.endpoint.startsWith('https://')))
    assert.ok(!filas.some((f) => [pagada, otroDia, cancelada, conPagoVigente].includes(f.recibo_id)))
    // un usuario bloqueado deja de recibir de inmediato
    await admin(db, `update auth.users set banned_until = now() + interval '1 day' where id = '${A}'`)
    assert.deepEqual((await delDia(db)).rows.map((f) => f.suscripcion_id), [sG])
    // solo la fecha de hoy en Lima
    falla(await delDia(db, '2000-01-01'), /fecha_invalida/)
  })

  test('idempotencia: un aviso por dispositivo, día, evento y obligación; reintento solo de fallidos (máximo 3)', async () => {
    const db = await nuevaBase()
    const sA = await dispositivo(db, A, 'a')
    const r = await reciboHoy(db)
    const r1 = await reservar(db, sA, A, 'vence_hoy', r); exito(r1)
    assert.equal(r1.rows[0].reservado, true)
    const dup = await reservar(db, sA, A, 'vence_hoy', r)
    assert.deepEqual([dup.rows[0].reservado, dup.rows[0].motivo], [false, 'ya_registrado'], 'una ejecución simultánea no duplica')
    exito(await finalizar(db, r1.rows[0].id, 'fallido', 'push_500'))
    assert.equal((await admin(db, `select fallos from push_suscripciones where id = $1`, [sA])).rows[0].fallos, 1)
    const r2 = await reservar(db, sA, A, 'vence_hoy', r); assert.deepEqual([r2.rows[0].reservado, r2.rows[0].intento], [true, 2])
    exito(await finalizar(db, r2.rows[0].id, 'fallido'))
    const r3 = await reservar(db, sA, A, 'vence_hoy', r); assert.equal(r3.rows[0].intento, 3)
    exito(await finalizar(db, r3.rows[0].id, 'fallido'))
    assert.equal((await reservar(db, sA, A, 'vence_hoy', r)).rows[0].motivo, 'intentos_agotados')
    // otra obligación y el resumen son avisos distintos; enviado nunca se repite
    const otra = await reciboHoy(db)
    const o = await reservar(db, sA, A, 'vence_hoy', otra); exito(await finalizar(db, o.rows[0].id, 'enviado'))
    assert.equal((await reservar(db, sA, A, 'vence_hoy', otra)).rows[0].motivo, 'ya_registrado')
    assert.equal((await reservar(db, sA, A, 'vence_hoy_resumen')).rows[0].motivo, 'solapamiento_historico')
    falla(await finalizar(db, o.rows[0].id, 'fallido'), /reserva_perdida/, 'un resultado cerrado no se reescribe')
    // barrera final aunque se salte la función
    falla(await admin(db, `insert into push_envios (suscripcion_id, usuario_id, fecha, evento, recibo_id) values ($1, $2, $3::date, 'vence_hoy', $4)`, [sA, A, hoy, otra]), /23505/)
    // validaciones
    falla(await reservar(db, sA, A, 'vence_hoy', null), /evento_invalido/)
    falla(await reservar(db, sA, A, 'otro', r), /evento_invalido/)
    falla(await reservar(db, sA, G, 'vence_hoy', r), /suscripcion_inexistente/, 'la suscripción de otro usuario no se usa')
    falla(await reservar(db, sA, A, 'vence_hoy', r, '2000-01-01'), /fecha_invalida/)
    falla(await finalizar(db, r1.rows[0].id, 'procesando'), /estado_invalido/)
  })

  test('reserva vencida → incierto (no se reintenta); expirada (404/410) elimina la suscripción', async () => {
    const db = await nuevaBase()
    const sA = await dispositivo(db, A, 'a'), sG = await dispositivo(db, G, 'g')
    const r = await reciboHoy(db)
    const a = await reservar(db, sA, A, 'vence_hoy', r)
    await admin(db, `update push_envios set reservado_hasta = now() - interval '1 second'`)
    const g = await reservar(db, sG, G, 'vence_hoy', r); exito(g)                // dispara la recuperación
    assert.equal((await admin(db, `select estado from push_envios where id = $1`, [a.rows[0].id])).rows[0].estado, 'incierto')
    assert.equal((await reservar(db, sA, A, 'vence_hoy', r)).rows[0].motivo, 'ya_registrado', 'el incierto no se reintenta')
    exito(await finalizar(db, a.rows[0].id, 'enviado'), 'la respuesta tardía lo pasa a enviado')
    exito(await finalizar(db, g.rows[0].id, 'expirada', 'push_410'))
    assert.equal((await admin(db, `select count(*)::int n from push_suscripciones where id = $1`, [sG])).rows[0].n, 0)
    assert.equal((await admin(db, `select count(*)::int n from push_envios`)).rows[0].n, 2, 'el registro de envíos se conserva')
  })

  // Aviso repetido cada 10 min (00021). La base valida el reloj real, así que el flujo completo solo puede ejercitarse
  // dentro de 18:00-22:59 (Lima); fuera de esa franja se comprueba que la base lo rechaza.
  test('repetición cada 10 min: cerrada al cliente, un envío por bloque, para al pagarse, solo en la ventana', async () => {
    const db = await nuevaBase()
    for (const quien of ['anon', G, A]) {
      falla(await como(db, quien, `select * from push_repeticiones`), /42501/)
      falla(await como(db, quien, `select * from public.reservar_repeticion_push(gen_random_uuid(), '${A}'::uuid, now(), '{}')`), /42501/)
      falla(await como(db, quien, `select public.finalizar_repeticion_push(gen_random_uuid(), '${A}'::uuid, 'enviado')`), /42501/)
      falla(await como(db, quien, `select public.invocar_repeticion_push()`), /42501/)
    }
    exito(await servicio(db, `select public.invocar_repeticion_push()`), 'sin Vault ni pg_net no falla ni hace nada')
    const bloque = new Date(Math.floor(Date.now() / 600000) * 600000).toISOString()
    const horaLima = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Lima', hour: '2-digit', hour12: false }).format(new Date(bloque)))
    const repReal = (sus, usuario, b, recibos) => servicio(db, `select * from public.reservar_repeticion_push($1::uuid, $2::uuid, $3::timestamptz, $4::text[])`, [sus, usuario, b, recibos])
    const cierre = (grupo, usuario, est, err = null) => servicio(db, `select public.finalizar_repeticion_push($1::uuid, $2::uuid, $3, $4)`, [grupo, usuario, est, err])
    // un bloque mal alineado, futuro o viejo se rechaza siempre
    falla(await repReal(randomUUID(), A, new Date(Date.now() - 123456).toISOString(), ['x']), /bloque_invalido/)
    falla(await repReal(randomUUID(), A, new Date(Date.now() + 3600000).toISOString(), ['x']), /bloque_invalido/)
    falla(await repReal(randomUUID(), A, new Date(Date.now() - 3600000 - (Date.now() % 600000)).toISOString(), ['x']), /bloque_invalido/)

    if (horaLima < 18 || horaLima >= 23) {
      const r = await repReal(randomUUID(), A, bloque, ['x']); exito(r)
      assert.equal(r.rows[0].motivo, 'fuera_de_ventana', 'fuera de 18:00-23:00 la base no reserva')
    }
    // El resto se ejecuta con el reloj fijado a las 19:12 (Lima) sobre una copia de la función: la lógica de la
    // ventana no puede depender de la hora a la que se corran las pruebas.
    const ficticio = `${hoy}T19:12:00-05:00`
    const fuente = leer(migraciones.find((f) => f.includes('repeticion_push') && !f.includes('programador')))
    const copia = fuente.match(/create or replace function public\.reservar_repeticion_push[\s\S]*?end \$\$;/)[0]
      .replace('reservar_repeticion_push', 'reservar_repeticion_push_t').replaceAll('now()', `'${ficticio}'::timestamptz`)
    await db.exec(`reset role; ${copia}
      revoke all on function public.reservar_repeticion_push_t(uuid,uuid,timestamptz,text[]) from public, anon, authenticated;
      grant execute on function public.reservar_repeticion_push_t(uuid,uuid,timestamptz,text[]) to service_role;`)
    const rep = (sus, usuario, b, recibos) => servicio(db, `select * from public.reservar_repeticion_push_t($1::uuid, $2::uuid, $3::timestamptz, $4::text[])`, [sus, usuario, b, recibos])
    const bloque19 = `${hoy}T19:10:00-05:00`, bloque18 = `${hoy}T19:00:00-05:00`
    assert.equal((await rep(randomUUID(), A, `${hoy}T17:50:00-05:00`, ['x'])).ok, false, 'antes de las 18:00 es un bloque inválido o fuera de ventana')
    const sus = await dispositivo(db, A, 71)
    const pendiente = await reciboHoy(db), otro = await reciboHoy(db), ajeno = await nuevoRecibo(db)
    await activarAvisos(db, false)
    assert.equal((await rep(sus, A, bloque18, [pendiente])).rows[0].motivo, 'avisos_desactivados')
    await activarAvisos(db, true)
    falla(await rep(sus, G, bloque18, [pendiente]), /suscripcion_no_confirmada/, 'otro usuario no usa el dispositivo')
    // solo obligaciones que vencen hoy: la de otra fecha no se reserva
    const a = await rep(sus, A, bloque18, [pendiente, otro, ajeno]); exito(a)
    assert.deepEqual(a.rows[0].reservados.sort(), [pendiente, otro].sort())
    // mismo bloque: no se repite, ni con la reserva abierta ni cerrada
    assert.equal((await rep(sus, A, bloque18, [pendiente])).rows[0].motivo, 'ya_registrado')
    exito(await cierre(a.rows[0].grupo, A, 'enviado'))
    assert.equal((await rep(sus, A, bloque18, [pendiente, otro])).rows[0].motivo, 'ya_registrado')
    // el bloque siguiente vuelve a avisar solo de lo que sigue pendiente; al pagarse deja de salir
    exito(await pagar(db, otro), 'se paga una de las dos')
    const b = await rep(sus, A, bloque19, [pendiente, otro]); exito(b)
    assert.deepEqual(b.rows[0].reservados, [pendiente], 'lo pagado ya no se avisa')
    // 410: el dispositivo se elimina y el registro de repeticiones se conserva
    const c = await rep(sus, A, new Date(new Date(bloque).getTime() - 600000).toISOString(), [pendiente])
    if (c.ok && c.rows[0].grupo) {
      exito(await cierre(c.rows[0].grupo, A, 'expirada', 'push_410'))
      assert.equal((await admin(db, `select count(*)::int n from push_suscripciones where id=$1`, [sus])).rows[0].n, 0)
      assert.ok((await admin(db, `select count(*)::int n from push_repeticiones`)).rows[0].n >= 2)
    }
  })
})

test('pago directo: reclama obligación una sola vez y rechaza roles o proveedores incorrectos', async () => {
  const db = await nuevaBase()
  const rec = await nuevoRecibo(db, { monto: 5, tipo: 'Proveedor' })
  const proveedor = randomUUID()
  exito(await admin(db, `insert into proveedores (id,nombre,destino) values ($1,'Rios prueba','Otro')`, [proveedor]))
  exito(await admin(db, `update recibos set proveedor_id=$1 where id=$2`, [proveedor,rec]))
  const args = [rec, proveedor, '456', G]
  const claim = `select * from public.directo_reservar($1,$2,$3,$4)`
  falla(await como(db, G, claim, args), /42501/)
  falla(await admin(db, claim, [rec, proveedor, '456', A]), /solo_gerente/)
  falla(await admin(db, claim, [rec, randomUUID(), '456', G]), /proveedor/)
  const first = await admin(db, claim, args); exito(first)
  assert.equal(Number(first.rows[0].monto), 5)
  falla(await admin(db, `update recibos set tipo='Servicio' where id=$1`, [rec]), /pago_en_proceso/)
  falla(await admin(db, claim, args), /pago_en_proceso/)
  falla(await pagar(db, rec), /pago_en_proceso/)
})

test('pago directo: confirma exactamente una vez y conserva bloqueo al conciliar captura incierta', async () => {
  const db = await nuevaBase()
  const rec = await nuevoRecibo(db, { monto: 5, tipo: 'Proveedor' })
  const proveedor = randomUUID()
  await admin(db, `insert into proveedores (id,nombre,destino) values ($1,'Rios segunda','Otro')`, [proveedor])
  await admin(db, `update recibos set proveedor_id=$1 where id=$2`, [proveedor,rec])
  const reserva = (await admin(db, `select * from directo_reservar($1,$2,$3,$4)`, [rec,proveedor,'456',G])).rows[0]
  exito(await admin(db, `select directo_observar($1,$2,$3,$4,$5)`, [reserva.id,reserva.operacion_key,'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee','999',G]))
  exito(await admin(db, `select directo_incierta($1,$2,$3,$4,$5)`, [reserva.id,reserva.operacion_key,'error',null,G]))
  const diagnosticada=(await admin(db, `select request_id,collector_observado,payment_id,estado from transacciones_pago where id=$1`, [reserva.id])).rows[0]
  assert.deepEqual(diagnosticada,{request_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',collector_observado:'999',payment_id:null,estado:'incierta'})
  const prueba = { id:'123', collector_id:'456', external_reference:reserva.referencia_externa, transaction_amount:5, currency_id:'PEN', live_mode:false, captured:false, status:'authorized', status_detail:'pending_capture', date_created:new Date().toISOString() }
  let aplicado = await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [reserva.id,reserva.operacion_key,JSON.stringify(prueba),G]); exito(aplicado)
  assert.equal(aplicado.rows[0].directo_fase,'autorizada')
  assert.equal(aplicado.rows[0].request_id,'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')
  const captura = await admin(db, `select * from directo_iniciar($1,'captura',$2)`, [reserva.id,A]); exito(captura)
  const k = captura.rows[0].operacion_key
  aplicado = await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [reserva.id,k,JSON.stringify(prueba),A]); exito(aplicado)
  assert.equal(aplicado.rows[0].directo_fase,'incierta')
  falla(await admin(db, `select * from directo_iniciar($1,'captura',$2)`, [reserva.id,A]), /operacion_no_disponible/)
  const confirmado = {...prueba,status:'approved',status_detail:'accredited',captured:true,date_approved:new Date().toISOString()}
  aplicado = await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [reserva.id,k,JSON.stringify(confirmado),A]); exito(aplicado)
  assert.equal(aplicado.rows[0].directo_fase,'confirmada')
  exito(await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [reserva.id,k,JSON.stringify(confirmado),A]))
  assert.equal((await admin(db, `select count(*)::int n from pagos where recibo_id=$1 and origen='pasarela'`, [rec])).rows[0].n,1)
  falla(await admin(db, `select * from directo_iniciar($1,'captura',$2)`, [reserva.id,A]), /operacion_no_disponible/)
  const pago = (await admin(db, `select id from pagos where recibo_id=$1 and origen='pasarela'`, [rec])).rows[0].id
  falla(await como(db, A, `select corregir_pago($1,$2::date,'efectivo',null,null,'corrección')`, [pago,hoy]), /pago_pasarela_no_editable/)
})

test('pago directo: cancelar impide capturar y una reserva vencida conserva el bloqueo', async () => {
  const db = await nuevaBase()
  const proveedor = randomUUID()
  await admin(db, `insert into proveedores (id,nombre,destino) values ($1,'Rios tercero','Otro')`, [proveedor])
  async function reservar() {
    const recibo = await nuevoRecibo(db, {monto:5, tipo:'Proveedor'})
    await admin(db, `update recibos set proveedor_id=$1 where id=$2`, [proveedor,recibo])
    const r=await admin(db, `select * from directo_reservar($1,$2,$3,$4)`, [recibo,proveedor,'456',G]); exito(r)
    return {recibo,t:r.rows[0]}
  }
  const primero=await reservar()
  const prueba={id:'234',collector_id:'456',external_reference:primero.t.referencia_externa,transaction_amount:5,currency_id:'PEN',live_mode:false,captured:false,status:'authorized',status_detail:'pending_capture',date_created:new Date().toISOString()}
  exito(await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [primero.t.id,primero.t.operacion_key,JSON.stringify(prueba),G]))
  falla(await admin(db, `select * from directo_iniciar($1,'cancelacion',$2)`, [primero.t.id,A]), /rol_invalido/)
  const c=await admin(db, `select * from directo_iniciar($1,'cancelacion',$2)`, [primero.t.id,G]); exito(c)
  exito(await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [primero.t.id,c.rows[0].operacion_key,JSON.stringify({...prueba,status:'cancelled',status_detail:'by_collector'}),G]))
  falla(await admin(db, `select * from directo_iniciar($1,'captura',$2)`, [primero.t.id,A]), /operacion_no_disponible/)
  const segundo=await reservar()
  const vieja={...prueba,id:'235',external_reference:segundo.t.referencia_externa,date_created:'2020-01-01T00:00:00Z'}
  const vencida=await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [segundo.t.id,segundo.t.operacion_key,JSON.stringify(vieja),G]); exito(vencida)
  assert.equal(vencida.rows[0].directo_fase,'vencida')
  falla(await admin(db, `select * from directo_iniciar($1,'captura',$2)`, [segundo.t.id,A]), /operacion_no_disponible/)
  falla(await pagar(db, segundo.recibo), /pago_en_proceso/)
})

test('pago directo: solo la categoría Proveedor permite reservar, incluso con proveedor asociado', async () => {
  const db = await nuevaBase()
  const proveedor = randomUUID()
  exito(await admin(db, `insert into proveedores (id,nombre,destino) values ($1,'Categorías','Otro')`, [proveedor]))
  for (const tipo of ['Servicio', 'Impuesto', 'Préstamo']) {
    let rec
    if (tipo === 'Préstamo') {
      const prestamo = await como(db, A, `select crear_prestamo('Banco prueba categoría','Titular',1,5,'2026-12-31') as id`); exito(prestamo)
      rec = (await admin(db, `select id from recibos where prestamo_id=$1`, [prestamo.rows[0].id])).rows[0].id
    } else rec = await nuevoRecibo(db, {tipo, monto:5})
    exito(await admin(db, `update recibos set proveedor_id=$1 where id=$2`, [proveedor,rec]))
    falla(await admin(db, `select * from directo_reservar($1,$2,'456',$3)`, [rec,proveedor,G]), /categoria_no_admitida/)
    assert.equal((await admin(db, `select count(*)::int n from transacciones_pago where recibo_id=$1`, [rec])).rows[0].n, 0)
  }
})

test('pago directo: una autorización antigua de Servicio no se captura pero sí se cancela', async () => {
  const db = await nuevaBase({hasta:13})
  const proveedor = randomUUID()
  const rec = await nuevoRecibo(db, {tipo:'Servicio', monto:5})
  exito(await admin(db, `insert into proveedores (id,nombre,destino) values ($1,'Legado','Otro')`, [proveedor]))
  exito(await admin(db, `update recibos set proveedor_id=$1 where id=$2`, [proveedor,rec]))
  const reserva = await admin(db, `select * from directo_reservar($1,$2,'456',$3)`, [rec,proveedor,G]); exito(reserva)
  const t = reserva.rows[0]
  const evidencia = {id:'345',collector_id:'456',external_reference:t.referencia_externa,transaction_amount:5,currency_id:'PEN',live_mode:false,captured:false,status:'authorized',status_detail:'pending_capture',date_created:new Date().toISOString()}
  exito(await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [t.id,t.operacion_key,JSON.stringify(evidencia),G]))
  for (const f of migraciones.slice(13)) await db.exec(leer(f))
  falla(await admin(db, `select * from directo_iniciar($1,'captura',$2)`, [t.id,A]), /categoria_no_admitida/)
  const cancelacion = await admin(db, `select * from directo_iniciar($1,'cancelacion',$2)`, [t.id,G]); exito(cancelacion)
  exito(await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [t.id,cancelacion.rows[0].operacion_key,JSON.stringify({...evidencia,status:'cancelled',status_detail:'by_collector'}),G]))
})

test('registro manual con voucher funciona en las cuatro categorías sin crear transacción directa', async () => {
  const db = await nuevaBase()
  const prestamo = await como(db, A, `select crear_prestamo('Banco manual categorías','Titular',1,5,'2026-12-01') as id`); exito(prestamo)
  const cuota = (await admin(db, `select id from recibos where prestamo_id=$1`, [prestamo.rows[0].id])).rows[0].id
  for (const tipo of ['Proveedor', 'Servicio', 'Impuesto', 'Préstamo']) {
    const rec = tipo === 'Préstamo' ? cuota : await nuevoRecibo(db, {tipo, monto:5})
    const ruta = await subir(db)
    const hash = huella()
    const pago = await pagar(db, rec, {ruta, hash, medio:'Visa'}); exito(pago, `registro manual ${tipo}`)
    const datos = await admin(db, `select r.estado, p.monto::float as monto, p.medio, p.origen, p.comprobante_path, p.comprobante_hash,
      (select count(*)::int from transacciones_pago t where t.recibo_id=r.id) as transacciones
      from recibos r join pagos p on p.recibo_id=r.id and p.anulado_en is null where r.id=$1`, [rec])
    exito(datos)
    assert.deepEqual(datos.rows[0], {estado:'Pagado', monto:5, medio:'Visa', origen:'manual', comprobante_path:ruta, comprobante_hash:hash, transacciones:0}, tipo)
  }
})

test('pago directo productivo: límite atómico y evidencia del entorno', async () => {
  const db = await nuevaBase()
  const proveedor = randomUUID()
  exito(await admin(db, `insert into proveedores (id,nombre,destino) values ($1,'Rios producción','Otro')`, [proveedor]))
  const rec = await nuevoRecibo(db, {tipo:'Proveedor', monto:5})
  exito(await admin(db, `update recibos set proveedor_id=$1 where id=$2`, [proveedor,rec]))
  const reservar = (limite) => admin(db, `select * from directo_reservar_configurado($1,$2,'456',$3,'produccion',$4,60)`, [rec,proveedor,G,limite])
  falla(await reservar(4), /limite_excedido/)
  const r = await reservar(5); exito(r)
  const t=r.rows[0]; assert.equal(t.entorno,'produccion')
  falla(await reservar(5), /pago_en_proceso/)
  const evidencia={id:'7788',collector_id:'456',external_reference:t.referencia_externa,transaction_amount:5,currency_id:'PEN',live_mode:false,captured:false,status:'authorized',status_detail:'pending_capture',date_created:new Date().toISOString()}
  falla(await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [t.id,t.operacion_key,JSON.stringify(evidencia),G]), /evidencia_invalida/)
  const ok=await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`, [t.id,t.operacion_key,JSON.stringify({...evidencia,live_mode:true}),G]); exito(ok)
  assert.equal(ok.rows[0].directo_fase,'autorizada')
})

test('una reserva autorizada fuera del límite interno se puede cancelar pero no capturar', async () => {
  const db=await nuevaBase(), proveedor=randomUUID()
  exito(await admin(db, `insert into proveedores (id,nombre,destino) values ($1,'Rios vencimiento','Otro')`,[proveedor]))
  const rec=await nuevoRecibo(db,{tipo:'Proveedor',monto:5})
  exito(await admin(db, `update recibos set proveedor_id=$1 where id=$2`,[proveedor,rec]))
  const r=await admin(db, `select * from directo_reservar_configurado($1,$2,'456',$3,'produccion',5,1)`,[rec,proveedor,G]); exito(r)
  const t=r.rows[0], evidencia={id:'7799',collector_id:'456',external_reference:t.referencia_externa,transaction_amount:5,currency_id:'PEN',live_mode:true,captured:false,status:'authorized',status_detail:'pending_capture',date_created:'2020-01-01T00:00:00Z'}
  const estado=await admin(db, `select * from directo_aplicar($1,$2,$3::jsonb,$4)`,[t.id,t.operacion_key,JSON.stringify(evidencia),G]); exito(estado); assert.equal(estado.rows[0].directo_fase,'vencida')
  falla(await admin(db, `select * from directo_iniciar($1,'captura',$2)`,[t.id,A]), /operacion_no_disponible/)
  const cancelacion=await admin(db, `select * from directo_iniciar($1,'cancelacion',$2)`,[t.id,G]); exito(cancelacion)
  falla(await pagar(db,rec),/pago_en_proceso/)
})

test('lectura automática del voucher: guarda el resultado y rechaza valores inválidos', async () => {
  const db = await nuevaBase()
  const r1 = await nuevoRecibo(db)
  const ruta1 = await subir(db, A)
  const ok = await como(db, A, `select public.registrar_pago($1,0,$2::date,'Yape',$3,$4,'discrepancia',$5) as id`, [r1, hoy, ruta1, huella(), numOp()])
  exito(ok)
  assert.equal((await como(db, G, `select verificacion_ocr from pagos where id=$1`, [ok.rows[0].id])).rows[0].verificacion_ocr, 'discrepancia')
  const r2 = await nuevoRecibo(db)
  falla(await como(db, A, `select public.registrar_pago($1,0,$2::date,'Yape',$3,$4,'aprobado',$5)`, [r2, hoy, await subir(db, A), huella(), numOp()]), /verificacion_invalida/)
  const sinOcr = await pagar(db, r2)
  exito(sinOcr)
  assert.equal((await como(db, G, `select verificacion_ocr from pagos where id=$1`, [sinOcr.rows[0].id])).rows[0].verificacion_ocr, null)
})

test('número de operación: obligatorio (también en efectivo), normalizado y sin repetirse', async () => {
  const db = await nuevaBase()
  const r1 = await nuevoRecibo(db)
  falla(await como(db, A, `select public.registrar_pago($1,0,$2::date,'Yape',$3,$4)`, [r1, hoy, await subir(db, A), huella()]), /operacion_requerida/)
  falla(await pagar(db, r1, { operacion: '12' }), /operacion_invalida/)
  const ok = await pagar(db, r1, { operacion: ' 0776-6554 ' })
  exito(ok)
  assert.equal((await como(db, G, 'select numero_operacion from pagos where id=$1', [ok.rows[0].id])).rows[0].numero_operacion, '07766554')
  const r2 = await nuevoRecibo(db)
  falla(await pagar(db, r2, { operacion: '07766554' }), /operacion_repetida/)
  falla(await como(db, A, `select public.registrar_pago($1,0,$2::date,'Efectivo',$3,$4) as id`, [r2, hoy, await subir(db, A), huella()]), /operacion_requerida/)
  exito(await pagar(db, r2, { medio: 'Efectivo', operacion: 'AG-552211' }))
})
