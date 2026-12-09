// Tarjeta del gerente: pide que se envíe por correo el reporte mensual de pagos en PDF.
// El envío automático (día 1 de cada mes) lo hace el servidor; este botón sirve para pedirlo cuando se quiera.
import { useState } from 'react'
import { tokenNube } from '../data/persistencia'
import { AlertCircle, CheckCircle2, Loader2, Mail } from 'lucide-react'
import { Boton, Tarjeta, claseInput } from './ui'
import { FECHA_MINIMA, hoyISO, nombreMes, partes } from '../utils/fechas'

/** Los últimos 12 meses (empezando por el actual), sin pasar de enero de 2026. */
function ultimosMeses() {
  const { a, m } = partes(hoyISO())
  const total = a * 12 + (m - 1)
  const minimo = FECHA_MINIMA.slice(0, 7)
  return Array.from({ length: 12 }, (_, i) => {
    const t = total - i
    const anio = Math.floor(t / 12)
    const mes = (t % 12) + 1
    return { valor: `${anio}-${String(mes).padStart(2, '0')}`, etiqueta: `${nombreMes(mes)} ${anio}` }
  }).filter((x) => x.valor >= minimo)
}

export default function ReporteMensual() {
  const meses = ultimosMeses()
  const [mes, setMes] = useState(meses[0].valor)
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState(null) // { ok, texto }

  async function enviar() {
    setEnviando(true)
    setResultado(null)
    try {
      const token = await tokenNube()
      const r = await fetch('/api/reporte-mensual', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ mes }) })
      let datos = null
      try {
        datos = await r.json()
      } catch {
        /* la respuesta no era JSON */
      }
      if (r.ok && datos?.ok) {
        setResultado({ ok: true, texto: `Reporte de ${datos.nombreMes} enviado a ${datos.enviadoA}: ${datos.pagos} ${datos.pagos === 1 ? 'pago' : 'pagos'}, ${datos.total}.` })
      } else {
        setResultado({ ok: false, texto: datos?.error ?? (r.status === 404 ? 'El envío de correos solo funciona en la versión publicada del sistema.' : 'No se pudo enviar el reporte. Inténtalo de nuevo.') })
      }
    } catch {
      setResultado({ ok: false, texto: 'No se pudo conectar con el servidor. Revisa tu conexión.' })
    }
    setEnviando(false)
  }

  return (
    <Tarjeta className="p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-tinta/10 text-tinta">
          <Mail size={22} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-display text-xl font-semibold">Reporte mensual por correo</h2>
          <p className="mt-0.5 text-sm text-suave">Un PDF con los pagos del mes, al correo del gerente. El día 1 de cada mes llega solo el del mes anterior; aquí puedes pedirlo cuando quieras.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mes del reporte" className={`${claseInput(false)} sm:max-w-56`}>
          {meses.map((x) => (
            <option key={x.valor} value={x.valor}>
              {x.etiqueta}
            </option>
          ))}
        </select>
        <Boton variante="primario" onClick={enviar} disabled={enviando} className="sm:min-w-52">
          {enviando ? (
            <>
              <Loader2 size={18} className="animate-spin" aria-hidden="true" /> Enviando…
            </>
          ) : (
            'Enviar reporte ahora'
          )}
        </Boton>
      </div>
      {resultado && (
        <p role="status" className={`mt-3 flex items-start gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${resultado.ok ? 'border-pag-bd bg-pag-bg text-pag-tx' : 'border-venc-bd bg-venc-bg text-venc-tx'}`}>
          {resultado.ok ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" aria-hidden="true" /> : <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />}
          {resultado.texto}
        </p>
      )}
    </Tarjeta>
  )
}
