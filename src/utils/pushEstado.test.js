import test, { describe } from 'node:test'
import assert from 'node:assert/strict'
import { bytesDeBase64url, derivarEstado, mismaClave, motivoIncompatible } from './pushEstado.js'

const COMPATIBLE = { clave: true, seguro: true, serviceWorker: true, pushManager: true, notification: true, ios: false, instalada: false }

describe('compatibilidad del navegador', () => {
  test('Chrome/Edge de escritorio con https y clave configurada: compatible', () => {
    assert.equal(motivoIncompatible(COMPATIBLE), null)
  })
  test('sin clave, sin https o sin APIs: motivo claro', () => {
    assert.equal(motivoIncompatible({ ...COMPATIBLE, clave: false }), 'sin_clave')
    assert.equal(motivoIncompatible({ ...COMPATIBLE, seguro: false }), 'inseguro')
    assert.equal(motivoIncompatible({ ...COMPATIBLE, pushManager: false }), 'navegador')
  })
  test('iPhone/iPad en Safari sin instalar: pide agregarla a la pantalla de inicio', () => {
    assert.equal(motivoIncompatible({ ...COMPATIBLE, ios: true, pushManager: false, notification: false }), 'ios_sin_instalar')
    assert.equal(motivoIncompatible({ ...COMPATIBLE, ios: true, instalada: true, pushManager: false }), 'navegador')
    assert.equal(motivoIncompatible({ ...COMPATIBLE, ios: true, instalada: true }), null)
  })
})

describe('estado del dispositivo', () => {
  const base = { incompatible: null, permiso: 'granted', haySuscripcion: true, claveCoincide: true }
  test('solo es "activo" con la confirmación del servidor', () => {
    assert.equal(derivarEstado({ ...base, servidor: 'confirmada' }), 'activo')
    assert.equal(derivarEstado({ ...base, servidor: 'pendiente' }), 'pendiente')
    assert.equal(derivarEstado({ ...base, servidor: null }), 'desconocido')
    assert.equal(derivarEstado({ ...base, servidor: 'inexistente' }), 'inactivo')
  })
  test('permisos: no solicitado, denegado y concedido', () => {
    assert.equal(derivarEstado({ ...base, permiso: 'default', servidor: 'confirmada' }), 'inactivo')
    assert.equal(derivarEstado({ ...base, permiso: 'denied', servidor: 'confirmada' }), 'bloqueado')
    assert.equal(derivarEstado({ ...base, haySuscripcion: false }), 'inactivo')
  })
  test('dispositivo compartido: la suscripción de otra cuenta se reconoce', () => {
    assert.equal(derivarEstado({ ...base, servidor: 'ajena' }), 'otra_cuenta')
  })
  test('navegador incompatible o clave cambiada', () => {
    assert.equal(derivarEstado({ ...base, incompatible: 'navegador' }), 'no_soportado')
    assert.equal(derivarEstado({ ...base, claveCoincide: false, servidor: 'confirmada' }), 'inactivo')
  })
})

test('claves VAPID: decodificación y comparación con la de la suscripción', () => {
  const clave = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 3)]).toString('base64url')
  const bytes = bytesDeBase64url(clave)
  assert.equal(bytes.length, 65)
  assert.equal(bytes[0], 4)
  assert.ok(mismaClave(bytes.buffer, clave))
  assert.ok(!mismaClave(new Uint8Array(65).buffer, clave))
  assert.ok(mismaClave(null, clave), 'si el navegador no la expone, se asume la misma')
})
