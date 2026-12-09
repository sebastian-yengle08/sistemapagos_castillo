// Service worker solo para los avisos en el dispositivo. No guarda archivos en caché.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try {
    d = e.data ? e.data.json() : {}
  } catch {
    /* mensaje sin formato: se usa el texto por defecto */
  }
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Pagos Castillo', {
      body: d.texto || 'Tienes deudas que vencen hoy.',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'vence-hoy', // una sola notificación por día: la nueva reemplaza a la anterior
      data: { url: d.url || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = e.notification.data?.url || '/'
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => 'focus' in v)
      if (abierta) return abierta.focus()
      return self.clients.openWindow(url)
    }),
  )
})
