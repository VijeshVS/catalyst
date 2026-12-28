import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// The private demo uses the same account as the example. Never bundle its password.
function reelwiseLogin(): Plugin {
  return {
    name: 'local-reelwise-login',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/reelwise-login', (req, res) => {
        res.setHeader('Cache-Control', 'no-store')
        if (req.method !== 'POST' || req.socket.remoteAddress !== '127.0.0.1'
            || req.headers.host !== '127.0.0.1:5174' || req.headers.origin !== 'http://127.0.0.1:5174') {
          res.writeHead(403).end()
          return
        }
        try {
          const path = new URL('../app-examples/video-recommendations/.env', import.meta.url)
          const { REELWISE_EMAIL: email, REELWISE_PASSWORD: password } = parseEnv(readFileSync(path, 'utf8'))
          if (!email || !password) throw new Error('Missing demo credentials')
          res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ email, password }))
        } catch {
          res.writeHead(503).end()
        }
      })
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const demo = command === 'serve' && mode === 'reelwise'
  const target = demo ? 'https://catalyst-api-uakz.onrender.com' : 'http://127.0.0.1:8000'
  return {
    plugins: [react(), demo && reelwiseLogin()],
    define: demo ? { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api/v1') } : {},
    server: {
      port: 5173,
      proxy: {
        '/api': { target, changeOrigin: true },
        '/healthz': { target, changeOrigin: true },
      },
    },
  }
})

