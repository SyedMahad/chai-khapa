import { defineConfig } from 'vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

// Vite SPA fallback may serve /index.html when browsing /privacy/ locally.
// Rewrite clean URLs to the standalone HTML files under public/.
function legalPageRoutes(): Plugin {
  const resolveLegalRoute = (requestUrl?: string) => {
    const [path, query] = (requestUrl ?? '').split('?', 2)
    const target = path === '/privacy' || path === '/privacy/'
      ? '/privacy/index.html'
      : path === '/terms' || path === '/terms/'
        ? '/terms/index.html'
        : null
    return target ? target + (query ? '?' + query : '') : null
  }
  return {
    name: 'chai-khapa-standalone-legal-pages',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = resolveLegalRoute(req.url) ?? req.url
        next()
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        req.url = resolveLegalRoute(req.url) ?? req.url
        next()
      })
    },
  }
}

// Cloudflare supplies a commit hash; local release builds get a unique timestamp.
const buildVersion = process.env.CF_PAGES_COMMIT_SHA?.slice(0, 12)
  || process.env.GITHUB_SHA?.slice(0, 12)
  || new Date().toISOString().replace(/[^0-9]/g, '')
function chaiReleaseAssets(): Plugin {
  let dist = resolve('dist')
  return {
    name: 'chai-khapa-release-assets',
    configResolved(config) { dist = resolve(config.root, config.build.outDir) },
    async closeBundle() {
      // Public files are copied to dist by Vite; never change the checked-in source worker.
      const swFile = resolve(dist, 'sw.js')
      const source = await readFile(swFile, 'utf8')
      if (!source.includes('__CK_SW_VERSION__')) throw new Error('SW version marker missing')
      await writeFile(swFile, source.replaceAll('__CK_SW_VERSION__', buildVersion))
      await writeFile(resolve(dist, 'version.json'), JSON.stringify({ version: buildVersion }) + '\n')
    },
  }
}
export default defineConfig({
  define: { __CK_APP_VERSION__: JSON.stringify(buildVersion) },
  plugins: [legalPageRoutes(), react(), tailwindcss(), chaiReleaseAssets()],
  server: { port: 5173 },
})
