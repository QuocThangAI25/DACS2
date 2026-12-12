import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Backend không bật CORS, nên khi dev ta proxy mọi request /api sang Express.
// Cookie refreshToken của backend có path "/auth/refresh" → viết lại thành "/api/auth/refresh".
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const target = env.VITE_API_TARGET || 'http://localhost:3000'
  return {
    plugins: [react()],
    resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
    server: {
      port: 5173,
      host: true, // cho máy khác cùng mạng LAN mở được (vd. bấm link xác nhận email trên máy khác)
      proxy: {
        '/api': {
          target,
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/api/, ''),
          cookiePathRewrite: { '/auth/refresh': '/api/auth/refresh' },
        },
      },
    },
  }
})
