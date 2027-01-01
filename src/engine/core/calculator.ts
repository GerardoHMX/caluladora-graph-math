/**
 * Calculadora científica: evalúa LaTeX del editor con math.js, guarda variables y «Ans»,
 * aplica el modo angular y ofrece resultado exacto (fracción) ↔ decimal.
 */
import { CONST_PREFIX, constByName, CONSTANTS } from '../tools/constants'
import { all, create, type MathNode, type MathJsInstance } from 'mathjs'
import { derivative, integrate, NumericError, type RealFn } from '../analysis/numeric'
import {
  asRational,
  DIVISION_BY_ZERO,
  ExactError,
  freeLetters,
  fromRational,
  substitute,
  symbol,
  toExact,
  toNumber,
  type Exact,
  type Lookup,
} from './exact'
import { formatExact, formatFactored, symbolText, toExpr } from './exact-format'
import { factorExact } from './exact-poly'
import { primeFactors } from './primes'
import { latexToMath, LatexError } from '../parser/latex'
import { rref } from '../algebra/linear'
import * as D from '../stats/distributions'
import {
  FactorResult,
  formatFraction,
  formatNumber,
  formatValue,
  isFraction,
  isComplex,
  formatComplex,
  formatPolar,
  toFractionApprox,
  type Formatted,
} from './format'

export { primeFactors }

export type AngleMode = 'deg' | 'rad'

export class CalcError extends Error {
  override name = 'CalcError'
}

export interface CalcResult {
  /** LaTeX tal como lo escribió el usuario. */
  input: string
  /** Expresión traducida a math.js. */
  expr: string
  /** Valor bruto devuelto por math.js. */
  value: unknown
  /** Presentación principal (fracción si el resultado es racional «limpio»). */
  display: Formatted
  /** Presentación alternativa para el botón S⇔D (decimal ↔ fracción), si existe. */
  alternate: Formatted | null
  /** Variable asignada (5 → A), si la hubo. */
  assigned: string | null
  /** Forma exacta, si el resultado se muestra con símbolos o raíces. */
  exact: Exact | null
  /** Letras sin valor al calcular; si hay alguna, `value` es null. */
  unset: string[]
}

/** Forma exacta guardada en Ans o en una variable, con su valor (null si le faltan letras). */
interface Stored {
  exact: Exact
  value: unknown
}

interface ExactResult {
  exact: Exact | null
  usesLetters: boolean
  /** Alguna parte se pasó a fracción desde su valor decimal. */
  approximate: boolean
  /** Un divisor es exactamente 0. */
  zeroDivision: boolean
}

const NOT_EXACT: ExactResult = {
  exact: null,
  usesLetters: false,
  approximate: false,
  zeroDivision: false,
}

/** Nombres que el usuario no puede sobrescribir. */
const RESERVED = new Set([
  'pi',
  'e',
  'i',
  'ans',
  'Infinity',
  'NaN',
  'sin',
  'cos',
  'tan',
  'log',
  'sqrt',
  'integral',
  'derivada',
  'derivada2',
  'sumatorio',
  'productorio',
  'factorizar',
])

const MAX_SUM_TERMS = 1_000_000

/** «A = …», como traduce el parser «… → A». */
const ASSIGNMENT = /^([A-Za-z_][A-Za-z0-9_]*) = /

function checkFinite(value: unknown): void {
  if (typeof value !== 'number' || Number.isFinite(value)) return
  throw new CalcError(Number.isNaN(value) ? 'Error matemático' : DIVISION_BY_ZERO)
}

// ---------------------------------------------------------------------------
// Trigonometría con valores exactos en ángulos notables (sin(180°) = 0, no 1.2e-16)
// ---------------------------------------------------------------------------

function mod(a: number, n: number): number {
  return ((a % n) + n) % n
}

function sinDeg(x: number): number {
  const r = mod(x, 360)
  if (r === 0 || r === 180) return 0
  if (r === 90) return 1
  if (r === 270) return -1
  if (r === 30 || r === 150) return 0.5
  if (r === 210 || r === 330) return -0.5
  return Math.sin((x * Math.PI) / 180)
}

function cosDeg(x: number): number {
  return sinDeg(x + 90)
}

function tanDeg(x: number): number {
  const r = mod(x, 180)
  if (r === 90) throw new CalcError('Error matemático: tangente no definida')
  if (r === 0) return 0
  if (r === 45) return 1
  if (r === 135) return -1
  return Math.tan((x * Math.PI) / 180)
}

/** Si x es múltiplo exacto (en doble precisión) de π/6, lo pasa a grados para usar valores exactos. */
function radAsNotableDeg(x: number): number | null {
  const k = x / (Math.PI / 6)
  const r = Math.round(k)
  if (Math.abs(k - r) < 1e-13 * Math.max(1, Math.abs(r))) return r * 30
  return null
}

const sinRad = (x: number) => {
  const d = radAsNotableDeg(x)
  return d === null ? Math.sin(x) : sinDeg(d)
}
const cosRad = (x: number) => {
  const d = radAsNotableDeg(x)
  return d === null ? Math.cos(x) : cosDeg(d)
}
const tanRad = (x: number) => {
  const d = radAsNotableDeg(x)
  return d === null ? Math.tan(x) : tanDeg(d)
}

// ---------------------------------------------------------------------------
// Scope con una variable extra (para Σ, ∫ y d/dx)
// ---------------------------------------------------------------------------

interface MapLike {
  get(key: string): unknown
  set(key: string, value: unknown): unknown
  has(key: string): boolean
  keys(): IterableIterator<string>
}

function withVar(scope: MapLike, name: string, initial: number): MapLike & { value: number } {
  const w = {
    value: initial,
    get: (k: string) => (k === name ? w.value : scope.get(k)),
    set: (k: string, v: unknown) => {
      if (k === name) w.value = v as number
      else scope.set(k, v)
      return w
    },
    has: (k: string) => k === name || scope.has(k),
    keys: () => new Set<string>([...scope.keys(), name]).values(),
  }
  return w
}

function toReal(v: unknown): number {
  if (typeof v === 'number') return v
  if (isFraction(v)) return Number(v.valueOf())
  if (typeof v === 'boolean') return v ? 1 : 0
  if (typeof v === 'object' && v !== null && (v as { isComplex?: boolean }).isComplex) {
    const c = v as { re: number; im: number }
    return Math.abs(c.im) < 1e-12 ? c.re : NaN
  }
  return NaN
}

// ---------------------------------------------------------------------------
// Mensajes de error en español
// ---------------------------------------------------------------------------

export function spanishError(err: unknown): string {
  if (
    err instanceof LatexError ||
    err instanceof CalcError ||
    err instanceof NumericError ||
    err instanceof ExactError
  )
    return err.message
  const msg = err instanceof Error ? err.message : String(err)
  let m = /Undefined symbol (\S+)/.exec(msg)
  if (m) return `Variable sin valor: ${m[1]}`
  m = /Undefined function (\S+)/.exec(msg)
  if (m) return `Función desconocida: ${m[1]}`
  if (/Too few arguments|Too many arguments/.test(msg)) return 'Número de argumentos incorrecto'
  if (/Unexpected|SyntaxError|Parenthesis|Value expected/.test(msg)) return 'Error de sintaxis'
  if (/Factorial|gamma/i.test(msg) || /non-negative integer|must be an integer/i.test(msg))
    return 'Error matemático: se requiere un entero no negativo'
  if (/Dimension mismatch/.test(msg)) return 'Error de dimensiones'
  if (err instanceof Error && err.name === 'DistError') return err.message
  return 'Error matemático'
}

// ---------------------------------------------------------------------------
// Calculadora
// ---------------------------------------------------------------------------

export class Calculator {
  angle: AngleMode = 'deg'
  ans: unknown = 0
  readonly vars = new Map<string, unknown>()
  /** Formas exactas de las variables; `vars` solo tiene valores (véase `storedVar`). */
  private readonly exactVars = new Map<string, Stored>()
  private exactAns: Stored | null = null
  private readonly math: MathJsInstance
  private readonly fracMath: MathJsInstance

  constructor(opts: { angle?: AngleMode } = {}) {
    if (opts.angle) this.angle = opts.angle
    this.math = create(all!, {})
    this.fracMath = create(all!, { number: 'Fraction' })
    this.installFunctions(this.math)
  }

  /** Funciones propias: Σ, Π, ∫, d/dx, factorización. */
  private installFunctions(math: MathJsInstance): void {
    const compileReal = (node: MathNode, scope: MapLike, variable: string): RealFn => {
      const code = node.compile()
      const local = withVar(scope, variable, 0)
      return (t: number) => {
        local.value = t
        return toReal(code.evaluate(local as unknown as Map<string, unknown>))
      }
    }
    const evalNum = (node: MathNode, scope: MapLike): number =>
      toReal(node.compile().evaluate(scope as unknown as Map<string, unknown>))
    const symbolName = (node: MathNode): string => {
      if (node.type !== 'SymbolNode') throw new CalcError('Variable no válida')
      return (node as unknown as { name: string }).name
    }

    const bigOp = (kind: 'sum' | 'prod') => {
      const fn = (args: MathNode[], _math: unknown, scope: MapLike): number => {
        if (args.length !== 4) throw new CalcError('Σ/Π necesita: expresión, variable, inicio, fin')
        const v = symbolName(args[1]!)
        const from = evalNum(args[2]!, scope)
        const to = evalNum(args[3]!, scope)
        if (!Number.isInteger(from) || !Number.isInteger(to)) {
          throw new CalcError('Los límites de Σ/Π deben ser enteros')
        }
        if (to - from > MAX_SUM_TERMS) throw new CalcError('Demasiados términos (máximo 1 000 000)')
        const f = compileReal(args[0]!, scope, v)
        let acc = kind === 'sum' ? 0 : 1
        for (let k = from; k <= to; k++) acc = kind === 'sum' ? acc + f(k) : acc * f(k)
        return acc
      }
      ;(fn as unknown as { rawArgs: boolean }).rawArgs = true
      return fn
    }

    const integralFn = (args: MathNode[], _math: unknown, scope: MapLike): number => {
      if (args.length !== 4) throw new CalcError('∫ necesita: función, variable, a, b')
      const v = symbolName(args[1]!)
      const f = compileReal(args[0]!, scope, v)
      return integrate(f, evalNum(args[2]!, scope), evalNum(args[3]!, scope))
    }
    ;(integralFn as unknown as { rawArgs: boolean }).rawArgs = true

    const derivFn = (order: 1 | 2) => {
      const fn = (args: MathNode[], _math: unknown, scope: MapLike): number => {
        if (args.length !== 3) throw new CalcError('d/dx necesita: función, variable, punto')
        const v = symbolName(args[1]!)
        const f = compileReal(args[0]!, scope, v)
        return derivative(f, evalNum(args[2]!, scope), order)
      }
      ;(fn as unknown as { rawArgs: boolean }).rawArgs = true
      return fn
    }

    const factorizar = (n: unknown): FactorResult => {
      const x = toReal(n)
      if (!Number.isInteger(x) || x === 0)
        throw new CalcError('Factorizar requiere un entero distinto de 0')
      if (Math.abs(x) > 1e15) throw new CalcError('Número demasiado grande para factorizar')
      return new FactorResult(x, primeFactors(Math.abs(x)))
    }

    math.import(
      {
        sumatorio: bigOp('sum'),
        productorio: bigOp('prod'),
        integral: integralFn,
        derivada: derivFn(1),
        derivada2: derivFn(2),
        factorizar,
        // Distribuciones (estilo calculadora): «cd» = probabilidad acumulada entre a y b.
        normpdf: (x: number, mu = 0, sigma = 1) => D.normalPdf(x, mu, sigma),
        normcd: (a: number, b: number, mu = 0, sigma = 1) =>
          D.normalCdf(b, mu, sigma) - D.normalCdf(a, mu, sigma),
        invnorm: (p: number, mu = 0, sigma = 1) => D.normalInv(p, mu, sigma),
        binompdf: (k: number, n: number, p: number) => D.binomialPmf(k, n, p),
        binomcd: (k: number, n: number, p: number) => D.binomialCdf(k, n, p),
        poissonpdf: (k: number, l: number) => D.poissonPmf(k, l),
        poissoncd: (k: number, l: number) => D.poissonCdf(k, l),
        tcd: (a: number, b: number, df: number) => D.tCdf(b, df) - D.tCdf(a, df),
        invt: (p: number, df: number) => D.tInv(p, df),
        chicd: (a: number, b: number, df: number) => D.chi2Cdf(b, df) - D.chi2Cdf(a, df),
        fcd: (a: number, b: number, d1: number, d2: number) =>
          D.fCdf(b, d1, d2) - D.fCdf(a, d1, d2),
        escalonada: (m: unknown) => {
          const arr = toNumberMatrix(m)
          return rref(arr).matrix
        },
        unitario: (v: unknown) => {
          const n = math.norm(v as number[]) as number
          if (n === 0) throw new CalcError('El vector nulo no tiene vector unitario')
          return math.divide(v as number[], n)
        },
      },
      { override: true },
    )
  }

  /** Funciones que dependen del modo angular; se inyectan en el scope de cada evaluación. */
  private angleScope(): Record<string, (x: unknown, y?: unknown) => unknown> {
    const m = this.math
    const deg = this.angle === 'deg'
    const wrap =
      (numFn: (x: number) => number, fallback: (x: unknown) => unknown) =>
      (x: unknown): unknown =>
        typeof x === 'number' ? numFn(x) : fallback(x)
    const toDeg = (r: number) => (r * 180) / Math.PI
    const inv = (fn: (x: number) => number, name: 'asin' | 'acos' | 'atan') =>
      wrap(
        (x) => {
          const r = fn(x)
          if (Number.isNaN(r)) throw new CalcError(`Error matemático: ${name} fuera de dominio`)
          return deg ? toDeg(r) : r
        },
        (x) => (m[name] as (v: unknown) => unknown)(x),
      )
    return {
      sin: wrap(deg ? sinDeg : sinRad, (x) => m.sin(x as number)),
      cos: wrap(deg ? cosDeg : cosRad, (x) => m.cos(x as number)),
      tan: wrap(deg ? tanDeg : tanRad, (x) => m.tan(x as number)),
      cot: wrap(
        (x) => 1 / (deg ? tanDeg(x) : tanRad(x)),
        (x) => m.cot(x as number),
      ),
      sec: wrap(
        (x) => 1 / (deg ? cosDeg(x) : cosRad(x)),
        (x) => m.sec(x as number),
      ),
      csc: wrap(
        (x) => 1 / (deg ? sinDeg(x) : sinRad(x)),
        (x) => m.csc(x as number),
      ),
      asin: inv(Math.asin, 'asin'),
      acos: inv(Math.acos, 'acos'),
      atan: inv(Math.atan, 'atan'),
      // Argumento de un complejo y ángulo entre vectores, en el modo angular.
      arg: (z: unknown) => {
        const r = m.arg(z as number) as number
        return deg ? toDeg(r) : r
      },
      angulo: (u: unknown, v?: unknown) => {
        if (v === undefined) throw new CalcError('ángulo necesita dos vectores')
        const nu = m.norm(u as number[]) as number
        const nv = m.norm(v as number[]) as number
        if (nu === 0 || nv === 0)
          throw new CalcError('El ángulo no está definido con un vector nulo')
        const c = Math.max(
          -1,
          Math.min(1, (m.dot(u as number[], v as number[]) as number) / (nu * nv)),
        )
        const r = Math.acos(c)
        return deg ? toDeg(r) : r
      },
      polar: (r: unknown, theta?: unknown) => {
        if (typeof r !== 'number' || typeof theta !== 'number')
          throw new CalcError('Forma polar: r∠θ con números reales')
        const re = r * (deg ? cosDeg(theta) : cosRad(theta))
        const im = r * (deg ? sinDeg(theta) : sinRad(theta))
        return m.complex(re, im)
      },
    }
  }

  private buildScope(extra?: Record<string, unknown>): Map<string, unknown> {
    const scope = new Map<string, unknown>(this.vars)
    if (this.ans !== null) scope.set('ans', this.ans)
    for (const c of CONSTANTS) scope.set(CONST_PREFIX + c.id, c.value)
    for (const [k, v] of Object.entries(this.angleScope())) scope.set(k, v)
    if (extra) for (const [k, v] of Object.entries(extra)) scope.set(k, v)
    return scope
  }

  /** Traduce LaTeX a math.js con el modo angular actual. */
  translate(latex: string): string {
    return latexToMath(latex, { angle: this.angle })
  }

  /** Mensaje en español; si a Ans le falta el valor de una letra, nombra la letra. */
  private explain(err: unknown): string {
    const msg = spanishError(err)
    const letter = this.exactAns && this.missingIn(this.exactAns.exact)[0]
    return letter && msg === 'Variable sin valor: ans' ? `Variable sin valor: ${letter}` : msg
  }

  // ---------------------------------------------------------------- símbolos

  /** Forma exacta vigente de una variable: no cuenta si otra vista cambió su valor. */
  private storedVar(name: string): Stored | null {
    const s = this.exactVars.get(name)
    if (!s) return null
    return s.value === null
      ? this.vars.has(name)
        ? null
        : s
      : this.vars.get(name) === s.value
        ? s
        : null
  }

  /** ¿La variable tiene un número o una expresión guardada? */
  hasVar(name: string): boolean {
    return this.vars.has(name) || this.storedVar(name) !== null
  }

  /** Busca nombres en las variables y constantes; anota en `free` las letras sin valor. */
  private exactLookup(free: Set<string>): Lookup {
    const constant = new Set(['pi', 'e'])
    const reserved = this.angleScope()
    const lookup: Lookup = (name) => {
      const stored = name === 'ans' ? this.exactAns : this.storedVar(name)
      if (stored) return substitute(stored.exact, lookup)
      if (name === 'ans' || this.vars.has(name)) {
        const v = name === 'ans' ? this.ans : this.vars.get(name)
        const f = typeof v === 'number' ? toFractionApprox(v, 1_000_000) : null
        return f && Number.isSafeInteger(f[0]) ? fromRational(f[0], f[1]) : null
      }
      if (constant.has(name) || constByName(name)) return symbol(name)
      if (name === 'phi') return symbol(`${CONST_PREFIX}phi`)
      // «i», «E», «gamma»… ya significan algo en math.js. Las matrices no conmutan.
      if (name in this.math || name in reserved || /^Mat[A-F]$/.test(name)) return null
      free.add(name)
      return 'free'
    }
    return lookup
  }

  /** Forma exacta de una expresión y letras sin valor que usa. */
  private exactOf(node: MathNode | null): ExactResult {
    if (!node) return NOT_EXACT
    const free = new Set<string>()
    const lookup = this.exactLookup(free)
    let approximate = false
    const numeric = (node: MathNode): number | null => {
      approximate = true
      try {
        const v: unknown = node
          .compile()
          .evaluate(this.buildScope() as unknown as Map<string, unknown>)
        return typeof v === 'number' ? v : null
      } catch {
        return null
      }
    }
    try {
      const exact = toExact(node, { lookup, angle: this.angle, numeric })
      return { exact, usesLetters: free.size > 0, approximate, zeroDivision: false }
    } catch (err) {
      if (!(err instanceof ExactError)) throw err
      // Sin letras aún queda el cálculo con decimales.
      if (!this.symbols(node.toString()).some((s) => this.missingName(s).length)) {
        return { ...NOT_EXACT, zeroDivision: err.message === DIVISION_BY_ZERO }
      }
      throw new CalcError(err.message)
    }
  }

  /** Letras sin valor de las que depende un nombre. */
  private missingName(name: string): string[] {
    const stored = this.storedVar(name)
    if (stored) return this.missingIn(stored.exact)
    return this.vars.has(name) || name in this.math ? [] : [name]
  }

  private missingIn(x: Exact): string[] {
    return [...new Set(freeLetters(x).flatMap((l) => this.missingName(l)))].sort()
  }

  /**
   * Valor de una forma exacta con las variables actuales; undefined si falta alguna letra.
   * Lanza CalcError si no se puede calcular.
   */
  private valueOf(x: Exact): unknown {
    if (this.missingIn(x).length) return undefined
    const scope = new Map<string, unknown>()
    for (const c of CONSTANTS) scope.set(CONST_PREFIX + c.id, c.value)
    for (const l of freeLetters(x)) {
      const stored = this.storedVar(l)
      const v = stored ? this.valueOf(stored.exact) : this.vars.get(l)
      // La forma exacta ordena los factores, y el producto de matrices no es conmutativo.
      if (typeof v !== 'number' && !isComplex(v))
        throw new CalcError(`${symbolText(l).text} es una matriz: vuelve a escribir la operación`)
      scope.set(l, v)
    }
    try {
      return this.math.evaluate(toExpr(x), scope)
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
  }

  /** Valores de Ans y de las variables con letras que usa la expresión, si ya se conocen. */
  private resolvedScope(expr: string): Record<string, unknown> {
    const out: Record<string, unknown> = {}
    const add = (name: string, stored: Stored | null) => {
      const v = stored?.value === null ? this.valueOf(stored.exact) : undefined
      if (v !== undefined) out[name] = v
    }
    for (const name of this.symbols(expr)) add(name, this.storedVar(name))
    if (/\bans\b/.test(expr)) add('ans', this.exactAns)
    return out
  }

  /** Letras de un resultado que siguen sin valor, como se muestran (θ, x_1). */
  missing(r: CalcResult): string[] {
    return r.exact ? this.missingIn(r.exact).map((l) => symbolText(l).text) : []
  }

  /** Valor de un resultado con letras, con los valores que tienen ahora. */
  resolve(r: CalcResult): { value: unknown; formatted: Formatted } {
    const missing = this.missing(r)
    if (missing.length === 1)
      throw new CalcError(`${missing[0]} no tiene valor: guárdalo con 4 → ${missing[0]}`)
    if (missing.length)
      throw new CalcError(
        `${missing.join(', ')} no tienen valor: guárdalos, por ejemplo con 4 → ${missing[0]}`,
      )
    const value = r.exact ? this.valueOf(r.exact) : r.value
    checkFinite(value)
    return { value, formatted: formatValue(value) }
  }

  // ---------------------------------------------------------------- evaluar

  /**
   * Evalúa una entrada de la calculadora. Actualiza Ans y variables. Lanza CalcError en español.
   * Con `symbolic`, el resultado conserva constantes, raíces y letras sin valor.
   */
  evaluate(latex: string, opts: { symbolic?: boolean } = {}): CalcResult {
    let expr: string
    try {
      expr = this.translate(latex)
    } catch (err) {
      throw new CalcError(this.explain(err))
    }

    let assigned: string | null = null
    const assign = ASSIGNMENT.exec(expr)
    if (assign) {
      assigned = assign[1]!
      if (RESERVED.has(assigned) || constByName(assigned))
        throw new CalcError(`No se puede asignar a «${assigned}»`)
    }

    let toRun = expr
    const body = opts.symbolic ? this.parseBody(expr) : null
    const polynomial = body && this.factorArgument(body)
    if (polynomial) {
      const { exact: x, usesLetters: letters } = this.exactOf(polynomial)
      if (x && (letters || !asRational(x))) {
        const n = asRational(x)
        const factored = n ? null : factorExact(x)
        if (factored) return this.finishLetters(latex, expr, x, assigned, formatFactored(factored))
        if (!n) throw new CalcError('Factorizar requiere un entero o un polinomio')
        // Las letras se cancelaron y queda un número: k − k + 6.
        toRun = `${assigned ? `${assigned} = ` : ''}factorizar(${n.n}/${n.d})`
      }
    }
    const { exact, usesLetters, approximate, zeroDivision } = this.exactOf(body)
    if (exact && usesLetters) return this.finishLetters(latex, expr, exact, assigned)

    const resolved = opts.symbolic ? this.resolvedScope(expr.replace(ASSIGNMENT, '')) : {}
    const scope = this.buildScope(resolved)
    let value: unknown
    try {
      value = this.math.evaluate(toRun, scope)
    } catch (err) {
      // A = 2k: si falta k, el error nombra k. (math.js tomaría A por amperios.)
      const letter = this.symbols(expr).flatMap((s) =>
        opts.symbolic && this.storedVar(s) ? this.missingName(s) : [],
      )[0]
      throw new CalcError(letter ? `Variable sin valor: ${letter}` : this.explain(err))
    }
    checkFinite(value)
    if (value === undefined) throw new CalcError('Expresión vacía')
    // El redondeo puede esconder un divisor que es exactamente 0: 1/(√3·√3 − 3).
    if (zeroDivision) throw new CalcError(DIVISION_BY_ZERO)

    let shown = this.present(expr, value, scope)
    let kept: Exact | null = null
    let symbolic = false
    if (exact && typeof value === 'number' && (!approximate || this.agrees(exact, value))) {
      const r = asRational(exact)
      if (!r) {
        kept = exact
        const display = formatExact(exact)
        if (display) {
          symbolic = true
          shown = { display, alternate: formatNumber(value) }
        }
      } else if (
        /\b(sqrt|nthRoot|sin|cos|tan|cot|sec|csc|pi|e|phi|cte_\w+)\b/.test(expr) ||
        this.usesExact(expr)
      ) {
        // √2·√2 es 2, no 2.0000000000000004.
        const simple = this.presentRational(exact)
        if (simple) {
          value = toNumber(r)
          shown = simple
          if (assigned) scope.set(assigned, value)
        }
      }
    }

    // Persistir variables asignadas (incluye asignaciones anidadas).
    for (const [k, v] of scope) {
      if (k === 'ans' || k in this.angleScope() || constByName(k)) continue
      if (k in resolved && k !== assigned) continue
      if (this.vars.get(k) !== v) this.vars.set(k, v)
    }
    if (assigned) {
      if (kept) this.exactVars.set(assigned, { exact: kept, value })
      else this.exactVars.delete(assigned)
    }
    this.ans = value
    this.exactAns = kept && { exact: kept, value }
    return {
      input: latex,
      expr,
      value,
      ...shown,
      assigned,
      exact: symbolic ? kept : null,
      unset: [],
    }
  }

  /** Árbol de la expresión sin la asignación; null si tiene errores (los da el cálculo). */
  private parseBody(expr: string): MathNode | null {
    try {
      let node = this.math.parse(expr.replace(ASSIGNMENT, ''))
      while (node.type === 'ParenthesisNode')
        node = (node as unknown as { content: MathNode }).content
      return node
    } catch {
      return null
    }
  }

  /** Argumento de «factorizar(…)», si es lo único que hay en la expresión. */
  private factorArgument(node: MathNode): MathNode | null {
    const { type, fn, args } = node as unknown as {
      type: string
      fn?: { name?: string }
      args?: MathNode[]
    }
    return type === 'FunctionNode' && fn?.name === 'factorizar' && args?.length === 1
      ? args[0]!
      : null
  }

  /** ¿La expresión usa Ans o una variable con forma exacta? */
  private usesExact(expr: string): boolean {
    if (this.exactAns && /\bans\b/.test(expr)) return true
    return this.symbols(expr).some((s) => this.storedVar(s) !== null)
  }

  /** ¿Vale lo mismo que el cálculo? Solo hace falta si alguna parte se obtuvo con decimales. */
  private agrees(x: Exact, value: number): boolean {
    const v = toReal(this.valueOf(x))
    return Math.abs(v - value) <= 1e-9 * Math.max(Math.abs(v), Math.abs(value), 1e-300)
  }

  /** Fracción o entero legible; null si es demasiado largo. */
  private presentRational(x: Exact): { display: Formatted; alternate: Formatted | null } | null {
    const r = asRational(x)
    const display = r && formatExact(x)
    if (!display) return null
    return r.d === 1n
      ? { display: formatNumber(Number(r.n)), alternate: null }
      : { display, alternate: formatNumber(toNumber(r)) }
  }

  /** Resultado de una expresión con letras sin valor: 5k, k + 1… */
  private finishLetters(
    input: string,
    expr: string,
    exact: Exact,
    assigned: string | null,
    display = formatExact(exact),
  ): CalcResult {
    const unset = freeLetters(exact)
    if (assigned && unset.includes(assigned)) throw new CalcError(`Variable sin valor: ${assigned}`)
    let value: unknown = null
    let shown: { display: Formatted; alternate: Formatted | null }
    if (unset.length) {
      if (!display) throw new CalcError('Expresión demasiado larga')
      shown = { display, alternate: null }
    } else {
      // Las letras se cancelaron: k − k, k/k.
      value = this.valueOf(exact)
      checkFinite(value)
      const decimal = formatValue(value)
      shown = this.presentRational(exact) ?? {
        display: display ?? decimal,
        alternate: display && decimal,
      }
    }
    const stored = asRational(exact) ? null : { exact, value }
    if (assigned) {
      if (unset.length) this.vars.delete(assigned)
      else this.vars.set(assigned, value)
      if (stored) this.exactVars.set(assigned, stored)
      else this.exactVars.delete(assigned)
    }
    this.ans = value
    this.exactAns = stored
    return { input, expr, value, ...shown, assigned, exact: stored && display && exact, unset }
  }

  /** Elige la presentación: fracción exacta si el cálculo es racional, si no decimal. */
  private present(
    expr: string,
    value: unknown,
    scope: Map<string, unknown>,
  ): { display: Formatted; alternate: Formatted | null } {
    if (isComplex(value)) {
      const rect = formatComplex(value)
      if (Math.abs(value.im) < 1e-14 * Math.max(1, Math.abs(value.re)))
        return { display: rect, alternate: null }
      return { display: rect, alternate: formatPolar(value, this.angle) }
    }
    if (typeof value !== 'number') return { display: formatValue(value), alternate: null }
    const decimal = formatNumber(value)
    if (Number.isInteger(value)) return { display: decimal, alternate: null }

    // 1) Cálculo exacto con fracciones (solo si la expresión es puramente racional).
    const exact = this.exactFraction(expr, scope)
    if (exact) {
      const frac = formatFraction(exact)
      return { display: frac, alternate: decimal }
    }
    // 2) Fracción aproximada: se ofrece como alternativa, no como principal.
    const approx = toFractionApprox(value, 10_000)
    if (approx && approx[1] !== 1) {
      const [p, q] = approx
      const sign = p < 0 ? '-' : ''
      return {
        display: decimal,
        alternate: {
          latex: `${sign}\\frac{${Math.abs(p)}}{${q}}`,
          text: `${sign}${Math.abs(p)}/${q}`,
        },
      }
    }
    return { display: decimal, alternate: null }
  }

  private exactFraction(expr: string, scope: Map<string, unknown>) {
    // Solo operaciones racionales: números, + - * / ^ entero, paréntesis, variables y ans.
    const body = expr.replace(ASSIGNMENT, '')
    if (!/^[0-9.+\-*/^() A-Za-z_]+$/.test(body)) return null
    const symbols = body.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []
    const fscope = new Map<string, unknown>()
    for (const s of symbols) {
      const v = scope.get(s)
      if (typeof v !== 'number') return null
      const fr = toFractionApprox(v, 1_000_000)
      if (!fr) return null
      fscope.set(s, this.fracMath.fraction(fr[0], fr[1]))
    }
    try {
      const r = this.fracMath.evaluate(body, fscope)
      // Como en las calculadoras: fracción solo si es «legible».
      if (isFraction(r) && String(r.d) !== '1' && r.d <= 1_000_000n && r.n <= 10_000_000_000n)
        return r
    } catch {
      /* no racional */
    }
    return null
  }

  /** Vuelve a dar formato a un resultado ya calculado (al cambiar los decimales en Ajustes). */
  reformat(r: CalcResult): CalcResult {
    if (r.exact)
      return {
        ...r,
        // Los factores son enteros: no dependen de los decimales.
        display: r.expr.includes('factorizar(') ? r.display : (formatExact(r.exact) ?? r.display),
        alternate: typeof r.value === 'number' ? formatNumber(r.value) : null,
      }
    if (isComplex(r.value))
      return {
        ...r,
        display: formatComplex(r.value),
        alternate:
          r.alternate && formatPolar(r.value, r.alternate.text.includes('°') ? 'deg' : 'rad'),
      }
    if (typeof r.value !== 'number') return { ...r, display: formatValue(r.value) }
    const decimal = formatNumber(r.value)
    return r.display.latex.includes('\\frac')
      ? { ...r, alternate: decimal }
      : { ...r, display: decimal }
  }

  /** Evalúa y da formato sin modificar Ans ni las variables (matrices, complejos, números). */
  evaluateValue(latex: string): Formatted {
    let expr: string
    try {
      expr = this.translate(latex)
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    let v: unknown
    try {
      v = this.math.evaluate(expr, this.buildScope())
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    if (typeof v === 'number' && !Number.isFinite(v)) throw new CalcError('Error matemático')
    return this.present(expr, v, this.buildScope()).display
  }

  /** Evalúa una expresión numérica sin modificar Ans ni las variables (campos auxiliares). */
  evaluateNumber(latex: string): number {
    let expr: string
    try {
      expr = this.translate(latex)
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    if (/^[A-Za-z_][A-Za-z0-9_]* = /.test(expr)) throw new CalcError('Aquí solo se admite un valor')
    let v: unknown
    try {
      v = this.math.evaluate(expr, this.buildScope())
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    const n = toReal(v)
    if (!Number.isFinite(n)) throw new CalcError('El valor debe ser un número real')
    return n
  }

  /**
   * Compila el lado derecho de y = f(x) como función real. Valores no reales → NaN.
   * Lanza CalcError si la expresión no es válida o usa variables sin valor.
   */
  compileFunction(latex: string, variable = 'x'): RealFn {
    let expr: string
    try {
      expr = this.translate(latex.replace(/^\s*[yY]\s*=/, ''))
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    if (expr.includes('=')) throw new CalcError('Escribe solo la expresión de y (sin «=»)')
    let code
    try {
      code = this.math.compile(expr)
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    const scope = this.buildScope()
    const local = withVar(scope as unknown as MapLike, variable, 0)
    const f: RealFn = (t: number) => {
      local.value = t
      try {
        return toReal(code.evaluate(local as unknown as Map<string, unknown>))
      } catch (err) {
        if (err instanceof Error && /Undefined (symbol|function)/.test(err.message)) throw err
        return NaN
      }
    }
    // Validación: detectar variables o funciones sin definir.
    try {
      for (const t of [0.5, 1.3, -2.7]) f(t)
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    return (t: number) => {
      try {
        return f(t)
      } catch {
        return NaN
      }
    }
  }

  /**
   * Compila una expresión math.js (ya traducida) como función real de `variable`.
   * `extra` fija otras variables (p. ej. los datos conocidos del solver).
   */
  compileExpression(expr: string, variable: string, extra: Record<string, number> = {}): RealFn {
    let code
    try {
      code = this.math.compile(expr)
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    const scope = this.buildScope(extra)
    const local = withVar(scope as unknown as MapLike, variable, 0)
    const f: RealFn = (t: number) => {
      local.value = t
      return toReal(code.evaluate(local as unknown as Map<string, unknown>))
    }
    try {
      for (const t of [0.5, 1.3, -2.7]) {
        try {
          f(t)
        } catch (err) {
          if (err instanceof Error && /Undefined (symbol|function)/.test(err.message)) throw err
        }
      }
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    return (t: number) => {
      try {
        return f(t)
      } catch {
        return NaN
      }
    }
  }

  /** Compila una expresión con varias variables que cambian en cada evaluación. */
  compileWith(expr: string): (vars: Record<string, number>) => number {
    let code
    try {
      code = this.math.compile(expr)
    } catch (err) {
      throw new CalcError(this.explain(err))
    }
    const base = this.buildScope()
    return (vars) => {
      const local = new Map(base)
      for (const [k, v] of Object.entries(vars)) local.set(k, v)
      try {
        return toReal(code.evaluate(local))
      } catch (err) {
        throw new CalcError(this.explain(err))
      }
    }
  }

  /**
   * Coeficientes (orden ascendente) si la expresión es un polinomio en `variable` con
   * coeficientes numéricos; null en otro caso. Las variables guardadas se sustituyen.
   */
  polynomialCoefficients(expr: string, variable: string): number[] | null {
    const known: Record<string, number> = {}
    for (const [k, v] of this.vars) if (typeof v === 'number' && k !== variable) known[k] = v
    try {
      const r = this.math.rationalize(expr, known, true) as unknown as {
        coefficients: unknown[]
        variables: string[]
      }
      if (r.variables.length > 1 || (r.variables.length === 1 && r.variables[0] !== variable))
        return null
      const coefs = r.coefficients.map((c) => toReal(c))
      if (coefs.some((c) => !Number.isFinite(c))) return null
      return coefs.length ? coefs : null
    } catch {
      return null
    }
  }

  /** Variables (símbolos) que aparecen en una expresión, sin constantes ni funciones. */
  symbols(expr: string): string[] {
    const out = new Set<string>()
    try {
      this.math.parse(expr).traverse((node, _path, parent) => {
        if (node.type !== 'SymbolNode') return
        const name = (node as unknown as { name: string }).name
        const isFnName =
          parent?.type === 'FunctionNode' && (parent as unknown as { fn: unknown }).fn === node
        if (isFnName || ['pi', 'e', 'i', 'Infinity', 'ans'].includes(name) || constByName(name))
          return
        out.add(name)
      })
    } catch {
      /* expresión no válida: sin símbolos */
    }
    return [...out]
  }

  reset(): void {
    this.vars.clear()
    this.exactVars.clear()
    this.ans = 0
    this.exactAns = null
  }
}

/** Convierte un valor de math.js (matriz o arreglo) a number[][]. */
function toNumberMatrix(m: unknown): number[][] {
  const arr = (
    typeof (m as { toArray?: () => unknown }).toArray === 'function'
      ? (m as { toArray: () => unknown }).toArray()
      : m
  ) as unknown[]
  if (!Array.isArray(arr) || !arr.length) throw new CalcError('Se esperaba una matriz')
  const rows = (Array.isArray(arr[0]) ? arr : [arr]) as unknown[][]
  return rows.map((r) =>
    r.map((v) => {
      const n = toReal(v)
      if (!Number.isFinite(n)) throw new CalcError('La matriz debe tener números reales')
      return n
    }),
  )
}
