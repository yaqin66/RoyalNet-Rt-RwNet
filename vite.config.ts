import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const backendProxy = {
  target: 'http://localhost:3000',
  changeOrigin: true,
  bypass(req: { headers?: { accept?: string } }) {
    if (req.headers?.accept?.includes('text/html')) {
      return '/index.html'
    }
  },
}

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: {
      '/auth': backendProxy,
      '/health': backendProxy,
      '/customers': backendProxy,
      '/service-plans': backendProxy,
      '/invoices': backendProxy,
      '/payments': backendProxy,
      '/network': backendProxy,
      '/gis': backendProxy,
      '/inventory': backendProxy,
      '/tickets': backendProxy,
      '/olt': backendProxy,
      '/agents': backendProxy,
      '/system': backendProxy,
      '/notifications': backendProxy,
      '/whatsapp': backendProxy,
      '/finance': backendProxy,
    },
  },
})