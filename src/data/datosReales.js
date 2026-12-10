import { cliente } from '../auth/cliente'
import { crearOperaciones } from './operaciones'

const api = cliente ? crearOperaciones(cliente) : null
const vacio = () => ({ recibos: [], proveedores: [], prestamos: [], medios: [], preferencias: null, estado: 'cargando', error: null })
let estado = vacio(), generacion = 0
const oyentes = new Set()
const publicar = datos => { estado = { ...estado, ...datos }; oyentes.forEach(f => f()) }
export const suscribir = f => { oyentes.add(f); return () => oyentes.delete(f) }
export const obtenerEstado = () => estado
export function limpiarDatos() { generacion++; estado = vacio(); oyentes.forEach(f => f()) }
export async function refrescarDatos({ silencioso = false } = {}) {
  const actual = ++generacion
  if (!silencioso) publicar({ estado: 'cargando', error: null })
  try {
    const datos = await api.leer()
    if (actual === generacion) publicar({ ...datos, estado: 'listo' })
  } catch {
    if (actual === generacion) publicar({ ...vacio(), estado: 'error', error: 'No se pudieron cargar los datos. Revisa tu conexión e inténtalo de nuevo.' })
  }
}
export const operaciones = api
export const obtenerRecibo = id => estado.recibos.find(r => r.id === id) ?? null
export const buscarDuplicado = ({ codigo }, ignorarId) => estado.recibos.find(r => r.id !== ignorarId && !r.prestamoId && r.codigo.replaceAll(' ', '').toLowerCase() === codigo.replaceAll(' ', '').toLowerCase()) ?? null
