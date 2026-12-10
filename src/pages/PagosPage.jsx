import { Link } from 'react-router-dom'
import { useDatos } from '../data/useDatos'
import { formatoSoles } from '../utils/dinero'
import { formatoFecha } from '../utils/fechas'

export default function PagosPage() {
  const { recibos } = useDatos()
  const pagados = recibos.filter(r => r.estado === 'Pagado' && r.pago)
  return <section className="panel obligations-panel"><h1>Pagos registrados</h1>
    {!pagados.length ? <p>No hay pagos registrados.</p> : <div className="obligations-table">{pagados.map(r => <Link className="obligation-row" key={r.id} to={`/recibos/${r.id}`} state={{ origen: '/pagos' }}><strong>{r.empresa}</strong><span>{r.codigo}</span><span>{formatoFecha(r.pago.fecha)}</span><span>{formatoSoles(r.pago.monto)}</span></Link>)}</div>}
    <Link to="/deudas" className="text-link">Volver a obligaciones</Link>
  </section>
}
