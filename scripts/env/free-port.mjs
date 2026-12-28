#!/usr/bin/env node
// Imprime a primeira porta livre a partir de <start>, pulando as portas passadas
// em --skip (lista separada por vírgula). Usado pelos scripts de ambiente.
import net from 'node:net'

const start = Number(process.argv[2] || 4000)
const skipArg = process.argv.find((a) => a.startsWith('--skip='))
const skip = new Set((skipArg ? skipArg.slice('--skip='.length).split(',') : []).map(Number))

function free(port) {
  return new Promise((resolve) => {
    const srv = net.createServer()
    srv.once('error', () => resolve(false))
    srv.once('listening', () => srv.close(() => resolve(true)))
    srv.listen(port, '127.0.0.1')
  })
}

for (let port = start; port < start + 500; port++) {
  if (skip.has(port)) continue
  if (await free(port)) {
    process.stdout.write(String(port))
    process.exit(0)
  }
}
process.stderr.write(`sem porta livre a partir de ${start}\n`)
process.exit(1)
