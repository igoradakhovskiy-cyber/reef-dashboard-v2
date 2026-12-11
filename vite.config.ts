import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))

/**
 * Dev only: serves the plaintext dataset from .data/latest.json at /__local-data,
 * so the page can be opened locally with `?local` without the password.
 *
 * `apply: 'serve'` keeps it out of `vite build` entirely, and the file itself is
 * gitignored and never copied into dist — the deployed site only has the
 * encrypted latest.enc.
 */
function localData(): Plugin {
  return {
    name: 'local-plaintext-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__local-data', async (_req, res) => {
        try {
          // LOCAL_DATA points at a plaintext dataset elsewhere, e.g. the old dashboard's
          const body = await readFile(process.env.LOCAL_DATA || root + '.data/latest.json')
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          res.end(body)
        } catch {
          res.statusCode = 404
          res.end('no .data/latest.json — run `npm run fetch` first')
        }
      })
    },
  }
}

// base must match the GitHub Pages repo path: https://<user>.github.io/reef-dashboard-v2/
export default defineConfig({
  base: '/reef-dashboard-v2/',
  plugins: [react(), tailwindcss(), localData()],
})
