// Local preview. Only the built site folder is served over HTTP.
import { execFileSync } from 'node:child_process'
import { createReadStream, watch } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const site = new URL('site/', import.meta.url)
const types = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript',
  json: 'application/json',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
}
let changed = true

function rebuild() {
  if (!changed) return
  execFileSync(process.execPath, ['build.mjs'], { cwd: root, stdio: 'inherit' })
  changed = false
}

rebuild()
for (const file of ['src', 'assets', 'build.mjs', 'LICENSE']) {
  watch(new URL(file, import.meta.url), { recursive: file === 'src' || file === 'assets' }, () => {
    changed = true
  })
}

const server = createServer((request, response) => {
  const path = request.url.split('?')[0],
    name = path === '/' ? 'index.html' : path.slice(1),
    // A single dot, so no address can climb out of the site folder.
    type = types[/^[\w/-]+\.(\w+)$/.exec(name)?.[1]]
  if (!['GET', 'HEAD'].includes(request.method) || !type) {
    response.writeHead(path === '/favicon.ico' ? 204 : 404).end()
    return
  }
  try {
    if (name === 'index.html') rebuild()
    response.writeHead(200, {
      'Content-Type': type,
      'Cache-Control': 'no-store',
    })
    if (request.method === 'HEAD') return response.end()
    createReadStream(new URL(name, site))
      .on('error', () => response.destroy())
      .pipe(response)
  } catch {
    response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
    response.end('Build failed. Check the terminal, fix the source and refresh this page.')
  }
})

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error
  server.listen(0, '127.0.0.1')
})
server.on('listening', () => {
  console.log('Open http://127.0.0.1:' + server.address().port + '/')
  console.log('Refresh after editing. Press Ctrl+C to stop.')
})
server.listen(4173, '127.0.0.1')
