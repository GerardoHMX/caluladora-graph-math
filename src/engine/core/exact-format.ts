/** Escritura de las formas exactas: LaTeX, texto y expresión de math.js. */
import { constByName } from '../tools/constants'
import {
  compareSymbols,
  freeLetters,
  isLetter,
  rat,
  rdiv,
  splitExponent,
  toNumber,
  type Base,
  type Exact,
  type Factor,
  type Rat,
  type Term,
} from './exact'
import type { Factored } from './exact-poly'
import { formatNumber, type Formatted } from './format'

const MAX_SHOWN_TERMS = 8
const MAX_NUM = 10n ** 10n
const MAX_DEN = 10n ** 6n

const GREEK: Record<string, string> = {
  alpha: 'α',
  beta: 'β',
  delta: 'δ',
  epsilon: 'ε',
  theta: 'θ',
  lambda: 'λ',
  mu: 'μ',
  rho: 'ρ',
  sigma: 'σ',
  omega: 'ω',
}

/** Nombre interno → símbolo que se muestra. */
export function symbolText(name: string): Formatted {
  if (name === 'pi') return { latex: '\\pi', text: 'π' }
  const c = constByName(name)
  if (c) return { latex: c.latex, text: c.symbol }
  const [head, ...sub] = name.split('_')
  const greek = GREEK[head!]
  const latex = greek ? `\\${head}` : head!
  const text = greek ?? head!
  return sub.length
    ? { latex: `${latex}_{${sub.join('_')}}`, text: `${text}_${sub.join('_')}` }
    : { latex, text }
}

/** Une trozos de LaTeX sin que un comando se pegue a la letra siguiente (\pi k). */
function join(a: string, b: string): string {
  return /\\[A-Za-z]+$/.test(a) && /^[A-Za-z]/.test(b) ? `${a} ${b}` : a + b
}

interface Piece extends Formatted {
  /** Varias letras seguidas (x_1): necesita «·» antes de lo siguiente. */
  long?: boolean
  radical?: boolean
}

const multiply = (pieces: Piece[]): Formatted =>
  pieces.reduce<Formatted>(
    (acc, p, i) => {
      const prev = pieces[i - 1]
      const dot = prev?.long || (prev?.radical && p.radical)
      return { latex: join(acc.latex, p.latex), text: acc.text + (dot ? '·' : '') + p.text }
    },
    { latex: '', text: '' },
  )

const power = (f: Formatted, n: bigint): Piece => {
  const long = [...f.text].length > 1 && !f.text.startsWith('|')
  return n === 1n ? { ...f, long } : { latex: `${f.latex}^{${n}}`, text: `${f.text}^${n}`, long }
}

function radical(index: bigint, inner: Formatted): Piece {
  const sign = index === 2n ? '√' : index === 3n ? '∛' : '⁶√'
  const single = /^(\d+|[^\s\d])$/u.test(inner.text)
  return {
    latex: `\\sqrt${index === 2n ? '' : `[${index}]`}{${inner.latex}}`,
    text: `${sign}${single ? inner.text : `(${inner.text})`}`,
    radical: true,
  }
}

function baseText(b: Base): Formatted {
  if (b.kind === 'sym') return symbolText(b.name)
  if (b.kind === 'prime') return { latex: String(b.p), text: String(b.p) }
  const of = write(b.of)
  return b.kind === 'root' ? of : { latex: `\\left|${of.latex}\\right|`, text: `|${of.text}|` }
}

/** Símbolos y raíces de un término, sin el coeficiente. */
function factorsText(t: Term): Piece[] {
  const name = (f: Factor) => (f.base.kind === 'sym' ? f.base.name : '')
  // Símbolos, después valores absolutos y al final raíces.
  const kinds = ['prime', 'sym', 'abs', 'root']
  const factors = [...t.factors].sort(
    (a, b) =>
      kinds.indexOf(a.base.kind) - kinds.indexOf(b.base.kind) || compareSymbols(name(a), name(b)),
  )
  const whole = factors
    .filter((f) => f.exp.n >= f.exp.d)
    .map((f) => power(baseText(f.base), f.exp.n / f.exp.d))
  return [...whole, ...[2n, 3n, 6n].flatMap((index) => radicals(factors, index))]
}

/** Raíces de un índice: números, constantes y una letra juntos; lo demás, cada uno en la suya. */
function radicals(factors: Factor[], index: bigint): Piece[] {
  let number = 1n
  const inside: Piece[] = []
  const apart: Piece[] = []
  let letter = false
  for (const { base, exp } of factors) {
    if (exp.d !== index) continue
    const n = exp.n % exp.d
    if (base.kind === 'prime') {
      number *= base.p ** n
      continue
    }
    const piece = power(baseText(base), n)
    const constant = base.kind === 'sym' && !isLetter(base.name)
    if (constant || (base.kind === 'sym' && !letter)) {
      inside.push(piece)
      letter ||= !constant
    } else apart.push(radical(index, piece))
  }
  if (number !== 1n) inside.unshift({ latex: String(number), text: String(number) })
  return inside.length ? [radical(index, multiply(inside)), ...apart] : apart
}

/** Coeficiente entero, o decimal si es demasiado largo para leerlo. */
function coefText(c: Rat, hasFactors: boolean): Piece | null {
  if (c.d === 1n && c.n <= MAX_NUM) {
    if (c.n === 1n && hasFactors) return null
    return { latex: String(c.n), text: String(c.n) }
  }
  const f = formatNumber(toNumber(c))
  // «3.3e-7» se escribe como 3.3×10^-7: la «e» se confundiría con el número e.
  const sci = /^(.+)e([+-]?\d+)$/.exec(f.text)
  if (sci) {
    f.latex = `${sci[1]}\\times10^{${Number(sci[2])}}`
    f.text = `${sci[1]}×10^${Number(sci[2])}`
  }
  return hasFactors ? { latex: `${f.latex}\\cdot `, text: `${f.text}·` } : f
}

interface Side extends Formatted {
  negative: boolean
  /** Una sola pieza: no necesita paréntesis en un denominador. */
  single: boolean
  terms: number
}

function termText(t: Term): Formatted & { pieces: number } {
  const factors = factorsText(t)
  const c = coefText(t.coef.n < 0n ? rat(-t.coef.n, t.coef.d) : t.coef, factors.length > 0)
  const pieces = c ? [c, ...factors] : factors
  return { ...multiply(pieces), pieces: pieces.length }
}

function sideText(ts: Term[]): Side {
  let latex = ''
  let text = ''
  let pieces = 0
  ts.forEach((t, i) => {
    const minus = t.coef.n < 0n
    const s = termText(t)
    pieces += s.pieces
    latex += (minus ? '-' : i ? '+' : '') + s.latex
    text += i ? (minus ? ' - ' : ' + ') + s.text : (minus ? '-' : '') + s.text
  })
  return {
    latex,
    text,
    negative: ts[0]!.coef.n < 0n,
    single: ts.length === 1 && pieces === 1,
    terms: ts.length,
  }
}

const isOne = (ts: Term[]) => ts.length === 1 && !ts[0]!.factors.length && ts[0]!.coef.n === 1n

/** ¿Tiene pocos términos, también dentro de las raíces? */
function fits(x: Exact): boolean {
  return [x.num, x.den].every(
    (ts) =>
      ts.length <= MAX_SHOWN_TERMS &&
      ts.every((t) =>
        t.factors.every(
          ({ base }) => base.kind === 'prime' || base.kind === 'sym' || fits(base.of),
        ),
      ),
  )
}

/** Presentación de una forma exacta; null si es demasiado larga para leerla. */
export function formatExact(x: Exact): Formatted | null {
  if (!fits(x)) return null
  const readable =
    x.num.every((t) => (t.coef.n < 0n ? -t.coef.n : t.coef.n) <= MAX_NUM) &&
    x.den.every((t) => (t.coef.n < 0n ? -t.coef.n : t.coef.n) <= MAX_DEN)
  if (readable) return write(x)
  // Con letras no hay un decimal que mostrar: se pasan a decimal los coeficientes.
  return freeLetters(x).length ? write(x, true) : null
}

function write(x: Exact, decimals = false): Formatted {
  if (!x.num.length) return { latex: '0', text: '0' }
  let { num, den } = x
  if (decimals) {
    const lead = den[0]!.coef
    const over = (ts: Term[]) => ts.map((t) => ({ ...t, coef: rdiv(t.coef, lead) }))
    num = over(num)
    den = over(den)
  }
  const n = sideText(num)
  if (isOne(den)) return { latex: n.latex, text: n.text }
  const d = sideText(den)
  // Un solo término negativo lleva el signo delante de la fracción.
  const minus = n.terms === 1 && n.negative
  const top = { latex: minus ? n.latex.slice(1) : n.latex, text: minus ? n.text.slice(1) : n.text }
  const sign = minus ? '-' : ''
  return {
    latex: `${sign}\\frac{${top.latex}}{${d.latex}}`,
    text: `${sign}${n.terms > 1 ? `(${top.text})` : top.text}/${d.single ? d.text : `(${d.text})`}`,
  }
}

/** (k − 1)(k + 1)²; null si algún factor es demasiado largo. */
export function formatFactored({ coef, factors }: Factored): Formatted | null {
  const one = [{ coef: rat(1n), factors: [] }]
  const alone = factors.length === 1 && factors[0]!.exp === 1 && coef.n === 1n
  let latex = ''
  let text = ''
  for (const { of, exp } of factors) {
    const f = formatExact({ num: of, den: one })
    if (!f) return null
    const bare = of.length === 1 || alone
    const e = exp === 1 ? { latex: '', text: '' } : { latex: `^{${exp}}`, text: `^${exp}` }
    latex = join(latex, `${bare ? f.latex : `\\left(${f.latex}\\right)`}${e.latex}`)
    text += `${bare ? f.text : `(${f.text})`}${e.text}`
  }
  const n = coef.n < 0n ? -coef.n : coef.n
  const lead = `${n === 1n ? '' : n}`
  const sign = coef.n < 0n ? '-' : ''
  if (coef.d === 1n) return { latex: `${sign}${lead}${latex}`, text: `${sign}${lead}${text}` }
  return {
    latex: `${sign}\\frac{${lead}${latex}}{${coef.d}}`,
    text: `${sign}${lead}${text}/${coef.d}`,
  }
}

// ---------------------------------------------------------------- math.js

/** Expresión de math.js con el mismo valor. */
export function toExpr(x: Exact): string {
  const factor = ({ base, exp }: Factor): string => {
    const b =
      base.kind === 'prime'
        ? String(base.p)
        : base.kind === 'sym'
          ? base.name
          : `${base.kind === 'abs' ? 'abs' : ''}(${toExpr(base.of)})`
    if (exp.d === 1n) return `${b}^${exp.n}`
    // ∛ con nthRoot: una potencia 1/3 de un negativo daría un complejo.
    const { halves, thirds } = splitExponent(exp)
    return [halves && `sqrt(${b})^${halves}`, thirds && `nthRoot(${b}, 3)^(${thirds})`]
      .filter(Boolean)
      .join(' * ')
  }
  const side = (ts: Term[]) =>
    ts.map((t) => [`(${t.coef.n})`, ...t.factors.map(factor)].join(' * ')).join(' + ') || '0'
  return `(${side(x.num)}) / (${side(x.den)})`
}
