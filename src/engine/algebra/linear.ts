/**
 * Álgebra lineal: reducción por filas (Gauss–Jordan) con pasos explicados y sistemas lineales.
 * Si todos los datos son racionales se trabaja con fracciones exactas (como en papel).
 */
import { toFractionApprox } from '../core/format'

/** Número racional exacto n/d con d > 0. */
export class Q {
  readonly n: bigint
  readonly d: bigint
  constructor(n: bigint, d: bigint = 1n) {
    if (d === 0n) throw new Error('División entre cero')
    if (d < 0n) {
      n = -n
      d = -d
    }
    const g = gcd(n < 0n ? -n : n, d)
    this.n = g > 1n ? n / g : n
    this.d = g > 1n ? d / g : d
  }
  static from(x: number): Q | null {
    const f = toFractionApprox(x, 1_000_000)
    return f ? new Q(BigInt(f[0]), BigInt(f[1])) : null
  }
  add(o: Q): Q {
    return new Q(this.n * o.d + o.n * this.d, this.d * o.d)
  }
  sub(o: Q): Q {
    return new Q(this.n * o.d - o.n * this.d, this.d * o.d)
  }
  mul(o: Q): Q {
    return new Q(this.n * o.n, this.d * o.d)
  }
  div(o: Q): Q {
    return new Q(this.n * o.d, this.d * o.n)
  }
  isZero(): boolean {
    return this.n === 0n
  }
  abs(): Q {
    return this.n < 0n ? new Q(-this.n, this.d) : this
  }
  cmp(o: Q): number {
    const a = this.n * o.d
    const b = o.n * this.d
    return a < b ? -1 : a > b ? 1 : 0
  }
  toNumber(): number {
    return Number(this.n) / Number(this.d)
  }
  toString(): string {
    return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`
  }
  toLatex(): string {
    if (this.d === 1n) return this.n.toString()
    const sign = this.n < 0n ? '-' : ''
    return `${sign}\\frac{${this.n < 0n ? -this.n : this.n}}{${this.d}}`
  }
}

function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b]
  return a === 0n ? 1n : a
}

/** Operaciones de cuerpo: exactas (Q) o en coma flotante (number). */
interface Field<T> {
  zero: T
  one: T
  add(a: T, b: T): T
  sub(a: T, b: T): T
  mul(a: T, b: T): T
  div(a: T, b: T): T
  isZero(a: T): boolean
  absGreater(a: T, b: T): boolean
  text(a: T): string
  latex(a: T): string
  num(a: T): number
}

const QF: Field<Q> = {
  zero: new Q(0n),
  one: new Q(1n),
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  div: (a, b) => a.div(b),
  isZero: (a) => a.isZero(),
  absGreater: (a, b) => a.abs().cmp(b.abs()) > 0,
  text: (a) => a.toString(),
  latex: (a) => a.toLatex(),
  num: (a) => a.toNumber(),
}

function floatField(scale: number): Field<number> {
  const eps = 1e-11 * Math.max(1, scale)
  const fmt = (v: number) => (Math.abs(v) < eps ? '0' : String(Number(v.toPrecision(10))))
  return {
    zero: 0,
    one: 1,
    add: (a, b) => a + b,
    sub: (a, b) => a - b,
    mul: (a, b) => a * b,
    div: (a, b) => a / b,
    isZero: (a) => Math.abs(a) < eps,
    absGreater: (a, b) => Math.abs(a) > Math.abs(b),
    text: fmt,
    latex: fmt,
    num: (a) => (Math.abs(a) < eps ? 0 : a),
  }
}

export interface RrefStep {
  /** Descripción en español: «F2 → F2 − 3·F1». */
  op: string
  /** Matriz tras el paso (LaTeX de cada celda). */
  latex: string[][]
}

export interface RrefResult {
  /** Matriz reducida (valores numéricos). */
  matrix: number[][]
  /** Matriz reducida en LaTeX (fracciones exactas si aplica). */
  latex: string[][]
  text: string[][]
  /** Columnas pivote. */
  pivots: number[]
  rank: number
  exact: boolean
  steps: RrefStep[]
}

/** «− 3·F1», «+ F1», «− 1/2·F2» a partir del factor f de F_r − f·F_p. */
function rowCombination(f: string, pivotRow: number): string {
  const neg = f.startsWith('-')
  const abs = neg ? f.slice(1) : f
  const coef = abs === '1' ? '' : `${abs}·`
  return `${neg ? '+' : '−'} ${coef}F${pivotRow}`
}

function coefText(t: string): string {
  return t.startsWith('-') ? `(${t})` : t
}

function runRref<T>(F: Field<T>, A: T[][], stopCol: number): Omit<RrefResult, 'exact'> {
  const m = A.length
  const n = A[0]?.length ?? 0
  const M = A.map((r) => [...r])
  const steps: RrefStep[] = []
  const snapshot = (op: string) => steps.push({ op, latex: M.map((r) => r.map((v) => F.latex(v))) })
  const pivots: number[] = []
  let row = 0
  for (let col = 0; col < Math.min(n, stopCol) && row < m; col++) {
    // Pivote parcial: la fila con mayor valor absoluto (estable en coma flotante).
    let best = -1
    for (let r = row; r < m; r++) {
      if (F.isZero(M[r]![col]!)) continue
      if (best < 0 || F.absGreater(M[r]![col]!, M[best]![col]!)) best = r
      if (F === (QF as unknown as Field<T>) && best >= 0) break // exacto: el primero no nulo
    }
    if (best < 0) continue
    if (best !== row) {
      ;[M[row], M[best]] = [M[best]!, M[row]!]
      snapshot(`F${row + 1} ↔ F${best + 1}`)
    }
    const p = M[row]![col]!
    if (!F.isZero(F.sub(p, F.one))) {
      M[row] = M[row]!.map((v) => F.div(v, p))
      snapshot(`F${row + 1} → F${row + 1} ÷ ${coefText(F.text(p))}`)
    }
    for (let r = 0; r < m; r++) {
      if (r === row) continue
      const f = M[r]![col]!
      if (F.isZero(f)) continue
      M[r] = M[r]!.map((v, j) => F.sub(v, F.mul(f, M[row]![j]!)))
      snapshot(`F${r + 1} → F${r + 1} ${rowCombination(F.text(f), row + 1)}`)
    }
    pivots.push(col)
    row++
  }
  return {
    matrix: M.map((r) => r.map((v) => F.num(v))),
    latex: M.map((r) => r.map((v) => F.latex(v))),
    text: M.map((r) => r.map((v) => F.text(v))),
    pivots,
    rank: pivots.length,
    steps,
  }
}

/**
 * Forma escalonada reducida por filas. `stopCol` limita las columnas donde se buscan pivotes
 * (útil para matrices ampliadas [A | b]).
 */
export function rref(A: number[][], stopCol = A[0]?.length ?? 0): RrefResult {
  if (!A.length || !A[0]?.length) throw new Error('Matriz vacía')
  if (A.some((r) => r.length !== A[0]!.length))
    throw new Error('Todas las filas deben tener el mismo tamaño')
  const q = A.map((r) => r.map((v) => Q.from(v)))
  if (q.every((r) => r.every((v) => v !== null))) {
    return { ...runRref(QF, q as Q[][], stopCol), exact: true }
  }
  const scale = Math.max(...A.flat().map(Math.abs))
  return { ...runRref(floatField(scale), A, stopCol), exact: false }
}

export type LinearSolution =
  | { kind: 'unique'; values: number[]; latex: string[]; text: string[]; steps: RrefStep[] }
  | { kind: 'none'; steps: RrefStep[] }
  | {
      kind: 'infinite'
      /** Variables libres (índices). */
      free: number[]
      /** Cada incógnita en función de los parámetros t₁, t₂… (LaTeX y texto). */
      latex: string[]
      text: string[]
      steps: RrefStep[]
    }

/** Resuelve A·x = b (A de m×n). Clasifica: solución única, ninguna o infinitas. */
export function solveLinearSystem(A: number[][], b: number[]): LinearSolution {
  const m = A.length
  const n = A[0]?.length ?? 0
  if (b.length !== m)
    throw new Error('El número de ecuaciones no coincide con los términos independientes')
  const aug = A.map((r, i) => [...r, b[i]!])
  const R = rref(aug, n)
  // Fila [0 … 0 | c≠0] → incompatible.
  for (let i = 0; i < m; i++) {
    const allZero = R.matrix[i]!.slice(0, n).every((v) => v === 0)
    if (allZero && R.matrix[i]![n] !== 0) return { kind: 'none', steps: R.steps }
  }
  if (R.rank === n) {
    const values: number[] = []
    const latex: string[] = []
    const text: string[] = []
    R.pivots.forEach((col, i) => {
      values[col] = R.matrix[i]![n]!
      latex[col] = R.latex[i]![n]!
      text[col] = R.text[i]![n]!
    })
    return { kind: 'unique', values, latex, text, steps: R.steps }
  }
  // Infinitas soluciones: x_pivote = b' − Σ a'·t
  const free = Array.from({ length: n }, (_, j) => j).filter((j) => !R.pivots.includes(j))
  const param = (j: number) => `t_{${free.indexOf(j) + 1}}`
  const paramText = (j: number) => `t${free.indexOf(j) + 1}`
  const latex: string[] = []
  const text: string[] = []
  for (const j of free) {
    latex[j] = param(j)
    text[j] = paramText(j)
  }
  R.pivots.forEach((col, i) => {
    const row = R.matrix[i]!
    let L = R.latex[i]![n] === '0' ? '' : R.latex[i]![n]!
    let T = R.text[i]![n] === '0' ? '' : R.text[i]![n]!
    for (const j of free) {
      const a = row[j]!
      if (a === 0) continue
      const neg = -a
      const absLatex = R.latex[i]![j]!.replace(/^-/, '')
      const absText = R.text[i]![j]!.replace(/^-/, '')
      const coefL = absLatex === '1' ? '' : absLatex
      const coefT = absText === '1' ? '' : `${absText}·`
      const sign = neg < 0 ? '-' : '+'
      L += `${L || sign === '-' ? sign : ''}${coefL}${param(j)}`
      T += `${T || sign === '-' ? ` ${sign === '-' ? '−' : '+'} ` : ''}${coefT}${paramText(j)}`
    }
    latex[col] = L || '0'
    text[col] = (T || '0').trim()
  })
  return { kind: 'infinite', free, latex, text, steps: R.steps }
}
