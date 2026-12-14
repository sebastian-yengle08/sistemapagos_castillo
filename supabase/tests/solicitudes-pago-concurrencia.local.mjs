import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as pause } from 'node:timers/promises'

const stack = process.env.APPROVAL_TEST_STACK ?? 'sistemapagos_castillo_approval'
assert.ok(['sistemapagos_castillo_approval', 'sistemapagos_castillo_approval_verify'].includes(stack), 'Usa un stack aislado de pruebas de aprobación')
const container = `supabase_db_${stack}`
const run = randomUUID().slice(0, 8)
const base = ['exec', '-i', container, 'psql', '-XqAt', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1']

function connection(sql, keepOpen = false) {
  const child = spawn('docker', base, { windowsHide: true })
  let stdout = '', stderr = ''
  child.stdout.on('data', chunk => { stdout += chunk })
  child.stderr.on('data', chunk => { stderr += chunk })
  const done = new Promise((resolve, reject) => {
    child.on('error', reject)
    child.on('close', code => resolve({ code, stdout: stdout.trim(), stderr }))
  })
  if (keepOpen) child.stdin.write(`${sql}\n`)
  else child.stdin.end(`${sql}\n`)
  return { child, done }
}

async function query(sql) {
  const result = await connection(sql).done
  assert.equal(result.code, 0, result.stderr)
  return result.stdout
}

async function scenario(name, manualFirst) {
  const receipt = `RACE-${run}-${name}`
  const a = randomUUID(), g = randomUUID(), provider = randomUUID(), voucher = `${randomUUID()}.pdf`
  const date = `(now() at time zone 'America/Lima')::date`
  const request = await query(`
    insert into auth.users(id,email,raw_app_meta_data) values ('${a}','${a}@example.test','{"rol":"asistente"}'),('${g}','${g}@example.test','{"rol":"gerente"}');
    insert into public.proveedores(id,nombre,destino) values ('${provider}','Race ${provider}','Otro');
    insert into public.recibos(id,empresa,tipo,codigo,fecha_limite,monto,proveedor_id) values ('${receipt}','Proveedor QA','Proveedor','${run}${manualFirst ? 'M' : 'A'}',${date},5,'${provider}');
    insert into storage.objects(bucket_id,name) values ('vouchers','${voucher}');
    select (public.directo_solicitar('${receipt}','${provider}','456','${a}','sandbox',10)).id;
  `)
  assert.match(request, /^[0-9a-f-]{36}$/)
  const manual = `set request.jwt.claims = '{"sub":"${a}","role":"authenticated"}'; select public.registrar_pago('${receipt}',0,${date},'Efectivo','${voucher}',null);`
  const approve = `select (public.directo_aprobar_solicitud('${request}','${provider}','456','${g}','sandbox',10)).id;`
  const holder = connection(`begin; ${manualFirst ? manual : approve} \n\\echo locked`, true)
  let started = false
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('No se obtuvo el bloqueo inicial')), 8000)
      holder.child.stdout.on('data', chunk => {
        if (chunk.toString().includes('locked')) { clearTimeout(timer); started = true; resolve() }
      })
      holder.done.then(result => {
        if (!started) { clearTimeout(timer); reject(new Error(result.stderr)) }
      })
    })
    const app = `${receipt}-contender`
    const contender = connection(`set application_name='${app}'; set statement_timeout='12s'; ${manualFirst ? approve : manual}`)
    let blocked = false
    for (let i = 0; i < 20 && !blocked; i++) {
      blocked = (await query(`select coalesce(bool_or(cardinality(pg_blocking_pids(pid))>0),false) from pg_stat_activity where application_name='${app}';`)) === 't'
      if (!blocked) await pause(100)
    }
    assert.ok(blocked, 'La operación concurrente debe esperar el bloqueo del recibo')
    holder.child.stdin.end('commit;\n')
    const first = await holder.done
    assert.equal(first.code, 0, first.stderr)
    const second = await contender.done
    assert.equal(second.code, 3, second.stderr)
    if (manualFirst) assert.match(second.stderr, /operacion_no_disponible|obligacion_no_disponible/)
    else assert.match(second.stderr, /pago_en_proceso/)

    const totals = await query(`select (select count(*) from public.pagos where recibo_id='${receipt}' and anulado_en is null), (select count(*) from public.transacciones_pago where recibo_id='${receipt}'), (select estado from public.solicitudes_pago where id='${request}');`)
    assert.equal(totals, manualFirst ? '1|0|cancelada' : '0|1|procesando')
    console.log(`OK ${name}: bloqueo observado en PostgreSQL y una sola operación ganadora`)
  } finally {
    if (!holder.child.stdin.destroyed && !holder.child.stdin.writableEnded) holder.child.stdin.end('rollback;\n')
  }
}

await scenario('manual-primero', true)
await scenario('aprobacion-primero', false)
