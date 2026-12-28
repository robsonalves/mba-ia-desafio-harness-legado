#!/usr/bin/env node
// Orquestrador dos gates. Roda TODAS as verificações sem parar na primeira
// falha, normaliza a saída para uma linha por violação (`Gx <arquivo> [dep]`)
// e sai com código != 0 se qualquer regra falhar.
import { spawnSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/')

// --rules G1,G2  -> roda só as verificações que produzem essas regras
const rulesArg = process.argv.find((a) => a.startsWith('--rules='))
const onlyRules = rulesArg ? new Set(rulesArg.slice('--rules='.length).split(',').map((s) => s.trim())) : null
const want = (...rules) => (onlyRules ? rules.some((r) => onlyRules.has(r)) : true)

const violations = []
const add = (rule, file, dep) => violations.push({ rule, file, dep })
const log = (...a) => process.stderr.write(a.join(' ') + '\n')

function run(bin, args, opts = {}) {
  return spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts })
}
const binOf = (pkgDir, name) => path.join(ROOT, pkgDir, 'node_modules', '.bin', name)

function walk(dir, exts) {
  const out = []
  if (!existsSync(dir)) return out
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) out.push(...walk(full, exts))
    else if (exts.some((e) => full.endsWith(e))) out.push(full)
  }
  return out
}

// ---------- G1: tsc ----------
function gateTsc() {
  for (const pkg of ['api', 'web']) {
    log(`[G1] tsc em ${pkg}/`)
    const res = run(binOf(pkg, 'tsc'), ['--noEmit'], { cwd: path.join(ROOT, pkg) })
    const text = (res.stdout || '') + (res.stderr || '')
    const seen = new Set()
    for (const line of text.split('\n')) {
      const m = line.match(/^(.+?\.tsx?)\(\d+,\d+\): error/)
      if (m) seen.add(`${pkg}/${m[1].split(path.sep).join('/')}`)
    }
    for (const f of seen) add('G1', f)
  }
}

// ---------- G2: eslint ----------
function gateEslint() {
  log('[G2] eslint em api/src e web/src')
  const bin = path.join(ROOT, 'node_modules', '.bin', 'eslint')
  const res = run(bin, ['api/src', 'web/src', '--format', 'json', '--max-warnings', '0'])
  const out = res.stdout || ''
  try {
    const report = JSON.parse(out)
    for (const file of report) {
      if ((file.errorCount || 0) + (file.warningCount || 0) > 0) add('G2', rel(file.filePath))
    }
  } catch {
    log('[G2] falha ao parsear eslint:', (res.stderr || '').slice(0, 500))
    add('G2', 'eslint')
  }
}

// ---------- G3: vitest ----------
function gateVitest() {
  log('[G3] vitest run em api/')
  mkdirSync(path.join(ROOT, '.data'), { recursive: true })
  const reportFile = path.join(ROOT, '.data', 'vitest-report.json')
  if (existsSync(reportFile)) rmSync(reportFile)
  const res = run(binOf('api', 'vitest'), ['run', '--reporter=json', `--outputFile=${reportFile}`], {
    cwd: path.join(ROOT, 'api'),
  })
  let parsed = false
  if (existsSync(reportFile)) {
    try {
      const report = JSON.parse(readFileSync(reportFile, 'utf8'))
      parsed = true
      for (const tr of report.testResults || []) {
        if (tr.status === 'failed') add('G3', rel(tr.name))
      }
    } catch {
      parsed = false
    }
  }
  if (!parsed && res.status !== 0) {
    const text = (res.stdout || '') + (res.stderr || '')
    const seen = new Set()
    for (const line of text.split('\n')) {
      const m = line.match(/(?:FAIL|❯)\s+(\S+\.test\.tsx?)/)
      if (m) seen.add(`api/${m[1].replace(/^api\//, '')}`)
    }
    if (seen.size === 0) add('G3', 'api/src')
    for (const f of seen) add('G3', f)
  }
}

// ---------- G4,G6,G7,G8,G9,G11: dependency-cruiser ----------
function gateDepcruise() {
  log('[G4/G6/G7/G8/G9/G11] dependency-cruiser')
  const bin = path.join(ROOT, 'node_modules', '.bin', 'depcruise')
  const real = run(bin, ['api/src', 'web/src', '--config', '.dependency-cruiser.cjs', '--output-type', 'json', '--no-progress'])
  const out = real.stdout || ''
  try {
    const report = JSON.parse(out)
    for (const v of report.summary.violations || []) {
      const name = v.rule?.name
      if (!name) continue
      add(name, v.from)
      if (v.to && v.to !== v.from && /\.tsx?$/.test(v.to)) {
        // cobre ambos os arquivos de um ciclo
        if (name === 'G9') add(name, v.to)
      }
    }
  } catch {
    log('[depcruise] falha ao parsear JSON:', (real.stderr || out || '').slice(0, 800))
    add('G4', 'dependency-cruiser')
  }
}

// ---------- G10: knip ----------
function gateKnip() {
  log('[G10] knip')
  const bin = path.join(ROOT, 'node_modules', '.bin', 'knip')
  const res = run(bin, ['--reporter', 'json', '--no-progress'])
  const out = res.stdout || ''
  const inScope = (f) => f && (f.startsWith('api/') || f.startsWith('web/'))
  try {
    const report = JSON.parse(out)
    for (const f of report.files || []) {
      if (inScope(f)) add('G10', f)
    }
    for (const issue of report.issues || []) {
      const file = issue.file
      const names = (arr) => (arr || []).map((x) => (typeof x === 'string' ? x : x.name)).filter(Boolean)
      for (const dep of names(issue.dependencies)) add('G10', file, dep)
      if (inScope(file)) {
        const exports = [...names(issue.exports), ...names(issue.types), ...names(issue.nsExports), ...names(issue.nsTypes)]
        if (exports.length > 0) add('G10', file)
      }
    }
  } catch {
    log('[knip] falha ao parsear JSON:', (res.stderr || out || '').slice(0, 800))
    add('G10', 'knip')
  }
}

// ---------- G5: process.env / import.meta.env fora de config ----------
function gateEnv() {
  log('[G5] scanner de env')
  const envApi = /process\s*\.\s*env\b|process\s*\[\s*['"`]env['"`]\s*\]/
  const envWeb = /import\s*\.\s*meta\s*\.\s*env\b|import\s*\.\s*meta\s*\[\s*['"`]env['"`]\s*\]/
  for (const f of walk(path.join(ROOT, 'api', 'src'), ['.ts', '.tsx'])) {
    if (rel(f).startsWith('api/src/config/')) continue
    if (envApi.test(readFileSync(f, 'utf8'))) add('G5', rel(f))
  }
  for (const f of walk(path.join(ROOT, 'web', 'src'), ['.ts', '.tsx'])) {
    if (rel(f).startsWith('web/src/config/')) continue
    if (envWeb.test(readFileSync(f, 'utf8'))) add('G5', rel(f))
  }
}

// ---------- G12: new PrismaClient fora de repositories/prisma.ts ----------
function gatePrisma() {
  log('[G12] scanner de PrismaClient')
  for (const f of walk(path.join(ROOT, 'api', 'src'), ['.ts', '.tsx'])) {
    if (rel(f) === 'api/src/repositories/prisma.ts') continue
    if (/new\s+PrismaClient\b/.test(readFileSync(f, 'utf8'))) add('G12', rel(f))
  }
}

const checks = [
  { fn: gateTsc, rules: ['G1'] },
  { fn: gateEslint, rules: ['G2'] },
  { fn: gateVitest, rules: ['G3'] },
  { fn: gateDepcruise, rules: ['G4', 'G6', 'G7', 'G8', 'G9', 'G11'] },
  { fn: gateEnv, rules: ['G5'] },
  { fn: gateKnip, rules: ['G10'] },
  { fn: gatePrisma, rules: ['G12'] },
]

for (const c of checks) {
  if (!c.rules.some((r) => want(r))) continue
  try {
    c.fn()
  } catch (err) {
    log(`[erro] check ${c.rules.join('/')}: ${err?.message || err}`)
    add(c.rules[0], 'gate-error')
  }
}

// saída final: uma linha por violação, deduplicada
const seen = new Set()
const final = []
for (const v of violations) {
  const key = `${v.rule} ${v.file}${v.dep ? ' ' + v.dep : ''}`
  if (seen.has(key)) continue
  seen.add(key)
  final.push(key)
}
final.sort()

process.stderr.write('\n')
if (final.length === 0) {
  process.stdout.write('gates: ok\n')
  process.exit(0)
}
process.stdout.write(final.join('\n') + '\n')
process.exit(1)
