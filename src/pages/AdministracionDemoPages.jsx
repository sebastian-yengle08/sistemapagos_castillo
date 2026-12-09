import { useEffect, useRef, useState } from 'react'
import { useDatos } from '../data/useDatos'
import {
  guardarProveedor,
  guardarMetodo,
  guardarPreferencias,
} from '../data/store'
import { hoyISO, sumarMeses, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, Tarjeta, claseInput } from '../components/ui'
import { sum, tituloMes, campo, Encabezado, Fila } from './Sprint2Common'

export function ProveedoresPage() {
  const { proveedores = [] } = useDatos()
  const [form, setForm] = useState({
    nombre: '',
    documento: '',
    medio: 'Yape',
    celular: '',
    referencia: '',
  })
  const [mensaje, setMensaje] = useState('')
  const campoForm = (nombre) => ({
    value: form[nombre] || '',
    onChange: (e) => setForm({ ...form, [nombre]: e.target.value }),
    className: claseInput(),
  })
  return (
    <div>
      <Encabezado
        titulo="Proveedores"
        texto="Datos de recepción para la demostración."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Tarjeta className="p-5">
          <h2 className="mb-4 text-xl font-bold">
            {form.id ? 'Editar proveedor' : 'Registrar proveedor'}
          </h2>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (guardarProveedor(form)) {
                setForm({
                  nombre: '',
                  documento: '',
                  medio: 'Yape',
                  celular: '',
                  referencia: '',
                })
                setMensaje('Proveedor guardado.')
              }
            }}
          >
            <label className={campo}>
              Nombre o razón social
              <input required {...campoForm('nombre')} />
            </label>
            <label className={campo}>
              RUC o documento opcional
              <input {...campoForm('documento')} />
            </label>
            <label className={campo}>
              Medio de recepción
              <select {...campoForm('medio')}>
                {[
                  'Yape',
                  'Plin',
                  'Cuenta bancaria',
                  'Cuenta de una plataforma financiera',
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {['Yape', 'Plin'].includes(form.medio) ? (
              <label className={campo}>
                Celular
                <input required {...campoForm('celular')} />
              </label>
            ) : (
              <label className={campo}>
                Referencia bancaria o financiera
                <input required {...campoForm('referencia')} />
              </label>
            )}
            <Boton type="submit" variante="primario">
              Guardar proveedor
            </Boton>
            {form.id && (
              <Boton
                onClick={() =>
                  setForm({
                    nombre: '',
                    documento: '',
                    medio: 'Yape',
                    celular: '',
                    referencia: '',
                  })
                }
              >
                Cancelar
              </Boton>
            )}
            <p role="status">{mensaje}</p>
          </form>
        </Tarjeta>
        <Tarjeta>
          <h2 className="p-5 text-xl font-bold">Proveedores registrados</h2>
          {proveedores.length ? (
            proveedores.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap justify-between gap-3 border-t border-borde p-4"
              >
                <div>
                  <strong>{p.nombre}</strong>
                  <p className="text-sm text-suave">
                    {p.medio} ·{' '}
                    {['Yape', 'Plin'].includes(p.medio)
                      ? p.celular
                      : p.referencia}
                  </p>
                </div>
                <Boton onClick={() => setForm(p)}>Editar</Boton>
              </div>
            ))
          ) : (
            <p className="p-5 text-suave">Aún no hay proveedores.</p>
          )}
        </Tarjeta>
      </div>
    </div>
  )
}
export function MetodosPage() {
  const { metodos = [] } = useDatos()
  const [form, setForm] = useState({
    tipo: 'Tarjeta',
    alias: '',
    marca: '',
    ultimos: '',
    plataforma: '',
    referencia: '',
    activo: true,
    predeterminado: false,
  })
  const f = (nombre) => ({
    value: form[nombre] || '',
    onChange: (e) => setForm({ ...form, [nombre]: e.target.value }),
    className: claseInput(),
  })
  return (
    <div>
      <Encabezado
        titulo="Métodos de pago"
        texto="Configuración ficticia para la demostración."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Tarjeta className="p-5">
          <h2 className="mb-4 text-xl font-bold">Agregar método ficticio</h2>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (guardarMetodo(form))
                setForm({
                  tipo: 'Tarjeta',
                  alias: '',
                  marca: '',
                  ultimos: '',
                  plataforma: '',
                  referencia: '',
                  activo: true,
                  predeterminado: false,
                })
            }}
          >
            <label className={campo}>
              Tipo
              <select {...f('tipo')}>
                <option>Tarjeta</option>
                <option>Billetera digital</option>
              </select>
            </label>
            <label className={campo}>
              Alias
              <input required {...f('alias')} />
            </label>
            {form.tipo === 'Tarjeta' ? (
              <>
                <label className={campo}>
                  Marca
                  <input required {...f('marca')} />
                </label>
                <label className={campo}>
                  Últimos cuatro dígitos ficticios
                  <input
                    required
                    pattern="[0-9]{4}"
                    maxLength={4}
                    inputMode="numeric"
                    {...f('ultimos')}
                  />
                </label>
              </>
            ) : (
              <>
                <label className={campo}>
                  Plataforma
                  <input required {...f('plataforma')} />
                </label>
                <label className={campo}>
                  Referencia enmascarada
                  <input required {...f('referencia')} />
                </label>
                <label className={campo}>
                  Saldo simulado opcional
                  <input type="number" min="0" step="0.01" {...f('saldo')} />
                </label>
              </>
            )}
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={form.predeterminado}
                onChange={(e) =>
                  setForm({ ...form, predeterminado: e.target.checked })
                }
              />{' '}
              Usar como predeterminado
            </label>
            <Boton type="submit" variante="primario">
              Agregar método
            </Boton>
          </form>
        </Tarjeta>
        <Tarjeta>
          <h2 className="p-5 text-xl font-bold">Métodos configurados</h2>
          {metodos.map((m) => (
            <div key={m.id} className="border-t border-borde p-4">
              <div className="flex justify-between gap-2">
                <div>
                  <strong>{m.alias}</strong>
                  <p className="text-sm text-suave">
                    {m.tipo} · {m.marca || m.plataforma} ·{' '}
                    {m.ultimos ? `•••• ${m.ultimos}` : m.referencia}
                  </p>
                  <p className="text-sm">
                    {m.activo ? 'Activo' : 'Inactivo'}
                    {m.predeterminado && ' · Predeterminado'}
                    {m.saldo && ` · Saldo simulado ${formatoSoles(m.saldo)}`}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Boton
                  onClick={() => guardarMetodo({ ...m, activo: !m.activo })}
                >
                  {m.activo ? 'Desactivar' : 'Activar'}
                </Boton>
                {m.activo && !m.predeterminado && (
                  <Boton
                    onClick={() =>
                      guardarMetodo({ ...m, predeterminado: true })
                    }
                  >
                    Hacer predeterminado
                  </Boton>
                )}
              </div>
            </div>
          ))}
        </Tarjeta>
      </div>
    </div>
  )
}
export function EstadisticasPage() {
  const { recibos } = useDatos()
  const [mes, setMes] = useState(null)
  const tituloDetalle = useRef(null)
  const botonMes = useRef(null)
  const previoMes = useRef(null)
  useEffect(() => {
    if (mes) {
      previoMes.current = mes
      tituloDetalle.current?.focus()
    } else if (previoMes.current) {
      botonMes.current
        ?.querySelector(`[data-mes="${previoMes.current}"]`)
        ?.focus()
    }
  }, [mes])
  const hoy = hoyISO()
  const meses = Array.from({ length: 12 }, (_, i) =>
    sumarMeses(hoy, i - 11).slice(0, 7),
  )
  const datos = meses.map((m) => ({
    mes: m,
    total: sum(recibos.filter((r) => r.fechaLimite.startsWith(m))),
  }))
  const max = Math.max(1, ...datos.map((d) => d.total))
  const periodo = recibos.filter((r) =>
    r.fechaLimite.startsWith(mes || 'NO-MES'),
  )
  const pendientes = periodo.filter((r) => r.estado !== 'Pagado')
  return (
    <div>
      <Encabezado
        titulo="Estadísticas"
        texto="Importes agrupados provisionalmente por fecha de vencimiento."
      />
      {mes ? (
        <>
          <Boton onClick={() => setMes(null)}>← Volver al gráfico</Boton>
          <h2
            ref={tituloDetalle}
            tabIndex={-1}
            className="my-4 text-2xl font-bold capitalize"
          >
            {tituloMes(mes)}
          </h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Total', sum(periodo)],
              ['Pendiente', sum(pendientes)],
              ['Pagado', sum(periodo.filter((r) => r.estado === 'Pagado'))],
              ['Vencido', sum(pendientes.filter((r) => r.fechaLimite < hoy))],
            ].map(([t, v]) => (
              <Tarjeta className="p-4" key={t}>
                <p className="text-sm text-suave">{t}</p>
                <strong>{formatoSoles(v)}</strong>
              </Tarjeta>
            ))}
          </div>
          <Tarjeta className="my-4 p-4">
            <h3 className="font-bold">Distribución por tipo</h3>
            {['Servicio', 'Proveedor', 'Impuesto', 'Préstamo'].map((t) => (
              <p key={t}>
                {t} · {formatoSoles(sum(periodo.filter((r) => r.tipo === t)))}
              </p>
            ))}
          </Tarjeta>
          <h3 className="mb-2 font-bold">Obligaciones impagas</h3>
          <Tarjeta>
            {pendientes.length ? (
              pendientes.map((r) => <Fila key={r.id} r={r} />)
            ) : (
              <p className="p-4">No hay obligaciones impagas.</p>
            )}
          </Tarjeta>
        </>
      ) : (
        <Tarjeta className="p-5">
          <h2 className="text-xl font-bold">Total de deudas por mes</h2>
          <p className="text-sm text-suave">
            Selecciona un mes para ver el detalle. Importes en soles.
          </p>
          <div className="mt-6 flex">
            <div
              aria-label="Escala en soles"
              className="flex h-64 shrink-0 flex-col justify-between pb-8 pr-2 text-right text-xs text-suave"
            >
              {[1, 0.75, 0.5, 0.25, 0].map((proporcion) => (
                <span key={proporcion}>{formatoSoles(max * proporcion)}</span>
              ))}
            </div>
            <div
              ref={botonMes}
              className="flex h-64 flex-1 items-end gap-2 overflow-x-auto border-b border-l border-borde pl-2"
            >
              {datos.map((d) => (
                <button
                  key={d.mes}
                  data-mes={d.mes}
                  onClick={() => setMes(d.mes)}
                  aria-label={`${tituloMes(d.mes)}: ${formatoSoles(d.total)}`}
                  className="group flex h-full min-w-14 flex-1 flex-col justify-end text-center"
                >
                  <span
                    className="mx-auto w-8 rounded-t bg-brand group-hover:bg-brand-dark"
                    style={{ height: `${Math.max(1, (d.total / max) * 85)}%` }}
                  />
                  <span className="py-2 text-xs">
                    {d.mes.slice(5)}/{d.mes.slice(2, 4)}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <p className="mt-2 text-sm text-suave">
            Desliza el gráfico horizontalmente para ver todos los meses.
          </p>
          <label className="mt-4 block font-semibold">
            Ir al detalle de un mes
            <select
              className={claseInput()}
              value=""
              onChange={(e) => setMes(e.target.value)}
            >
              <option value="">Selecciona un mes</option>
              {datos.map((d) => (
                <option key={d.mes} value={d.mes}>
                  {tituloMes(d.mes)} · {formatoSoles(d.total)}
                </option>
              ))}
            </select>
          </label>
        </Tarjeta>
      )}
    </div>
  )
}

// PDF simple, generado íntegramente en el navegador con fuente estándar.
function descargarPdf(lineas, nombre) {
  const ascii = (texto) =>
    Array.from(String(texto), (caracter) => {
      const codigo = caracter.charCodeAt(0)
      if (codigo >= 160 && codigo <= 255)
        return `\\${codigo.toString(8).padStart(3, '0')}`
      if (codigo < 32 || codigo > 126) return '?'
      return /[\\()]/.test(caracter) ? `\\${caracter}` : caracter
    }).join('')
  const envueltas = lineas.flatMap(
    (linea) => String(linea).match(/.{1,85}/gu) || [''],
  )
  const paginas = []
  for (let i = 0; i < envueltas.length; i += 45)
    paginas.push(envueltas.slice(i, i + 45))
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]
  const refs = []
  paginas.forEach((lineasPagina) => {
    const paginaId = objetos.length + 1
    const contenidoId = paginaId + 1
    refs.push(`${paginaId} 0 R`)
    const contenido = `BT /F1 10 Tf 45 800 Td 15 TL ${lineasPagina.map((linea) => `(${ascii(linea)}) Tj T*`).join(' ')} ET`
    objetos.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contenidoId} 0 R >>`,
    )
    objetos.push(
      `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
    )
  })
  objetos[1] = `<< /Type /Pages /Count ${refs.length} /Kids [${refs.join(' ')}] >>`
  let archivo = '%PDF-1.4\n'
  const posiciones = [0]
  objetos.forEach((o, i) => {
    posiciones.push(archivo.length)
    archivo += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = archivo.length
  archivo += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones
    .slice(1)
    .map((n) => `${String(n).padStart(10, '0')} 00000 n \n`)
    .join(
      '',
    )}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  const url = URL.createObjectURL(
    new Blob([archivo], { type: 'application/pdf' }),
  )
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function ReportesPage() {
  const { recibos, preferencias = {} } = useDatos()
  const [mes, setMes] = useState(hoyISO().slice(0, 7))
  const [correo, setCorreo] = useState(preferencias.correo || '')
  const [mensaje, setMensaje] = useState('')
  const periodoValido = /^\d{4}-(0[1-9]|1[0-2])$/.test(mes)
  const periodo = periodoValido ? recibos.filter((r) => r.fechaLimite.startsWith(mes)) : []
  const pagadas = periodo.filter((r) => r.estado === 'Pagado')
  const pendientes = periodo.filter((r) => r.estado !== 'Pagado')
  const totalPagado = pagadas.reduce((total, r) => total + Number(r.pago?.monto ?? r.monto), 0)
  function pdf() {
    const lineas = [
      'PAGOS CASTILLO - REPORTE MENSUAL',
      `Periodo: ${mes}`,
      `Total obligaciones: S/ ${sum(periodo).toFixed(2)}`,
      `Total pagado: S/ ${totalPagado.toFixed(2)}`,
      `Total pendiente: S/ ${sum(pendientes).toFixed(2)}`,
      '',
    ]
    periodo.forEach((r) => {
      lineas.push(
        `${r.empresa} | ${r.tipo} | S/ ${Number(r.monto).toFixed(2)} | ${r.estado}`,
        ...(r.concepto ? [`Concepto: ${r.concepto}`] : []),
        ...(r.pago ? [`Importe pagado: S/ ${Number(r.pago.monto ?? r.monto).toFixed(2)}`] : []),
        `Vence: ${r.fechaLimite} | Pago: ${r.pago?.fecha || '-'} | Medio: ${r.pago?.medio || '-'}${r.pago?.simulado ? ' (simulado)' : ''}`,
        `Referencia del comprobante: ${r.pago?.referencia || '-'}`,
        '',
      )
    })
    descargarPdf(lineas, `reporte-pagos-castillo-${mes}.pdf`)
  }
  return (
    <div>
      <Encabezado
        titulo="Reportes mensuales"
        texto="Vista previa por fecha de vencimiento."
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className={campo}>
          Periodo
          <input
            type="month"
            className={claseInput()}
            value={mes}
            onChange={(e) => setMes(e.target.value)}
          />
        </label>
        <Boton variante="primario" disabled={!periodoValido} onClick={pdf}>
          Descargar PDF
        </Boton>
      </div>
      <div className="my-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ['Total obligaciones', sum(periodo)],
          ['Total pagado', totalPagado],
          ['Total pendiente', sum(pendientes)],
        ].map(([t, v]) => (
          <Tarjeta key={t} className="p-4">
            <p className="text-sm text-suave">{t}</p>
            <strong>{formatoSoles(v)}</strong>
          </Tarjeta>
        ))}
      </div>
      <Tarjeta className="mb-5">
        <h2 className="p-4 text-xl font-bold capitalize">
          {periodoValido && tituloMes(mes)}
        </h2>
        {periodo.length ? (
          periodo.map((r) => (
            <div key={r.id} className="border-t border-borde p-4">
              <div className="flex flex-wrap justify-between">
                <strong>
                  {r.empresa} · {r.tipo}
                </strong>
                <strong>
                  {formatoSoles(r.monto)} · {r.estado}
                </strong>
              </div>
              {r.concepto && <p className="text-sm">Concepto · {r.concepto}</p>}
              <p className="text-sm text-suave">
                Vence {formatoFecha(r.fechaLimite)}
                {r.pago &&
                  ` · Pagado ${formatoFecha(r.pago.fecha)} · ${formatoSoles(r.pago.monto ?? r.monto)} · ${r.pago.medio}${r.pago.simulado ? ' · Pago simulado' : ''} · Referencia ${r.pago.referencia || 'sin referencia'}`}
              </p>
              {r.pago?.foto && (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-brand">Ver voucher</summary>
                  <img className="mt-2 max-h-64 max-w-full rounded-xl" src={r.pago.foto} alt={`Voucher de ${r.empresa}`} />
                </details>
              )}
            </div>
          ))
        ) : (
          <p className="p-4">{periodoValido ? 'No hay obligaciones en este periodo.' : 'Selecciona un periodo para visualizar el reporte.'}</p>
        )}
      </Tarjeta>
      <Tarjeta className="space-y-3 p-5">
        <h2 className="text-xl font-bold">Envío por correo simulado</h2>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            guardarPreferencias({ correo })
            setMensaje('Correo guardado en este dispositivo.')
          }}
        >
          <label className={campo}>
            Correo destinatario
            <input
              type="email"
              required
              className={claseInput()}
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />
          </label>
          <Boton type="submit">Guardar correo</Boton>
          <Boton
            disabled={!preferencias.correo}
            onClick={() =>
              setMensaje(
                `Envío simulado a ${preferencias.correo}. No se envió ningún correo.`,
              )
            }
          >
            Simular envío
          </Boton>
        </form>
        <p className="text-sm text-suave">
          Envío automático mensual propuesto. Fecha y hora pendientes de
          validación.
        </p>
        <p role="status">{mensaje}</p>
      </Tarjeta>
    </div>
  )
}
