import test from 'node:test'
import assert from 'node:assert/strict'
import { limpiarNombre, soloLetras } from './validacion.js'

test('conserva tildes y signos habituales del titular personal o empresarial', () => {
  for (const nombre of ['María José Muñoz', 'Constructora Castillo S.A.C.', "Muñoz & O'Brien (Perú)"]) {
    assert.equal(limpiarNombre(soloLetras(nombre)), nombre)
  }
})
