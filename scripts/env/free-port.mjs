#!/usr/bin/env node
// Imprime a primeira porta livre a partir de <start>, pulando as portas em
// --skip. "Livre" = ninguém aceitando conexão em 127.0.0.1 nem em ::1 (cobre
// servidores que escutam só em IPv4 ou só em IPv6). Usado pelos scripts de ambiente.
import net from 'node:net'

const start = Number(process.argv[2] || 4000)
const skipArg = process.argv.find((a) => a.startsWith('--skip='))
const skip = new Set((skipArg ? skipArg.slice('--skip='.length).split(',') : []).map(Number))

function listening(port, host) {
  return new Promise((resolve) => {
    const sock = net.connect({ port, host })
    let done = false
    const finish = (v) => {
      if (done) return
      done = true
      sock.destroy()
      resolve(v)
    }
    sock.setTimeout(400)
    sock.once('connect', () => finish(true))
    sock.once('timeout', () => finish(false))
    sock.once('error', () => finish(false))
  })
}

async function free(port) {
  if (skip.has(port)) return false
  const v4 = await listening(port, '127.0.0.1')
  const v6 = await listening(port, '::1')
  return !v4 && !v6
}

for (let port = start; port < start + 500; port++) {
  if (await free(port)) {
    process.stdout.write(String(port))
    process.exit(0)
  }
}
process.stderr.write(`sem porta livre a partir de ${start}\n`)
process.exit(1)
