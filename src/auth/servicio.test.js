// PRUEBAS CON DOBLE (MOCK) del cliente de Supabase. Verifican la LÓGICA de la aplicación (qué decide hacer ante cada
// respuesta), no a Supabase Auth real: GoTrue, JWT, vencimiento real de tokens y RLS NO se ejercen aquí.
// Lo que requiere Supabase real está listado en docs/backend/autenticacion.md.
import test from 'node:test'
import assert from 'node:assert/strict'
import { crearServicioAuth, ErrorAuth, MENSAJES, clasificarError, rolValido } from './servicio.js'

function clienteFalso({ signIn, rpc, getSession, getUser, signOut } = {}) {
  const estado = { signOut: [], rpc: 0, desuscrito: false, escucha: null }
  return {
    estado,
    auth: {
      signInWithPassword: signIn ?? (async () => ({ data: { user: { id: 'u1' } }, error: null })),
      getSession: getSession ?? (async () => ({ data: { session: { access_token: 'x' } } })),
      getUser: getUser ?? (async () => ({ data: { user: { id: 'u1' } }, error: null })),
      signOut: async (op) => {
        estado.signOut.push(op ?? {})
        if (signOut) throw signOut
        return { error: null }
      },
      onAuthStateChange: (cb) => {
        estado.escucha = cb
        return { data: { subscription: { unsubscribe: () => { estado.desuscrito = true } } } }
      },
    },
    rpc: async (...a) => {
      estado.rpc++
      return (rpc ?? (async () => ({ data: 'asistente', error: null })))(...a)
    },
  }
}
const rol = (r) => async () => ({ data: r, error: null })
const rechaza = (promesa, codigo) => assert.rejects(promesa, (e) => e instanceof ErrorAuth && e.codigo === codigo)

test('[mock] credenciales válidas: el perfil sale de la base (rol_actual), no del JWT ni de user_metadata', async () => {
  const c = clienteFalso({
    signIn: async () => ({ data: { user: { id: 'u1', app_metadata: { rol: 'gerente' }, user_metadata: { rol: 'gerente' } } }, error: null }),
    rpc: rol('asistente'),
  })
  const r = await crearServicioAuth(c).iniciarSesion('  persona@ejemplo.com ', 'x')
  assert.deepEqual(r, { perfil: 'asistente', usuarioId: 'u1' })
})

test('[mock] los dos perfiles válidos entran', async () => {
  for (const p of ['gerente', 'asistente']) {
    const r = await crearServicioAuth(clienteFalso({ rpc: rol(p) })).iniciarSesion('a@b.co', 'x')
    assert.equal(r.perfil, p)
  }
})

test('[mock] credenciales inválidas: mismo mensaje, no se consulta el perfil y no se filtra si el correo existe', async () => {
  const invalida = async () => ({ data: {}, error: { code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' } })
  const c = clienteFalso({ signIn: invalida })
  await assert.rejects(crearServicioAuth(c).iniciarSesion('nadie@ejemplo.com', 'mala'), (e) => e.codigo === 'credenciales' && e.message === MENSAJES.credenciales)
  assert.equal(c.estado.rpc, 0)
  assert.doesNotMatch(MENSAJES.credenciales, /existe|registrad|no encontr/i)
})

test('[mock] límite de intentos, sin red y cuenta bloqueada', async () => {
  const con = (err) => crearServicioAuth(clienteFalso({ signIn: async () => ({ data: {}, error: err }) })).iniciarSesion('a@b.co', 'x')
  await rechaza(con({ status: 429, code: 'over_request_rate_limit', message: 'x' }), 'limite')
  await rechaza(con({ name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' }), 'red')
  await rechaza(con({ status: 400, code: 'user_banned', message: 'User is banned' }), 'sin_acceso')
  await rechaza(crearServicioAuth(clienteFalso({ signIn: async () => { throw new TypeError('Failed to fetch') } })).iniciarSesion('a@b.co', 'x'), 'red')
})

test('[mock] cuenta autenticada SIN perfil o con rol inválido: se rechaza y se cierra la sesión', async () => {
  for (const dato of [null, undefined, '', 'admin', 'superadmin', 'Gerente', 'ASISTENTE', 'gerente ', 1, {}]) {
    const c = clienteFalso({ rpc: rol(dato) })
    await rechaza(crearServicioAuth(c).iniciarSesion('a@b.co', 'x'), 'sin_perfil')
    assert.ok(c.estado.signOut.length >= 1, `no cerró la sesión con rol ${JSON.stringify(dato)}`)
  }
})

test('[mock] error al consultar el perfil: no se concede acceso y se cierra la sesión', async () => {
  const c = clienteFalso({ rpc: async () => ({ data: null, error: { status: 500, message: 'boom' } }) })
  await rechaza(crearServicioAuth(c).iniciarSesion('a@b.co', 'x'), 'perfil_error')
  assert.ok(c.estado.signOut.length >= 1)
  const c2 = clienteFalso({ rpc: async () => { throw new Error('red caída') } })
  await rechaza(crearServicioAuth(c2).iniciarSesion('a@b.co', 'x'), 'perfil_error')
})

test('[mock] restaurar: sin sesión guardada → null y sin consultar nada más', async () => {
  const c = clienteFalso({ getSession: async () => ({ data: { session: null } }) })
  assert.equal(await crearServicioAuth(c).restaurar(), null)
  assert.equal(c.estado.rpc, 0)
})

test('[mock] restaurar: sesión válida con perfil confirmado por la base', async () => {
  const r = await crearServicioAuth(clienteFalso({ rpc: rol('gerente') })).restaurar()
  assert.deepEqual(r, { perfil: 'gerente', usuarioId: 'u1' })
})

test('[mock] restaurar: sesión vencida o revocada → null y se limpia la sesión local', async () => {
  for (const error of [{ code: 'session_not_found', status: 403, message: 'x' }, { code: 'bad_jwt', status: 401, message: 'x' }]) {
    const c = clienteFalso({ getUser: async () => ({ data: { user: null }, error }) })
    assert.equal(await crearServicioAuth(c).restaurar(), null)
    assert.ok(c.estado.signOut.some((o) => o.scope === 'local'))
  }
  const c = clienteFalso({ rpc: async () => ({ data: null, error: { status: 401, message: 'JWT expired', code: 'PGRST301' } }) })
  assert.equal(await crearServicioAuth(c).restaurar(), null)
})

test('[mock] restaurar: sin red o sin poder verificar → lanza error y NO concede acceso', async () => {
  const sinRed = clienteFalso({ getUser: async () => ({ data: {}, error: { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' } }) })
  await rechaza(crearServicioAuth(sinRed).restaurar(), 'red')
  const sinPerfil = clienteFalso({ rpc: async () => ({ data: null, error: { status: 500, message: 'boom' } }) })
  await rechaza(crearServicioAuth(sinPerfil).restaurar(), 'perfil_error')
})

test('[mock] restaurar: la cuenta ya no tiene perfil válido → null y se cierra la sesión', async () => {
  const c = clienteFalso({ rpc: rol(null) })
  assert.equal(await crearServicioAuth(c).restaurar(), null)
  assert.ok(c.estado.signOut.length >= 1)
})

test('[mock] rolActual refleja un cambio de rol o una baja durante la sesión', async () => {
  let actual = 'asistente'
  const s = crearServicioAuth(clienteFalso({ rpc: async () => ({ data: actual, error: null }) }))
  assert.equal(await s.rolActual(), 'asistente')
  actual = 'gerente'
  assert.equal(await s.rolActual(), 'gerente')
  actual = null
  assert.equal(await s.rolActual(), null)
  actual = 'otro'
  assert.equal(await s.rolActual(), null)
})

test('[mock] rolActual con sesión vencida lanza sesion_expirada; con error de base lanza perfil_error', async () => {
  await rechaza(crearServicioAuth(clienteFalso({ rpc: async () => ({ data: null, error: { status: 401, message: 'x' } }) })).rolActual(), 'sesion_expirada')
  await rechaza(crearServicioAuth(clienteFalso({ rpc: async () => ({ data: null, error: { status: 500, message: 'x' } }) })).rolActual(), 'perfil_error')
})

test('[mock] cerrarSesion cierra en el servidor y localmente, aunque el servidor falle', async () => {
  const c = clienteFalso({ signOut: new Error('sin red') })
  await crearServicioAuth(c).cerrarSesion()
  assert.equal(c.estado.signOut.length, 2)
  assert.deepEqual(c.estado.signOut[1], { scope: 'local' })
})

test('[mock] escuchar reenvía eventos y devuelve la función para dejar de escuchar', () => {
  const c = clienteFalso()
  const vistos = []
  const parar = crearServicioAuth(c).escuchar((e) => vistos.push(e))
  c.estado.escucha('SIGNED_OUT', null)
  parar()
  assert.deepEqual(vistos, ['SIGNED_OUT'])
  assert.equal(c.estado.desuscrito, true)
})

test('[unitaria] rolValido y clasificarError', () => {
  assert.equal(rolValido('gerente'), 'gerente')
  assert.equal(rolValido('asistente'), 'asistente')
  for (const x of ['Gerente', 'admin', '', null, undefined, 0, [], {}]) assert.equal(rolValido(x), null)
  assert.equal(clasificarError(null), 'otro')
  assert.equal(clasificarError({ status: 500, message: 'x' }), 'red')
  assert.equal(clasificarError({ status: 422, message: 'x' }), 'credenciales')
  assert.throws(() => crearServicioAuth(null))
})
