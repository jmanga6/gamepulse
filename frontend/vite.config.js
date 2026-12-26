import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const { API_TARGET } = loadEnv(mode, process.cwd(), 'API_TARGET')

  const target = API_TARGET || 'http://127.0.0.1:3000'
  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api': target,
        '/ws': { target, ws: true },
      },
    },
  }
})
