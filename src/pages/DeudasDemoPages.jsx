import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { iniciarPagoSimulado, resolverPagoSimulado } from '../data/store'
import { deudasVisibles } from '../data/demoRules'
import { hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, Tarjeta, claseInput } from '../components/ui'
import { sum, campo, Encabezado, Fila, estadoDeuda } from './Sprint2Common'

export function DeudasPage() {
  const { recibos } = useDatos()
  const { perfil } = useAuth()
  const [futuras, setFuturas] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [tipo, setTipo] = useState('')
  const [estado, setEstado] = useState('')
  const hoy = hoyISO()
  const pendientes = recibos.filter((r) => r.estado !== 'Pagado')
  const actual = deudasVisibles(recibos, hoy)
  const visibles = deudasVisibles(recibos, hoy, futuras).filter(
    (r) =>
      (!tipo || r.tipo === tipo) &&
      (!estado || estadoDeuda(r, hoy) === estado) &&
      `${r.empresa} ${r.codigo}`.toLowerCase().includes(busqueda.toLowerCase()),
  )
  const indicadores = [
    ['Pendiente por pagar', sum(actual)],
    ['Vencido', sum(actual.filter((r) => r.fechaLimite < hoy))],
    ['Vence hoy', sum(actual.filter((r) => r.fechaLimite === hoy))],
    [
      'Pendiente del mes',
      sum(
        pendientes.filter((r) => r.fechaLimite.slice(0, 7) === hoy.slice(0, 7)),
      ),
    ],
  ]
  return (
    <div>
      <Encabezado
        titulo="Deudas"
        texto="Obligaciones pendientes del mes y anteriores."
      >
        {perfil === 'asistente' && (
          <Link
            to="/recibos/nuevo"
            className="rounded-full bg-brand px-5 py-3 font-semibold text-white"
          >
            + Nueva deuda
          </Link>
        )}
      </Encabezado>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {indicadores.map(([label, valor]) => (
          <Tarjeta key={label} className="p-4">
            <p className="text-sm text-suave">{label}</p>
            <p className="mt-1 text-xl font-bold">{formatoSoles(valor)}</p>
          </Tarjeta>
        ))}
      </div>
      <div className="my-5 flex flex-wrap gap-3">
        <label className="flex-1 min-w-48">
          <span className="sr-only">Buscar deuda</span>
          <input
            className={claseInput()}
            placeholder="Buscar empresa o código"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </label>
        <label>
          <span className="sr-only">Filtrar estado</span>
          <select
            className={claseInput()}
            value={estado}
            onChange={(e) => setEstado(e.target.value)}
          >
            <option value="">Todos los estados</option>
            {['Pendiente', 'Vence hoy', 'Vencida', 'Pago en procesamiento'].map(
              (valor) => (
                <option key={valor}>{valor}</option>
              ),
            )}
          </select>
        </label>
        <label>
          <span className="sr-only">Filtrar tipo</span>
          <select
            className={claseInput()}
            value={tipo}
            onChange={(e) => setTipo(e.target.value)}
          >
            <option value="">Todos los tipos</option>
            {['Servicio', 'Proveedor', 'Impuesto', 'Préstamo'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={futuras}
            onChange={(e) => setFuturas(e.target.checked)}
          />{' '}
          Incluir futuras
        </label>
      </div>
      <Tarjeta>
        {visibles.length ? (
          visibles.map((r) => <Fila key={r.id} r={r} />)
        ) : (
          <p className="p-6 text-suave">No hay deudas para estos filtros.</p>
        )}
      </Tarjeta>
    </div>
  )
}
export function PagoSimuladoPage() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { recibos, proveedores = [], metodos = [] } = useDatos()
  const r = recibos.find((x) => x.id === id)
  const proveedor = proveedores.find((p) =>
    r?.proveedorId ? p.id === r.proveedorId : p.nombre === r?.empresa,
  )
  const activos = metodos.filter((m) => m.activo)
  const [metodo, setMetodo] = useState(
    () => activos.find((m) => m.predeterminado)?.id || activos[0]?.id || '',
  )
  const [resultado, setResultado] = useState('aprobado')
  const [paso, setPaso] = useState('resumen')
  const [resuelto, setResuelto] = useState(null)
  const [error, setError] = useState('')
  if (!r || r.tipo !== 'Proveedor') return <p>No se encontró la deuda.</p>
  if (r.estado === 'Pagado' && paso === 'resumen')
    return <Navigate to="/" replace />
  function confirmar() {
    if (!iniciarPagoSimulado(r.id, metodo)) {
      setError(
        'No se pudo iniciar. Comprueba el proveedor, el método y el estado de la deuda.',
      )
      return
    }
    setPaso('procesando')
    window.setTimeout(() => {
      if (resultado === 'procesando') return
      setResuelto(resolverPagoSimulado(r.id, resultado))
      setPaso('resultado')
    }, 700)
  }
  function resolver(estado) {
    const respuesta = resolverPagoSimulado(r.id, estado)
    if (!respuesta) {
      setError('Esta operación ya fue resuelta o no está disponible.')
      return
    }
    setResuelto(respuesta)
    setPaso('resultado')
  }
  const procesando = r.transaccion?.estado === 'Procesando'
  return (
    <div className="mx-auto max-w-2xl">
      <Encabezado
        titulo="Pago simulado"
        texto="Operación de demostración sin cargo real."
      />
      <Tarjeta className="space-y-4 p-5">
        <dl className="space-y-2">
          <div>
            Proveedor <strong>{proveedor?.nombre || r.empresa}</strong>
          </div>
          <div>
            Concepto <strong>{r.concepto || r.empresa}</strong>
          </div>
          <div>
            Código <strong>{r.codigo}</strong>
          </div>
          <div>
            Importe <strong>{formatoSoles(r.monto)}</strong>
          </div>
          <div>
            Destino{' '}
            <strong>
              {proveedor
                ? `${proveedor.medio} · ${['Yape', 'Plin'].includes(proveedor.medio) ? proveedor.celular : proveedor.referencia}`
                : 'Registra el proveedor para definir su destino'}
            </strong>
          </div>
          <div>
            Comisión <strong>{formatoSoles(0)}</strong>
          </div>
          <div>
            Total <strong>{formatoSoles(r.monto)}</strong>
          </div>
        </dl>
        {paso === 'resumen' && !procesando && r.estado !== 'Pagado' && (
          <>
            <label className={campo}>
              Método autorizado
              <select
                className={claseInput()}
                value={metodo}
                onChange={(e) => setMetodo(e.target.value)}
              >
                <option value="">Selecciona un método</option>
                {activos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.alias}
                  </option>
                ))}
              </select>
            </label>
            <label className={campo}>
              Resultado de demostración
              <select
                className={claseInput()}
                value={resultado}
                onChange={(e) => setResultado(e.target.value)}
              >
                <option value="aprobado">Aprobado</option>
                <option value="rechazado">Rechazado</option>
                <option value="procesando">En procesamiento</option>
              </select>
            </label>
            <Boton
              variante="primario"
              disabled={!proveedor || !metodo}
              onClick={confirmar}
            >
              Confirmar pago simulado
            </Boton>
          </>
        )}
        {procesando && (
          <div role="status" className="rounded-xl bg-pend-bg p-4">
            <p className="font-bold">Pago en procesamiento</p>
            <p>Referencia {r.transaccion.referencia}</p>
            {(paso === 'resumen' || resultado === 'procesando') && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Boton onClick={() => resolver('aprobado')}>
                  Resolver como aprobado
                </Boton>
                <Boton onClick={() => resolver('rechazado')}>
                  Resolver como rechazado
                </Boton>
              </div>
            )}
          </div>
        )}
        {paso === 'resultado' && resuelto && (
          <div role="status" className="rounded-xl bg-slate-100 p-4">
            <p className="font-bold">
              {resuelto.estado === 'Pagado'
                ? 'Pago aprobado · comprobante simulado'
                : 'Pago rechazado'}
            </p>
            <p>Referencia {resuelto.transaccion.referencia}</p>
            <p>
              {resuelto.estado === 'Pagado'
                ? `${resuelto.empresa} · ${formatoSoles(resuelto.monto)} · ${resuelto.pago.medio}`
                : 'La deuda continúa pendiente. Puedes intentar nuevamente.'}
            </p>
            {resuelto.estado !== 'Pagado' && (
              <Boton onClick={() => setPaso('resumen')}>Reintentar</Boton>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-venc-tx">
            {error}
          </p>
        )}
        <Boton onClick={() => navegar('/')}>Volver a deudas</Boton>
      </Tarjeta>
    </div>
  )
}
