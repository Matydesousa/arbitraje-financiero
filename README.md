# Arbitraje Financiero

Panel bilingüe para comparar cotizaciones, simular recorridos entre ARS, USD y stablecoins, consultar entidades y redes, y seguir estadísticas y alertas de WhatsApp. El sitio de producción requiere contraseña. [Arbitraje Financiero](https://arbitraje-financiero.matydesousa.workers.dev/)

## Desarrollo

Requiere Node.js 22.12 o superior.

```powershell
npm.cmd ci
npm.cmd run dev
```

Astro abre la interfaz en `http://127.0.0.1:4322/`. Para probar el acceso y las API en local, copiá `.dev.vars.example` a `.dev.vars`, completá los valores de desarrollo y ejecutá `npm.cmd run dev:worker`. Wrangler sirve la compilación en `http://127.0.0.1:8787/`.

- `npm.cmd run check` verifica TypeScript y Astro.
- `npm.cmd test` ejecuta las pruebas unitarias y de navegador con Playwright.
- `npm.cmd run build` genera los archivos estáticos en `dist/`.

## Despliegue

`npm.cmd run deploy` compila y publica el Worker `arbitraje-financiero` de Cloudflare. `wrangler.jsonc` configura el namespace KV y las tareas programadas del Worker existente. El KV guarda las muestras históricas, destinatarios y estado de alertas. Las credenciales `FINANZAS_PASSWORD` y `FINANZAS_SESSION_SECRET` se gestionan como secretos del Worker. Las instancias propias requieren su propio namespace y secretos.

Los enlaces anteriores del portfolio redirigen a este sitio. Si usabas el simulador en el dominio anterior, podés recuperar los ajustes guardados en ese mismo navegador mediante **Recuperar preferencias del portfolio**.
