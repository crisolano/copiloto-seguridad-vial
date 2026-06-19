import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // host: true expone el dev server en la red local (para abrirlo desde el móvil).
  // OJO: por IP http:// el navegador del móvil bloquea micrófono y GPS (solo
  // funcionan en HTTPS o localhost). Para voz+GPS en el móvil, usa un túnel HTTPS.
  // allowedHosts: true permite que un túnel (cloudflared/ngrok) sirva la app
  // sin el error "host not allowed".
  server: { host: true, port: 5173, open: true, allowedHosts: true },
  // El bundle pesa por Supabase + Leaflet; el aviso de tamaño no es un problema.
  build: { chunkSizeWarningLimit: 900 }
})
