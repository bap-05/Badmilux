import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const devApiProxy = process.env.BADMILUX_DEV_API_PROXY

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: devApiProxy ? { proxy: { '/api/v1': { target: devApiProxy, ws: true } } } : undefined,
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom', 'react-router-dom'],
          'address-regions': ['./src/pages/regions.json'],
          motion: ['framer-motion'],
        },
      },
    },
  },
})
