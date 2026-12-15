// Ejecutar con Docker local. Se conservan las filas sintéticas identificadas por CONC-.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as esperar } from 'node:timers/promises'

const contenedor = 'supabase_db_sistemapagos_castillo'
const args = ['exec', '-i', contenedor, 'psql', '-XAtq', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1']
function sesion() {
  const proceso = spawn('docker', args, { windowsHide: true })
  const resultado = { salida: '', errores: '' }
  proceso.stdout.on('data', dato => { resultado.salida += dato })
  proceso.stderr.on('data', dato => { resultado.errores += dato })
  const fin = new Promise((resolve, reject) => {
    proceso.on('error', reject)
    proceso.on('close', codigo => resolve({ ...resultado, codigo }))
  })
  return { proceso, resultado, fin }
}
async function consultar(sql) {
  const s = sesion()
  s.proceso.stdin.end(sql + '\n')
  const r = await s.fin
  assert.equal(r.codigo, 0, r.errores)
  return r.salida.trim()
}
async function hasta(leer, descripcion) {
  for (let intento = 0; intento < 40; intento++) {
    const valor = await leer()
    if (valor) return valor
    await esperar(100)
  }
  throw new Error(descripcion)
}
async function carrera(primero, segundo, rechazo) {
  const a = sesion()
  const b = sesion()
  try {
    a.proceso.stdin.write(`begin; set local statement_timeout='20s'; set local idle_in_transaction_session_timeout='20s';
${primero}
select 'A:' || pg_backend_pid();
`)
    const pidA = await hasta(() => a.resultado.salida.match(/A:(\d+)/)?.[1], a.resultado.errores || 'A no retuvo el bloqueo')
    b.proceso.stdin.end(`set statement_timeout='20s'; select 'B:' || pg_backend_pid();
${segundo}
`)
    const pidB = await hasta(() => b.resultado.salida.match(/B:(\d+)/)?.[1], 'B no inició')
    assert.notEqual(pidA, pidB)
    await hasta(async () => (await consultar(`select ${pidA} = any(pg_blocking_pids(${pidB}));`)) === 't', 'B no esperó el bloqueo de A')
    a.proceso.stdin.end('commit;\n')
    const [primera, segunda] = await Promise.all([a.fin, b.fin])
    assert.equal(primera.codigo, 0, primera.errores)
    assert.equal(segunda.codigo, 3, segunda.errores)
    assert.match(segunda.errores, new RegExp(`ERROR:\\s+${rechazo}\\b`))
    console.log(`Sesiones ${pidA}/${pidB}: bloqueo observado y rechazo ${rechazo}`)
  } finally {
    if (!a.proceso.stdin.writableEnded) a.proceso.stdin.end('rollback;\n')
    if (!b.proceso.stdin.writableEnded) b.proceso.stdin.end()
    await Promise.allSettled([a.fin, b.fin])
  }
}

assert.equal(await consultar("select max(version) from supabase_migrations.schema_migrations;"), '20261216000019')
const demo = () => consultar("select count(*) from public.pagos where recibo_id='DEMO-RIOS-VALIDACION' and anulado_en is null;")
assert.equal(await demo(), '1')
async function actor(rol) {
  const id = await consultar(`select id from auth.users where email like '%@example.test' and raw_app_meta_data->>'rol'='${rol}' and deleted_at is null and (banned_until is null or banned_until <= now()) limit 1;`)
  assert.match(id, /^[0-9a-f-]{36}$/)
  return id
}
const gerente = await actor('gerente')
const asistente = await actor('asistente')
const proveedor = randomUUID()
const marca = `CONC-${proveedor.slice(0, 8)}`
const voucher = `${randomUUID()}.png`
const fecha = "(now() at time zone 'America/Lima')::date"
const recibos = Object.fromEntries(['reserva', 'manual', 'doble-manual', 'manual-bloqueado', 'limite', 'edicion'].map(caso => [caso, `${marca}-${caso}`]))
await consultar(`begin;
insert into public.proveedores(id,nombre,destino) values ('${proveedor}','${marca}','Otro');
insert into public.recibos(id,empresa,tipo,codigo,fecha_limite,monto,proveedor_id)
values ${Object.values(recibos).map((id, i) => `('${id}','${marca}','Proveedor','${marca}-${i}',${fecha},5,'${proveedor}')`).join(',')};
insert into storage.objects(bucket_id,name) values ('vouchers','${voucher}');
commit;`)
const reserva = id => `select id from public.directo_reservar_configurado('${id}','${proveedor}','456','${gerente}','produccion',10,60);`
const manual = id => `select set_config('request.jwt.claims','{"sub":"${asistente}","role":"authenticated"}',false);
set role authenticated;
select public.registrar_pago('${id}',0,${fecha},'Visa','${voucher}',null,null,'OP'||substr(md5(random()::text),1,10));`
const editar = id => `update public.recibos set monto=11 where id='${id}';`
const estado = id => consultar(`select concat_ws('|',monto,estado,
(select count(*) from public.transacciones_pago t where t.recibo_id=r.id and t.estado in ('creada','procesando','incierta')),
(select count(*) from public.pagos p where p.recibo_id=r.id and p.anulado_en is null))
from public.recibos r where id='${id}';`)

await carrera(reserva(recibos.reserva), reserva(recibos.reserva), 'pago_en_proceso')
assert.match(await estado(recibos.reserva), /^5\.00\|Pendiente\|1\|0$/)
await carrera(reserva(recibos['manual-bloqueado']), manual(recibos['manual-bloqueado']), 'pago_en_proceso')
assert.match(await estado(recibos['manual-bloqueado']), /^5\.00\|Pendiente\|1\|0$/)
await carrera(manual(recibos.manual), reserva(recibos.manual), 'obligacion_no_disponible')
await carrera(manual(recibos['doble-manual']), manual(recibos['doble-manual']), 'ya_pagado')
assert.match(await estado(recibos.manual), /^5\.00\|Pagado\|0\|1$/)
assert.match(await estado(recibos['doble-manual']), /^5\.00\|Pagado\|0\|1$/)
await carrera(editar(recibos.limite), reserva(recibos.limite), 'limite_excedido')
assert.match(await estado(recibos.limite), /^11\.00\|Pendiente\|0\|0$/)
await carrera(reserva(recibos.edicion), editar(recibos.edicion), 'pago_en_proceso')
assert.match(await estado(recibos.edicion), /^5\.00\|Pendiente\|1\|0$/)
assert.equal(await demo(), '1')
