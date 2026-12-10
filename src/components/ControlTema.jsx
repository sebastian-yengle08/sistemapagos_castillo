import { Monitor, Moon, Sun } from 'lucide-react'

export default function ControlTema({ theme, setTheme }) {
  return <div className="theme-switch" role="group" aria-label="Apariencia">
    {[['light', 'Claro', Sun], ['dark', 'Oscuro', Moon], ['system', 'Sistema', Monitor]].map(([value, label, Icon]) =>
      <button key={value} type="button" aria-label={label} title={label} aria-pressed={theme === value} onClick={() => setTheme(value)}><Icon size={17} /></button>
    )}
  </div>
}
