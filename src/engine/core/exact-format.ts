/** Escritura de las formas exactas: LaTeX, texto y expresión de math.js. */
import { constByName } from '../tools/constants'
import {
  compareSymbols,
  freeLetters,
  rat,
  rdiv,
  toNumber,
  type Base,
  type Exact,
  type Factor,
  type Rat,
  type Term,
} from './exact'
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
}

const multiply = (pieces: Piece[]): Formatted =>
  pieces.reduce<Formatted>(
    (acc, p, i) => ({
      latex: join(acc.latex, p.latex),
      text: acc.text + (i > 0 && pieces[i - 1]!.long ? '·' : '') + p.text,
    }),
    { latex: '', text: '' },
  )

const power = (f: Formatted, n: bigint): Piece => {
  const long = [...f.text].length > 1
  return n === 1n ? { ...f, long } : { latex: `${f.latex}^{${n}}`, text: `${f.text}^${n}`, long }
}

function radical(index: bigint, inner: Formatted, single: boolean): Piece {
  const sign = index === 2n ? '√' : index === 3n ? '∛' : '⁶√'
  return {
    latex: `\\sqrt${index === 2n ? '' : `[${index}]`}{${inner.latex}}`,
    text: `${sign}${single ? inner.text : `(${inner.text})`}`,
  }
}

const baseText = (b: Base): Formatted =>
  b.kind === 'sym' ? symbolText(b.name) : { latex: '', text: '' }

/** Símbolos y raíces de un término, sin el coeficiente. */
function factorsText(t: Term): Piece[] {
  const symbols = t.factors
    .filter((f) => f.base.kind === 'sym')
    .sort((a, b) =>
      compareSymbols((a.base as { name: string }).name, (b.base as { name: string }).name),
    )
  const out: Piece[] = []
  for (const f of symbols) {
    const whole = f.exp.n / f.exp.d
    if (whole > 0n) out.push(power(baseText(f.base), whole))
  }
  return [...out, ...radicals(t.factors)]
}

function radicals(factors: Factor[]): Piece[] {
  let inside = 1n
  for (const { base, exp } of factors)
    if (base.kind === 'prime') inside *= base.p ** ((exp.n * 2n) / exp.d)
  if (inside === 1n) return []
  return [radical(2n, { latex: String(inside), text: String(inside) }, true)]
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

/** Presentación de una forma exacta; null si es demasiado larga para leerla. */
export function formatExact(x: Exact): Formatted | null {
  if (!x.num.length) return { latex: '0', text: '0' }
  if (x.num.length > MAX_SHOWN_TERMS || x.den.length > MAX_SHOWN_TERMS) return null
  const readable =
    x.num.every((t) => (t.coef.n < 0n ? -t.coef.n : t.coef.n) <= MAX_NUM) &&
    x.den.every((t) => (t.coef.n < 0n ? -t.coef.n : t.coef.n) <= MAX_DEN)
  let { num, den } = x
  if (!readable) {
    if (!freeLetters(x).length) return null
    // Con letras no hay un decimal que mostrar: se pasan a decimal los coeficientes.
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

// ---------------------------------------------------------------- math.js

/** Expresión de math.js con el mismo valor. */
export function toExpr(x: Exact): string {
  const factor = ({ base, exp }: Factor): string => {
    const b = base.kind === 'prime' ? String(base.p) : base.kind === 'sym' ? base.name : ''
    if (exp.d === 1n) return `${b}^${exp.n}`
    return exp.n === 1n ? `sqrt(${b})` : `sqrt(${b})^${exp.n}`
  }
  const side = (ts: Term[]) =>
    ts.map((t) => [`(${t.coef.n})`, ...t.factors.map(factor)].join(' * ')).join(' + ') || '0'
  return `(${side(x.num)}) / (${side(x.den)})`
}
