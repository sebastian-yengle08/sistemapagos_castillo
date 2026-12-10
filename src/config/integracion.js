// Interruptor de la etapa 3.1.C → 3.1.D.
//
// En 3.1.C el ingreso ya es real (Supabase Auth), pero los módulos financieros (obligaciones, pagos, préstamos,
// proveedores…) todavía leen y escriben en el almacén local de demostración (src/data/store.js, localStorage).
// Mientras eso siga así, una cuenta real NO debe operar sobre datos financieros locales: la aplicación muestra el
// armazón y la navegación, y cada módulo indica que se conecta en la etapa 3.1.D.
//
// Al terminar la integración con las tablas, funciones (RPC) y Storage de Supabase (3.1.D), este valor pasa a true
// y se retira src/data/store.js. No es un fallback ni se activa por errores: es una constante de compilación.
export const DATOS_CONECTADOS = false
