# Arbitraje Financiero

Aplicación privada en español e inglés para consultar cotizaciones, simular operaciones, explorar entidades y ver estadísticas y alertas de WhatsApp. Se construye en `finanzas/dist` y se sirve mediante su propio Worker. Desde la raíz del repositorio:

- `npm.cmd run dev:finanzas` abre la interfaz Astro en `http://127.0.0.1:4322/`.
- Para probar el acceso privado, copiar `finanzas/.dev.vars.example` a `finanzas/.dev.vars` con credenciales locales y ejecutar `npm.cmd run dev:worker`. Abrir `http://127.0.0.1:8787/`.
- `npm.cmd run test:finanzas` ejecuta las pruebas de la aplicación y del Worker.
- `npm.cmd run build:finanzas` genera los archivos de producción.

## Cambiar el acceso a la nueva dirección

La dirección prevista es `https://arbitraje-financiero.matydesousa.workers.dev/`. Si se elige otro dominio, actualizar también la redirección y la recuperación de preferencias en ambos sitios. El binding `FINANZAS_HISTORY` apunta al namespace existente de la misma cuenta de Cloudflare. Ahí se conservan las series históricas, los destinatarios y el estado de despacho de alertas. [Cloudflare Workers KV](https://developers.cloudflare.com/kv/concepts/kv-namespaces/)

1. Compilar Finanzas y publicar el Worker nuevo en modo de solo lectura. Así las tareas programadas, el muestreo manual y las escrituras de alertas siguen a cargo del Worker anterior durante la comprobación inicial.

   ```powershell
   npm.cmd run build:finanzas
   npx.cmd --yes wrangler@4.149.0 deploy --config finanzas/wrangler.jsonc --var FINANZAS_READ_ONLY:true
   ```

2. Configurar `FINANZAS_PASSWORD` y `FINANZAS_SESSION_SECRET` como secretos del Worker **arbitraje-financiero**. Se puede conservar la contraseña actual si se conoce y generar una clave de firma nueva. Si se configuró una duración de sesión personalizada, trasladar también `FINANZAS_SESSION_TTL_SECONDS`. Probar el login, consultar el histórico y verificar que aparezcan los destinatarios guardados en el nuevo sitio. La primera visita requiere iniciar sesión porque la cookie se guarda para el dominio nuevo. [Secretos de Cloudflare Workers](https://developers.cloudflare.com/workers/configuration/secrets/)
3. Publicar el portfolio. Su configuración deja desactivadas las tareas programadas anteriores y redirige los accesos de `/finanzas` y `/en/finanzas` a la app nueva. Verificar la redirección y la retirada de los cron del Worker **portfolio** antes de habilitar escrituras en el nuevo. Cloudflare puede tardar hasta 15 minutos en propagar cambios en los disparadores. [Disparadores cron de Cloudflare Workers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
4. Habilitar las escrituras y los trabajos programados en **arbitraje-financiero** con `npx.cmd --yes wrangler@4.149.0 deploy --config finanzas/wrangler.jsonc --var FINANZAS_READ_ONLY:false`. Comprobar las próximas muestras y que los cron activos correspondan a **arbitraje-financiero**.

Las preferencias que estaban guardadas en el navegador se recuperan una vez desde **Recuperar preferencias del portfolio** en la pantalla de acceso. Usar el mismo navegador y perfil que antes. La transferencia copia la configuración de Finanzas directamente entre las dos ventanas del navegador.
