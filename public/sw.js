// Service worker SOLO para los avisos en el dispositivo (Web Push). No guarda archivos en caché ni intercepta
// solicitudes: la app sigue cargándose siempre desde el servidor. Basado en la rama feat/avisos-push, adaptado.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

// Solo rutas internas de la app (nunca otra web): "/recibos/r_1", "/deudas", …
const rutaSegura = (url) => (typeof url === 'string' && /^\/(?!\/)[A-Za-z0-9/_\-.%]*$/.test(url) ? url : '/')

self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch {
    /* mensaje sin formato: se usa el texto por defecto */
  }
  // Texto sin importes ni empresas: la notificación se ve en la pantalla de bloqueo
  e.waitUntil(
    self.registration.showNotification(typeof d.titulo === 'string' ? d.titulo.slice(0, 60) : 'Pagos Castillo', {
      body: typeof d.texto === 'string' ? d.texto.slice(0, 160) : 'Tienes obligaciones que vencen hoy.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      lang: 'es-PE',
      tag: typeof d.tag === 'string' ? d.tag.slice(0, 120) : 'pagos-castillo',
      // Aviso repetido cada 10 min: reemplaza al anterior (misma etiqueta) pero vuelve a avisar con sonido/vibración
      renotify: d.repetir === true,
      data: { url: rutaSegura(d.url) },
    }),
  )
})

// Al pulsar: lleva a la obligación. Si la app está abierta, usa esa ventana; si no, abre una nueva.
// Sin sesión, la app muestra el ingreso y, al ingresar, sigue en la misma ruta.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const destino = new URL(rutaSegura(e.notification.data?.url), self.location.origin).href
  e.waitUntil((async () => {
    const ventanas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const propia = ventanas.find((v) => new URL(v.url).origin === self.location.origin)
    if (propia) {
      try {
        const navegada = 'navigate' in propia ? await propia.navigate(destino) : null
        return (navegada ?? propia).focus()
      } catch {
        /* ventana no controlada por este service worker: se abre otra */
      }
    }
    return self.clients.openWindow(destino)
  })())
})
