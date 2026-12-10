import { useEffect, useState } from 'react'

export function useTema() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('pc.theme')
      return ['light', 'dark', 'system'].includes(saved) ? saved : 'light'
    } catch {
      return 'light'
    }
  })
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => { document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme }
    const synchronize = event => {
      const value = event.detail
      if (['light', 'dark', 'system'].includes(value)) setTheme(value)
    }
    apply()
    media.addEventListener('change', apply)
    try { localStorage.setItem('pc.theme', theme) } catch { /* preferencias solo de esta sesión */ }
    window.addEventListener('pagos-castillo-theme', synchronize)
    window.dispatchEvent(new CustomEvent('pagos-castillo-theme', { detail: theme }))
    return () => {
      media.removeEventListener('change', apply)
      window.removeEventListener('pagos-castillo-theme', synchronize)
    }
  }, [theme])
  return [theme, setTheme]
}
