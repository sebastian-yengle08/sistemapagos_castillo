# Handoff 3.7.C — preparación de pago directo

## Estado y límites

### Validación complementaria

- Con Chrome y Supabase Auth local, el gerente abrió Medios de pago, entró en Gestionar autorizaciones y vio nuevas reservas deshabilitadas. El asistente inició sesión en Obligaciones y la ruta de autorizaciones lo redirigió a esa lista.

- `e2e/pago-directo-ui-aislado.mjs` pasó usando Chrome y WebKit 2388 en escritorio, 390 y 320 px. El timeout anterior se debió a que el simulador omitía `useEstadoDirecto` y las capacidades exigidas para mostrar Pagar. El arnés corregido ejecuta el hook real con respuestas controladas. Pasaron los estados Sandbox y productivo, diferencia de modos, configuración incompleta, elegibilidad, reserva, captura simulada, cancelación, conciliación y bloqueo ante incertidumbre. El formulario simulado se abrió por toque y cerró por teclado. WebKit no sustituye la comprobación física en iPhone.
- El listado de autorizaciones y las mutaciones comprueban el entorno. Las lecturas autenticadas por obligación o ID conservan visibilidad sobre operaciones abiertas de cualquier entorno para que la aplicación pueda mostrar el bloqueo. Esas lecturas no habilitan mutaciones cruzadas.

- `supabase/tests/pago-directo-concurrencia.local.mjs` comprobó seis carreras con sesiones y PID distintos. PostgreSQL confirmó el bloqueo entre sesiones antes de liberar al competidor. Una sola reserva y un solo pago vigente, según el escenario. La modificación de importe que ganó la carrera se validó contra el límite actualizado. La que perdió respetó el bloqueo financiero. Se conservó el pago de DEMO-RIOS-VALIDACION.
- `e2e/pago-directo-produccion-local.mjs` ejecutó Auth, PostgREST y PostgreSQL locales. El arnés reescribe únicamente el origen HTTPS ficticio hacia loopback y bloquea la red externa. Pasaron diagnóstico, collector, proveedor, origen, límite, roles, reserva, separación de operaciones, captura y registro único, conciliación y cancelación con el interruptor cerrado. Una captura incierta que sigue autorizada permanece bloqueada.
- Studio escucha en todas las interfaces. Windows usa perfil Público para Ethernet y tiene reglas de entrada activas para Docker Desktop Backend en ese perfil. No se verificó aislamiento desde otro equipo. Antes de conectar el host a una red no confiable, el administrador debe restringir los puertos publicados de ambas instancias a loopback o bloquear su entrada desde esa red. Verificar con `Get-NetTCPConnection` y desde otro equipo con `Test-NetConnection <IP-del-host> -Port 55323` y el mismo comando para `56323`. Revisar también 55321–55327 y 56321–56327. Mantener el acceso local por 127.0.0.1.

Para revertir la aplicación con los cobros apagados, mantener 00019 y conservar los datos. Volver a la aplicación anterior solo si no existen operaciones productivas que esta deba recuperar. Si existe alguna, conservar o restaurar una versión que pueda conciliar en el entorno y la cuenta originales, con nuevas reservas y capturas deshabilitadas. No revertir el esquema mediante restauración de datos. Si hubiera que corregir SQL, usar una migración posterior revisada y verificar los bloqueos antes de reabrir operaciones.

### Evidencia local del 14 de diciembre de 2026

Docker Desktop respondió y Supabase identificó como destino local `127.0.0.1:55322`. Sobre las migraciones 00001–00018 se aplicó únicamente 00019, sin `db reset`. Antes y después, `DEMO-RIOS-VALIDACION` tenía exactamente un pago vigente; los recuentos históricos de transacciones Sandbox fueron iguales: 18 confirmadas, 8 canceladas, 2 inciertas y 1 autorizada. `anon` y `authenticated` no ejecutan `directo_reservar_configurado`, `directo_iniciar` ni `directo_aplicar`; `service_role` sí. No se verificó igualdad completa de todas las filas mediante una huella previa.

La prueba `e2e/pago-directo-local.mjs` pasó con Auth, PostgREST y PostgreSQL locales y Mercado Pago simulado, bloqueando la red externa. Verificó reserva y captura sintéticas con un pago, registro manual con comprobante, captura incierta y conciliación, bloqueo financiero, cancelación histórica y protección frente a cambios concurrentes de categoría. La cobertura complementaria figura arriba. Las 54 pruebas focalizadas de aplicación pasaron con adaptadores simulados. El recorrido real de navegador comprobó el registro manual. Las comprobaciones complementarias de navegador se documentan arriba.

Studio ya estaba publicado en `0.0.0.0:55323` y la instancia experimental en `0.0.0.0:56323`; esto no demuestra aislamiento de Internet. El responsable del equipo debe restringirlos a loopback o mediante firewall y verificarlo antes de usarlos en una red no confiable. No se cambió su exposición en esta sesión.

### Orden de publicación y matriz de compatibilidad

1. Mantener apagados los cobros en la versión activa y comprobar que no queden peticiones financieras en curso. Revisar respaldo, destino, historial de migraciones y operaciones abiertas con los responsables; no proceder sin autorización específica.
2. Aplicar 00019 al destino autorizado y verificar permisos y conservación de datos; no ejecutar reset. La aplicación nueva puede invocar `directo_reservar_configurado`, que no existe antes de 00019: no habilitarla ni operar durante esa ventana.
3. Desplegar la aplicación nueva con `DIRECT_PAYMENTS_ENABLED=false`, `DIRECT_PAYMENTS_PRODUCTION_CONFIRMED=false` y `DIRECT_PAYMENTS_CAPTURE_ENABLED=false`. Comprobar configuración, modo y acceso a flujos manuales antes de restablecer tráfico normal. No configurar credenciales ni habilitar operaciones como parte de esta sesión.

| Combinación | Resultado en PostgreSQL local |
| --- | --- |
| Anterior + 00018 | Contrato Sandbox, pago manual, alta de obligación y préstamo aprobados en base aislada. |
| Anterior + 00019 | Mismos flujos aprobados. 00019 amplía en SQL la cancelación de reservas vencidas. |
| Nueva + 00019 | Integración Sandbox y flujo productivo simulado aprobados con Supabase local. |
| Nueva + 00018 | Pago manual, obligaciones y préstamos conservan sus contratos. La reserva productiva falla sin crear una transacción porque no existe la RPC configurada. No habilitar el flujo en esta combinación. |

El ensayo aislado aplicó 00001–00018 y luego 00019 en PostgreSQL 17.12. Las definiciones de registro manual, préstamos, reserva Sandbox y protección del recibo permanecieron iguales. Conservar la pausa de operaciones durante el cambio y verificar que PostgREST reconoce la nueva función antes de comprobar capacidades.
### Captura incierta

Si una captura incierta se consulta y todavía aparece `authorized`/`pending_capture`/`captured=false`, la aplicación conserva `incierta`: no vuelve a permitir captura ni cancelación. La documentación de Mercado Pago describe ese estado y la cancelación de una autorización, pero no establece aquí que una consulta después de una captura sin respuesta descarte una solicitud todavía en curso. Conservar el bloqueo; registrar identificadores, hora y evidencia sin secretos; consultar y conciliar sin repetir la captura; pedir a soporte oficial y al responsable financiero confirmación definitiva del desenlace y de cualquier procedimiento de recuperación. Solo una evidencia definitiva procesada por el flujo validado permite cerrar el bloqueo; si no existe, escalar para una corrección supervisada y auditada, sin borrar registros ni registrar pagos manuales. Fuentes: https://www.mercadopago.com.pe/developers/es/docs/sales-processing/cancellations-and-refunds y https://www.mercadopago.com.pe/developers/en/reference/online-payments/checkout-api-payments/create-payment/post.

Preparación local; pagos directos deshabilitados por defecto. No se han efectuado reservas, capturas ni consultas con credenciales reales en esta etapa. La existencia de credenciales o enlaces de pago no demuestra que la cuenta admita autorización y captura. La modalidad, sus condiciones y una operación real siguen sin confirmar. La validación física de iPhone tampoco se ha realizado.

El servidor exige roles, proveedor y collector, comprueba la cuenta mediante `/users/me` y valida identidad, importe, moneda, referencia y `live_mode` en cada evidencia. La migración local `20261216000019_pago_directo_entornos.sql` añade una función de reserva con límite atómico bajo bloqueo del recibo, persiste entorno y límite temporal interno, y exige evidencia acorde al entorno. Mantiene los bloqueos y funciones existentes, con los cambios de comportamiento para reservas antiguas señalados arriba. No aplicar remotamente sin autorización posterior y revisión de migraciones de destino.

El límite temporal es una **restricción interna para dejar de ofrecer capturas**, no una afirmación sobre vencimiento ni liberación por Mercado Pago. El servidor consulta el estado real antes de una captura o cancelación; el bloqueo continúa hasta evidencia definitiva. El máximo admitido de 7200 minutos es solo una barrera técnica conservadora, no un plazo comercial atribuido a Mercado Pago. No configurar el plazo hasta que Ríos y Mercado Pago confirmen las condiciones pertinentes.

## Qué puede hacerse inmediatamente

- Revisar este código, las pruebas y la migración local; no cambiar datos ni infraestructura de producción.
- Diego verifica con Ríos el nombre comercial y el UUID del proveedor activo, y conserva la evidencia anterior de Sandbox. El UUID se obtiene de la fila `proveedores.id` correspondiente, mediante una consulta de solo lectura realizada por personal autorizado. No confundir UUID con collector numérico.
- Ríos confirma con Mercado Pago Perú si su cuenta y producto admiten autorización y captura en el flujo exacto, condiciones y vigencia aplicables, y si existen restricciones. Solicitar la respuesta por canal oficial; no presumir plazos ni comisiones.
- Ríos proporciona acceso al token exclusivamente por el gestor seguro de secretos de la organización o ingreso directo por un administrador autorizado en Vercel; nunca por chat, correo público, repositorio ni capturas. La Public Key no es secreta. Asociar ambas a la misma aplicación y cuenta; verificar su clasificación en el panel de Mercado Pago, pues el prefijo por sí solo no demuestra el ambiente.

## Variables que Sebastián debe preparar posteriormente en Vercel

Sin configurarlas durante esta sesión. Asignar únicamente al ámbito **Production** del proyecto correcto y redesplegar solo con autorización. No compartir valores ni incluirlos en archivos versionados.

| Variable | Ámbito y función |
| --- | --- |
| `DIRECT_PAYMENTS_MODE=produccion` | Servidor; selecciona entorno. Ausente conserva compatibilidad Sandbox local; otros valores fallan cerrados. |
| `DIRECT_PAYMENTS_ENABLED=false` | Servidor; interruptor maestro de nuevas reservas y capturas. |
| `DIRECT_PAYMENTS_PRODUCTION_CONFIRMED=false` | Servidor; segunda habilitación explícita, después de confirmar elegibilidad. |
| `DIRECT_PAYMENTS_CAPTURE_ENABLED=false` | Servidor; habilitación independiente de capturas. |
| `DIRECT_PAYMENTS_ALLOWED_ORIGINS=https://sistemapagos-castillo.vercel.app` | Servidor; lista exacta HTTPS separada por comas. Nunca comodines de Vercel. |
| `DIRECT_PAYMENTS_MAX_AMOUNT_PEN` | Servidor; máximo positivo explícito en soles, hasta dos decimales. Sin valor válido no hay reservas ni capturas. No se propone un importe. |
| `DIRECT_PAYMENTS_MAX_RESERVATION_MINUTES` | Servidor; minutos enteros positivos, máximo técnico 7200; límite interno conservador acordado después de confirmar condiciones. No es vencimiento garantizado del proveedor. |
| `MP_RIOS_PRODUCTION_ACCESS_TOKEN` | Servidor, secreto. No usar prefijo `VITE_`. |
| `MP_RIOS_PRODUCTION_COLLECTOR_ID` | Servidor; ID numérico esperado de la cuenta Ríos. |
| `MP_RIOS_PROVEEDOR_ID` | Servidor; UUID del proveedor activo de Ríos en Supabase. |
| `VITE_DIRECT_PAYMENTS_MODE=produccion` | Público y compilado en frontend. Debe coincidir con el modo informado por servidor. |
| `VITE_MP_RIOS_PRODUCTION_PUBLIC_KEY` | Pública, compilada en frontend. Public Key de la aplicación correcta. |
| `VITE_MP_RIOS_PROVEEDOR_ID` | Público; mismo UUID del servidor. |
| `SUPABASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | URL del mismo proyecto para servidor y navegador, clave pública del navegador y service role solo en servidor. |

En producción no mezclar las variables de credenciales Sandbox con las productivas: el servidor rechaza la configuración ambigua. El frontend solo presenta opciones: la autoridad financiera es el servidor. Cambiar las variables de compilación `VITE_` requiere nueva compilación y despliegue autorizado. Para Sandbox se conserva la configuración local previa, `TEST-` y Supabase local.

## Diagnóstico posterior de solo lectura

Con infraestructura desplegada y configurada, un gerente autenticado puede solicitar `GET /api/pago-directo?diagnostico=1`, por HTTPS desde el origen autorizado, con su JWT normal en `Authorization: Bearer …`. Usar las herramientas de red del navegador sin copiar el token a archivos, chat ni capturas. El endpoint usa únicamente `GET https://api.mercadopago.com/users/me` y lectura de proveedor; no crea pagos. Una respuesta exitosa indica `credencial_valida`, `collector_observado`, coincidencia de collector y sitio MPE, UUID/nombre/estado del proveedor y presencia de límites. Comparar el collector observado con el ID esperado del panel de Ríos y confirmar manualmente que el nombre y UUID pertenecen al proveedor correcto. Si falla la autenticación de MP, hay error genérico: no prueba por sí solo si se debe a credencial o conectividad. No expone el token.

Identidad de cuenta, credencial aceptada, modalidad habilitada y operación real validada son verificaciones diferentes. El diagnóstico no confirma la modalidad ni una operación y siempre las reporta como no validadas. El endpoint `GET /api/pago-directo?estado=1` autenticado muestra modo y estado de nuevos cobros sin llamar a MP.

Documentación oficial: [credenciales de Mercado Pago](https://www.mercadopago.com.pe/developers/en/docs/checkout-pro-orders/resources/credentials), [consulta de usuario](https://www.mercadopago.com.pe/developers/en/reference/users/_users_me/get), [pagos y captura](https://www.mercadopago.com.pe/developers/es/docs/checkout-api-orders/resources/migrate-payments-to-orders). Confirmar documentación aplicable al producto antes de activar.

## Activación y primera operación: requieren autorización posterior

1. Revisar y aprobar el cambio, migración y despliegue; comprobar que flags siguen en `false`, proveedor y cuenta correctos, resultados locales y diagnósticos de solo lectura. No efectuar migraciones remotas sin autorización específica.
2. Obtener confirmación comercial y técnica de Mercado Pago y aprobación explícita de los responsables, incluidos límite y plazo interno prudentes. Fijar el máximo inicial explícito; no se inventa un mínimo.
3. Solo con autorización específica, Sebastián configura los flags necesarios y despliega. Verificar el estado del servidor; primero habilitar reserva, y mantener captura deshabilitada hasta que corresponda.
4. Para la primera prueba real, Diego y Ríos eligen una obligación real elegible y un importe reducido dentro del límite aprobado. Gerente revisa beneficiario, concepto e importe e introduce la tarjeta en el Brick oficial; confirma una sola reserva. No reenviar ante respuesta incierta. Comprobar estado sin afirmar que ya se pagó.
5. Con autorización expresa para capturar, habilitar captura, asistente revisa beneficiario e importe y confirma una sola vez. Validar evidencia definitiva en MP y un único registro en Supabase; mantener la obligación bloqueada ante incertidumbre. No usar este procedimiento como autorización de esta sesión.

## Emergencia y recuperación

Poner `DIRECT_PAYMENTS_ENABLED=false` y desplegar el cambio de configuración por el procedimiento autorizado de Vercel; `DIRECT_PAYMENTS_CAPTURE_ENABLED=false` detiene capturas independientemente. No asumir que un cambio de variable surte efecto hasta que el entorno activo lo refleje. Conservar modo, collector, credenciales, proveedor y URL para consultas, cancelaciones y conciliación; no cambiar la configuración que identifica operaciones abiertas. La desactivación no libera fondos ni bloqueos. Ante cambio de entorno o cuenta, restaurar temporalmente la configuración correspondiente a la operación abierta, sin habilitar nuevos cobros, para recuperarla.

El gerente puede cancelar reservas autorizadas incluso tras el límite interno; el backend consulta primero a MP y no libera el bloqueo sin evidencia definitiva. Ambos roles pueden consultar y conciliar operaciones inciertas. Si una respuesta se pierde, no repetir reserva ni captura: revisar la obligación, consultar y conciliar; contrastar estado, referencia, importe y collector en MP por canal seguro. Si sigue incierta, conservar bloqueo y escalar a soporte y responsables financieros. No marcar manualmente como pagada ni borrar filas para desbloquear.

## Validación física posterior en iPhone

Tras despliegue autorizado con operaciones deshabilitadas, Diego accede en Safari al dominio HTTPS, inicia sesión como gerente y revisa Medios de pago, navegación y estados sin enviar tarjeta ni iniciar reserva. Confirmar tamaño, accesibilidad, lectura y que el servidor informa bloqueo. La carga efectiva del Brick requiere entorno y credenciales adecuados; solo probarla cuando se autorice, sin enviar datos sensibles durante esta revisión. El asistente comprueba la vista de la obligación en escritorio. Registrar dispositivo, versión y resultado; ninguna comprobación física se ha hecho en esta sesión.
