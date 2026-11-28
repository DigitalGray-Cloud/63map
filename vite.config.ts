import { defineConfig, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function mapRoutes(server: Pick<ViteDevServer, 'middlewares'>) {
  server.middlewares.use((req, _res, next) => {
    if (['/map/ranking', '/map/admin/stats', '/ranking', '/admin/stats'].includes(req.url?.split('?')[0] ?? '')) req.url = '/map/index.html'
    const wrapper = req.url?.match(/^\/(superpower|game|fairy|health|nexus|survey|stock)\/?(?:\?.*)?$/)
    if (wrapper) req.url = '/' + wrapper[1] + '/index.html'
    next()
  })
}

export default defineConfig({
  plugins: [react(), tailwindcss(), { name: 'map-routes', configureServer: mapRoutes, configurePreviewServer: mapRoutes }],
  build: { rolldownOptions: { input: ['index.html', 'map/index.html'] } },
})
