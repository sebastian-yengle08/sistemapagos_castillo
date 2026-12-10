import { sumarMontos } from '../data/dashboard.js'

export function datosPeriodo(recibos, mes) {
  const obligaciones = recibos.filter(r => r.fechaLimite?.startsWith(mes))
  const pagos = recibos.filter(r => r.estado === 'Pagado' && r.pago?.fecha?.slice(0, 7) === mes)
  const pendientes = obligaciones.filter(r => r.estado !== 'Pagado')
  return {
    obligaciones, pagos, pendientes,
    totalObligaciones: sumarMontos(obligaciones),
    saldoActual: sumarMontos(pendientes),
    totalPagado: pagos.reduce((total, r) => total + Math.round(Number(r.pago?.monto ?? r.monto) * 100), 0) / 100,
  }
}

export function escalaGrafico(valores) {
  const mayor = Math.max(0, ...valores)
  const pasoBase = mayor ? 10 ** Math.floor(Math.log10(mayor / 4)) : 1
  const paso = Math.ceil((mayor / 4) / pasoBase) * pasoBase || 1
  const maximo = paso * 4
  return { maximo, marcas: [maximo, maximo * .75, maximo * .5, maximo * .25, 0], altura: valor => valor / maximo * 100 }
}
