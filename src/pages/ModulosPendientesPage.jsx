// Pantalla de transición de la etapa 3.1.C. El ingreso ya es real, pero los módulos financieros todavía no están
// conectados a Supabase (etapa 3.1.D): no se muestran ni se modifican datos financieros locales con una cuenta real.
import { ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { EncabezadoPagina, Vacio } from '../components/ui'
import { PERFILES } from '../config/constantes'

const FUNCION = {
  gerente: 'Como gerente podrás supervisar obligaciones, pagos, reportes e historial.',
  asistente: 'Como asistente podrás registrar obligaciones, préstamos y pagos con su voucher.',
}

export default function ModulosPendientesPage() {
  const { perfil } = useAuth()
  return (
    <>
      <EncabezadoPagina antetitulo={PERFILES[perfil]} titulo="Tu sesión está verificada" />
      <Vacio icono={ShieldCheck} titulo="Los módulos se conectan en la siguiente etapa" texto={`${FUNCION[perfil]} Mientras tanto, esta sección no muestra ni modifica datos financieros.`} />
    </>
  )
}
