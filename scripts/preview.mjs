import { createServer } from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'

const root = await realpath('dist')
const types = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.xml':'application/rss+xml',
  '.json':'application/json', '.svg':'image/svg+xml', '.webp':'image/webp'}
const port = Number(process.env.PORT || 4173)
createServer(async (request,response) => {
  try {
    const url = new URL(request.url,'http://localhost')
    const path = decodeURIComponent(url.pathname).replace(/^\/jesko23-portfolio\//,'/')
    const file = await realpath(resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : '')))
    if (!file.startsWith(root+sep) || !Object.hasOwn(types,extname(file))) throw new Error()
    const body = await readFile(file)
    response.writeHead(200,{'Content-Type':types[extname(file)]+'; charset=utf-8','Cache-Control':'no-store'})
    response.end(body)
  } catch { response.writeHead(404).end() }
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/'))
