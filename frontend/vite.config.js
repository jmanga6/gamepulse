import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const { API_TARGET } = loadEnv(mode, process.cwd(), 'API_TARGET')

  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: {
        '/api': API_TARGET || 'http://127.0.0.1:3000',
      },
    },
  }
})
