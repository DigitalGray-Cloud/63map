// Run after publishing a new LuckyStock frontend. The API always uses the live backend.
// Set CLOUDFLARE_API_TOKEN or sign in with Wrangler (WRANGLER_BIN can point to its executable).
import { execFileSync } from 'node:child_process'

const project = 'luckystock'
const account = '4e097b5e3fae503dec7cdfc6a0ab191e'
const branch = 'portal-63map'
const api = `https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${project}`
const token = process.env.CLOUDFLARE_API_TOKEN || JSON.parse(execFileSync(
  process.env.WRANGLER_BIN || 'wrangler', ['auth', 'token', '--json'], { encoding: 'utf8' }
)).token

async function cloudflare(path, options = {}) {
  const response = await fetch(api + path, { ...options, headers: { Authorization: `Bearer ${token}` } })
  const result = await response.json()
  if (!result.success) throw new Error(result.errors.map(error => error.message).join(', '))
  return result.result
}

// Only public frontend routes and their public images belong in the portal.
const publicAsset = /^\/(?:index\.html|main\.js|style\.css|about\.html|privacy\.html|contact\.html|terms\.html|(?:favicon(?:-app)?|apple-touch-icon|og-image)\.png|stock\/\d{6}\/index\.html|theme\/[^/]+\/index\.html|guide\/(?:[^/]+\/)*index\.html|data\/logos\/\d{6}\.(?:svg|png))$/

async function handlePublicApi(request) {
  const url = new URL(request.url)
  const feedback = /^\/api\/feedback-posts(?:\/[\w-]+)?$/.test(url.pathname)
  const lookup = /^\/api\/(?:home-cache|autocomplete|analyze|accuracy|visitors\/today|searches\/top)$/.test(url.pathname)
  if (!lookup && !feedback) return new Response('Not found', { status: 404 })

  const mutation = !['GET', 'HEAD'].includes(request.method)
  if (mutation && (!feedback || !['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method))) {
    return new Response('Method not allowed', { status: 405 })
  }
  if (mutation && request.headers.get('origin') !== url.origin) return new Response('Forbidden', { status: 403 })

  const upstream = new URL('https://luckystock.pages.dev')
  upstream.pathname = url.pathname
  upstream.search = url.search
  const headers = new Headers({ Accept: 'application/json' })
  if (mutation) {
    headers.set('Origin', url.origin)
    headers.set('Content-Type', request.headers.get('content-type') || 'application/json')
  }
  const response = await fetch(upstream, {
    method: request.method, headers, body: mutation ? request.body : undefined, redirect: 'manual'
  })
  if (response.status >= 300 && response.status < 400) return new Response('Unexpected backend redirect', { status: 502 })
  return response
}

const metadata = await cloudflare('')
if (metadata.production_branch === branch || !metadata.canonical_deployment?.id) {
  throw new Error('Expected a separate production branch with an existing deployment')
}
const source = await cloudflare('/deployments/' + metadata.canonical_deployment.id)
const manifest = Object.fromEntries(Object.entries(source.files).filter(([path]) => publicAsset.test(path)))
if (!manifest['/index.html'] || !manifest['/main.js'] || !manifest['/stock/005930/index.html']) {
  throw new Error('The production release does not contain the expected stock app routes')
}

const bundle = new FormData()
bundle.set('metadata', JSON.stringify({ main_module: 'api.mjs' }))
const module = 'export default { fetch: ' + handlePublicApi.toString() + ' }'
bundle.set('api.mjs', new File([module], 'api.mjs', { type: 'application/javascript+module' }))
const form = new FormData()
form.set('branch', branch)
form.set('manifest', JSON.stringify(manifest))
form.set('commit_message', '63MAP portal from ' + source.id)
form.set('_headers', new File(["/*\n  Content-Security-Policy: frame-ancestors https://63map.com\n  X-Robots-Tag: noindex\n"], '_headers'))
form.set('_routes.json', new File([JSON.stringify({ version: 1, include: ['/api/*'], exclude: [] })], '_routes.json'))
form.set('_worker.bundle', new File([await new Response(bundle).blob()], '_worker.bundle'))
const deployment = await cloudflare('/deployments', { method: 'POST', body: form })
console.log(`Submitted ${deployment.id} on ${branch}, ${Object.keys(manifest).length} public assets from ${source.id}`)
for (let attempt = 0; attempt < 60; attempt++) {
  const status = await cloudflare('/deployments/' + deployment.id)
  if (status.latest_stage.name === 'deploy' && status.latest_stage.status === 'success') {
    console.log('Deployed', status.url, status.aliases)
    break
  }
  if (status.latest_stage.status === 'failure' || attempt === 59) {
    throw new Error('Deployment status: ' + JSON.stringify(status.latest_stage))
  }
  await new Promise(resolve => setTimeout(resolve, 2000))
}
