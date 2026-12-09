// Botón para activar o quitar los avisos en el dispositivo (deudas que vencen hoy). Se ve en la cabecera, junto a "Salir".
// Si el navegador no puede recibir avisos o el sistema no tiene la clave configurada, no se muestra nada.
import { useEffect, useState } from 'react'
import { Bell, BellOff, BellRing } from 'lucide-react'
import { activarAvisos, avisosDisponibles, estadoAvisos, quitarAvisos } from '../utils/push'

export default function AvisosPush({ compacto = false }) {
  const [estado, setEstado] = useState(null) // null mientras se consulta
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const disponible = avisosDisponibles()

  useEffect(() => {
    if (disponible) estadoAvisos().then(setEstado)
  }, [disponible])

  if (!disponible || estado === null) return null

  const alternar = async () => {
    if (ocupado) return
    setOcupado(true)
    setMensaje('')
    try {
      let probado = false
      if (estado === 'activo') await quitarAvisos()
      else probado = await activarAvisos()
      setEstado(await estadoAvisos())
      setMensaje(
        estado === 'activo'
          ? 'Avisos desactivados.'
          : probado
            ? 'Listo: te acabamos de enviar un aviso de prueba. Si no lo ves en unos segundos, revisa que las notificaciones del navegador estén permitidas.'
            : 'Avisos activados, pero no pudimos enviar el aviso de prueba. Quita y vuelve a activar los avisos.',
      )
    } catch (e) {
      setEstado(await estadoAvisos())
      setMensaje(e.message)
    } finally {
      setOcupado(false)
    }
  }

  const bloqueado = estado === 'bloqueado'
  const Icono = estado === 'activo' ? BellRing : bloqueado ? BellOff : Bell
  const etiqueta = estado === 'activo' ? 'Avisos activos' : bloqueado ? 'Avisos bloqueados' : 'Activar avisos'

  return (
    <>
      <button
        type="button"
        onClick={alternar}
        disabled={ocupado || bloqueado}
        aria-pressed={estado === 'activo'}
        title={bloqueado ? 'El navegador bloqueó los avisos. Permítelos en la configuración del sitio.' : etiqueta}
        className={`press inline-flex min-h-11 items-center gap-2 text-suave hover:text-tinta disabled:opacity-60 ${compacto ? 'px-2 text-sm' : 'text-[0.8rem] uppercase tracking-[0.12em]'} ${estado === 'activo' ? 'text-tinta' : ''}`}
      >
        <Icono size={compacto ? 18 : 16} aria-hidden="true" />
        {compacto ? <span className="sr-only">{etiqueta}</span> : etiqueta}
      </button>
      {mensaje && (
        <p role="status" className="fixed inset-x-4 top-16 z-40 border border-regla-fria bg-sup2 px-4 py-3 text-sm text-tinta sm:left-auto sm:right-[5vw] sm:top-24 sm:max-w-sm" onAnimationEnd={() => {}}>
          {mensaje}{' '}
          <button type="button" onClick={() => setMensaje('')} className="underline">
            Cerrar
          </button>
        </p>
      )}
    </>
  )
}
