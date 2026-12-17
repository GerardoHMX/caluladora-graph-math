/** Presentación legible de expresiones math.js (leyendas, Excel, Word). */
import { constByName } from '../tools/constants'

const SUP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
}
const sup = (d: string) => [...d].map((c) => SUP[c] ?? c).join('')

/** Argumentos de nivel superior de una llamada que empieza en s[start] = '('. */
function splitCall(s: string, start: number): { args: string[]; end: number } | null {
  let depth = 0
  const args: string[] = []
  let cur = ''
  for (let i = start; i < s.length; i++) {
    const c = s[i]!
    if (c === '(') {
      depth++
      if (depth === 1) continue
    } else if (c === ')') {
      depth--
      if (depth === 0) {
        args.push(cur.trim())
        return { args, end: i }
      }
    } else if (c === ',' && depth === 1) {
      args.push(cur.trim())
      cur = ''
      continue
    }
    cur += c
  }
  return null
}

/** integral(f, x, a, b) → ∫[a, b] f dx ;  derivada(f, x, a) → d/dx(f)|x=a ;  sumatorio → Σ */
function special(expr: string): string {
  const names: Record<string, (a: string[]) => string | null> = {
    integral: (a) => (a.length === 4 ? `∫[${a[2]}, ${a[3]}] ${a[0]} d${a[1]}` : null),
    derivada: (a) => (a.length === 3 ? `d/d${a[1]}(${a[0]}) en ${a[1]}=${a[2]}` : null),
    derivada2: (a) => (a.length === 3 ? `d²/d${a[1]}²(${a[0]}) en ${a[1]}=${a[2]}` : null),
    sumatorio: (a) => (a.length === 4 ? `Σ[${a[1]}=${a[2]}..${a[3]}] ${a[0]}` : null),
    productorio: (a) => (a.length === 4 ? `Π[${a[1]}=${a[2]}..${a[3]}] ${a[0]}` : null),
  }
  let out = expr
  for (const [name, fn] of Object.entries(names)) {
    for (let guard = 0; guard < 20; guard++) {
      const m = new RegExp(`\\b${name}\\(`).exec(out)
      if (!m) break
      const call = splitCall(out, m.index + name.length)
      if (!call) break
      const repl = fn(call.args.map(special))
      if (!repl) break
      out = out.slice(0, m.index) + repl + out.slice(call.end + 1)
    }
  }
  return out
}

export function prettyExpr(expr: string): string {
  return (
    special(expr)
      // Nombres de funciones en notación habitual (antes de quitar los «*»).
      .replace(/\bsin\(/g, 'sen(')
      .replace(/\basin\(/g, 'sen⁻¹(')
      .replace(/\bacos\(/g, 'cos⁻¹(')
      .replace(/\batan\(/g, 'tan⁻¹(')
      .replace(/\blog\(/g, 'ln(')
      .replace(/\blog10\(/g, 'log(')
      .replace(
        /\bnthRoot\(([^,()]+), ([^,()]+)\)/g,
        (_: string, a: string, n: string) => `${sup(n)}√(${a})`,
      )
      .replace(/\bsqrt\(/g, '√(')
      .replace(/\bcombinations\(/g, 'nCr(')
      .replace(/\bpermutations\(/g, 'nPr(')
      .replace(/\bpi\b/g, 'π')
      .replace(/\btheta\b/g, 'θ')
      // Paréntesis alrededor de un solo número o variable (que no sean argumentos de función).
      .replace(/(?<![A-Za-z0-9_√])\(([A-Za-z0-9_.π]+)\)/g, '$1')
      .replace(/(?<![A-Za-z0-9_√])\(([A-Za-z0-9_.π]+)\)/g, '$1')
      // Exponentes.
      .replace(/\^\((-?\d+)\)/g, (_: string, d: string) => sup(d))
      .replace(/\^(-?\d+)/g, (_: string, d: string) => sup(d))
      // Multiplicación implícita número·letra y operadores tipográficos.
      // …pero no tras una fracción: «1/2·m», no «1/2m».
      .replace(/(^|[^/\d.])(\d+(?:\.\d+)?) \* ([a-zA-Zπθ√(])/g, '$1$2$3')
      .replace(/ \* /g, '·')
      .replace(/ \+ -\s?/g, ' − ')
      .replace(/ - /g, ' − ')
      .replace(/^-/, '−')
      .replace(/cte_[A-Za-z0-9]+/g, (n: string) => constByName(n)?.symbol ?? n)
  )
}
