// Genera THIRD_PARTY_NOTICES.txt con la licencia de cada dependencia de producción.
// Las licencias de Electron y Chromium las incluye el propio Electron dentro del .app.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const ALLOWED =
  /^(MIT|MIT\/X11|Apache-2\.0|BSD-2-Clause|BSD-3-Clause|ISC|0BSD|BlueOak-1\.0\.0|Unlicense|CC0-1\.0|\(MIT OR LGPL-3\.0-or-later\)|\(MIT OR GPL-3\.0-or-later\)|\(MIT AND Zlib\))$/

// Paquetes revisados a mano (ver «Notas de licencias» en PLAN.md).
const REVIEWED = {
  // Sin licencia declarada y repositorio original eliminado. Dependencia indirecta de
  // exceljs → unzipper → binary. El empaquetado sustituye unzipper por un stub, así que
  // buffers no se distribuye; se mantiene aquí porque npm lo sigue instalando.
  'buffers@0.1.1':
    'SIN DECLARAR (revisado: dependencia indirecta de exceljs; NO se incluye en la app, ver src/main/stubs/unzipper.cjs)',
}

const tree = JSON.parse(
  execFileSync('npm', ['ls', '--omit=dev', '--all', '--json', '--long'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  }),
)

const seen = new Map()
function walk(deps) {
  for (const [name, info] of Object.entries(deps ?? {})) {
    if (!info.path || seen.has(`${name}@${info.version}`)) continue
    seen.set(`${name}@${info.version}`, info)
    walk(info.dependencies)
  }
}
walk(tree.dependencies)

const problems = []
const sections = []
for (const [id, info] of [...seen].sort(([a], [b]) => a.localeCompare(b))) {
  const pkg = JSON.parse(readFileSync(join(info.path, 'package.json'), 'utf8'))
  const license =
    typeof pkg.license === 'string' ? pkg.license : (pkg.license?.type ?? 'DESCONOCIDA')
  if (!ALLOWED.test(license) && !(id in REVIEWED)) problems.push(`${id}: ${license}`)
  const file = existsSync(info.path)
    ? readdirSync(info.path).find((f) => /^(licen[cs]e|copying)/i.test(f))
    : undefined
  const text = file
    ? readFileSync(join(info.path, file), 'utf8').trim()
    : `Licencia: ${REVIEWED[id] ?? license}`
  sections.push(`${'='.repeat(72)}\n${id} — ${license}\n${'='.repeat(72)}\n${text}\n`)
}

const header = `Avisos de terceros — Calculadora Gráfica\nGenerado: ${new Date().toISOString().slice(0, 10)}\nDependencias de producción: ${seen.size}\n\n`
writeFileSync('THIRD_PARTY_NOTICES.txt', header + sections.join('\n'))
console.log(`THIRD_PARTY_NOTICES.txt: ${seen.size} paquetes`)

if (problems.length) {
  console.error('Licencias no aprobadas (revisar D8 en PLAN.md):\n  ' + problems.join('\n  '))
  process.exit(1)
}
