import { useState } from 'react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { guardarPreferencias, restablecerDemo } from '../data/store'
import { hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, Tarjeta, claseInput } from '../components/ui'
import { sum, campo, Encabezado } from './Sprint2Common'

export function ConfiguracionPage() {
  const { recibos, preferencias = {} } = useDatos()
  const { perfil } = useAuth()
  const [vista, setVista] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const hoy = recibos.filter(
    (r) => r.estado !== 'Pagado' && r.fechaLimite === hoyISO(),
  )
  return (
    <div>
      <Encabezado
        titulo="Configuración"
        texto="Preferencias de demostración en este dispositivo."
      />
      <Tarjeta className="space-y-4 p-5">
        <h2 className="text-xl font-bold">Notificaciones del dispositivo</h2>
        <p className="text-suave">
          Vista previa simulada. El envío al dispositivo está pendiente de
          implementación.
        </p>
        <label className="flex gap-2">
          <input
            type="checkbox"
            disabled={perfil !== 'gerente'}
            checked={!!preferencias.notificaciones}
            onChange={(e) =>
              guardarPreferencias({ notificaciones: e.target.checked })
            }
          />{' '}
          Activar avisos de vencimiento
        </label>
        <label className={campo}>
          Horario preferido
          <input
            type="time"
            disabled={perfil !== 'gerente'}
            className={claseInput()}
            value={preferencias.hora || '09:00'}
            onChange={(e) => guardarPreferencias({ hora: e.target.value })}
          />
        </label>
        <p>Dispositivos registrados · Este navegador de demostración</p>
        <p>Preferencia · Deudas que vencen hoy</p>
        <Boton onClick={() => setVista(!vista)}>Probar notificación</Boton>
        {vista && (
          <div role="status" className="rounded-xl bg-slate-100 p-4">
            <strong>Pagos Castillo · Vista previa simulada</strong>
            <p>
              {hoy.length === 0
                ? 'No tienes deudas que vencen hoy.'
                : hoy.length === 1
                  ? 'Tienes 1 deuda que vence hoy.'
                  : `Tienes ${hoy.length} deudas que vencen hoy.`}
            </p>
            {hoy.map((r) => (
              <p key={r.id}>
                {r.empresa} · {formatoSoles(r.monto)}
              </p>
            ))}
            <strong>Total {formatoSoles(sum(hoy))}</strong>
          </div>
        )}
      </Tarjeta>
      <Tarjeta className="mt-4 p-5">
        <h2 className="font-bold">Datos de demostración</h2>
        <p className="mb-3 text-sm text-suave">
          Restablece los datos de prueba de este navegador.
        </p>
        <Boton
          onClick={() => {
            if (window.confirm('¿Restablecer los datos de demostración?')) {
              restablecerDemo()
              setMensaje('Datos de demostración restablecidos.')
            }
          }}
        >
          Restablecer demostración
        </Boton>
        <p role="status">{mensaje}</p>
      </Tarjeta>
    </div>
  )
}
