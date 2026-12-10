// Validación de los campos del formulario de ingreso. Solo comprueba forma: la política de contraseñas y la
// existencia de la cuenta las decide Supabase. Los mensajes no dicen si el correo existe.

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
export const CORREO_MAX = 254
export const CLAVE_MAX = 256

/** @returns {{correo?: string, clave?: string}} vacío si todo está bien */
export function validarCredenciales(correo, clave) {
  const errores = {}
  const c = String(correo ?? '').trim()
  if (!c) errores.correo = 'Escribe tu correo.'
  else if (c.length > CORREO_MAX || !CORREO.test(c)) errores.correo = 'Escribe un correo válido, por ejemplo nombre@empresa.com.'
  const k = String(clave ?? '')
  if (!k) errores.clave = 'Escribe tu contraseña.'
  else if (k.length > CLAVE_MAX) errores.clave = 'La contraseña es demasiado larga.'
  return errores
}
