// Card Payment Brick oficial de Mercado Pago. Los datos de la tarjeta se escriben dentro de los campos
// seguros del Brick; esta app solo recibe el token efímero y lo entrega a `onEnviar` sin guardarlo.
// Se carga de forma diferida para no sumar el SDK al resto de la aplicación.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CardPayment, initMercadoPago } from '@mercadopago/sdk-react'

let llaveIniciada = null
const temaActual = () => (typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default')

export default function BrickTarjeta({ publicKey, monto, onEnviar, onListo, onFalla, textoBoton = 'Reservar importe' }) {
  if (llaveIniciada !== publicKey) {
    initMercadoPago(publicKey, { locale: 'es-PE' })
    llaveIniciada = publicKey
  }
  const [tema, setTema] = useState(temaActual)
  useEffect(() => {
    const observador = new MutationObserver(() => setTema(temaActual()))
    observador.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observador.disconnect()
  }, [])
  // Los callbacks del Brick deben ser estables: si cambian, el SDK desmonta y vuelve a montar el formulario.
  const enviar = useRef(onEnviar), listo = useRef(onListo), falla = useRef(onFalla)
  enviar.current = onEnviar; listo.current = onListo; falla.current = onFalla
  const initialization = useMemo(() => ({ amount: Number(monto) }), [monto])
  const customization = useMemo(() => ({
    paymentMethods: { minInstallments: 1, maxInstallments: 1 },
    visual: { style: { theme: tema }, texts: { formSubmit: textoBoton } },
  }), [tema, textoBoton])
  const onSubmit = useCallback((datos) => enviar.current(datos), [])
  const onReady = useCallback(() => listo.current?.(), [])
  // El error del SDK puede traer detalles técnicos: no se registra, solo se avisa a la vista.
  const onError = useCallback(() => falla.current?.(), [])
  return <div className="direct-brick"><CardPayment id="pcCardPaymentBrick" locale="es-PE" initialization={initialization} customization={customization} onSubmit={onSubmit} onReady={onReady} onError={onError} /></div>
}
