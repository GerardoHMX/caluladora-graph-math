/**
 * Resultados exactos con símbolos: sumas de términos «coeficiente × raíces × símbolos», con
 * numerador y denominador. Trabaja con enteros grandes, sin coma flotante, y siempre deja la
 * misma forma para el mismo valor (5π/6, 3√2, 2k + 1…).
 */
import type { MathNode } from 'mathjs'
import { CONST_PREFIX, constByName } from '../tools/constants'
import { cancel } from './exact-poly'
import {
  DIVISION_BY_ZERO,
  ExactError,
  MAX_EXPONENT,
  MAX_BITS,
  tooLong,
  abs,
  gcd,
  rat,
  ZERO,
  ONE,
  radd,
  rmul,
  rdiv,
  rneg,
  rfloor,
  bits,
  toNumber,
  rpow,
  parseDecimal,
  baseKey,
  num,
  term,
  tmul,
  scale,
  collect,
  mulTerms,
  isLetter,
  type Rat,
  type Base,
  type Factor,
  type Term,
  type Exact,
} from './exact-terms'
import { toFractionApprox } from './format'
import { primeFactors } from './primes'

export * from './exact-terms'

/** Valor exacto de un nombre, «letra sin valor» o null si no tiene forma exacta. */
export type Lookup = (name: string) => Exact | 'free' | null

export interface ExactEnv {
  lookup: Lookup
  angle: 'deg' | 'rad'
  /** Valor de un nodo no admitido (3!, 20 %, ln 1); null si no se puede evaluar. */
  numeric(node: MathNode): number | null
}

const MAX_RADICAND = 10n ** 12n
/** Denominador máximo para dar por exacto un valor calculado con decimales. */
const MAX_NUMERIC_DEN = 1000

// ---------------------------------------------------------------- normalización

const PHI = `${CONST_PREFIX}phi`

/** φⁿ = F(n)·φ + F(n−1), también con n negativo. */
function phiPower(n: bigint): Term[] {
  let [a, b] = [0n, 1n] // F(0), F(1)
  for (let i = 0n; i < abs(n); i++) [a, b] = [b, a + b]
  // Aquí a = F(|n|), b = F(|n|+1).
  let [fn, fprev] = [a, b - a]
  if (n < 0n) {
    const sign = n % 2n === 0n ? -1n : 1n
    fn = sign * a // F(−m) = (−1)^(m+1)·F(m)
    fprev = -sign * b // F(−m−1)
  }
  return [term(rat(fn), [{ base: { kind: 'sym', name: PHI }, exp: ONE }]), num(rat(fprev))]
}

const baseFactor = (base: Base, exp: Rat): Factor[] => (exp.n ? [{ base, exp }] : [])

/** Parte de un factor que hay que desarrollar y lo que queda de él; null si ya está reducido. */
function reduce(f: Factor): { out: Exact; rest: Factor[] } | null {
  const { base } = f
  const whole = rfloor(f.exp)
  const frac = rat(f.exp.n - whole * f.exp.d, f.exp.d)
  if (base.kind === 'sym' && base.name === PHI && whole !== 0n && whole !== 1n)
    return { out: make(phiPower(whole), [num(ONE)]), rest: baseFactor(base, frac) }
  // (√x)² = x
  if (base.kind === 'root' && whole !== 0n)
    return { out: powInt(base.of, whole), rest: baseFactor(base, frac) }
  // |x|² = x²
  if (base.kind === 'abs' && whole !== 0n && whole !== 1n) {
    const odd = whole % 2n === 0n ? ZERO : ONE
    return { out: powInt(base.of, whole - odd.n), rest: baseFactor(base, radd(frac, odd)) }
  }
  return null
}

/** Desarrolla φ², (√x)² y |x|²; null si no hay nada que desarrollar. */
function settle(ts: Term[]): Exact | null {
  if (!ts.some((t) => t.factors.some(reduce))) return null
  let sum = fromRat(ZERO)
  for (const t of ts) {
    let product = fromRat(t.coef)
    const rest: Factor[] = []
    for (const f of t.factors) {
      const r = reduce(f)
      if (!r) rest.push(f)
      else {
        rest.push(...r.rest)
        product = mul(product, r.out)
      }
    }
    sum = add(sum, mul(product, make([term(ONE, rest)], [num(ONE)])))
  }
  return sum
}

const invert = (t: Term): Term =>
  term(
    rdiv(ONE, t.coef),
    t.factors.map((f) => ({ base: f.base, exp: rneg(f.exp) })),
  )

/** Factor común de todos los términos (con exponente entero si es negativo). */
function commonFactors(ts: Term[]): Factor[] {
  const bases = new Map<string, Base>()
  for (const t of ts)
    for (const f of t.factors) if (f.base.kind !== 'prime') bases.set(baseKey(f.base), f.base)
  const out: Factor[] = []
  for (const [k, base] of bases) {
    let min: Rat | null = null
    for (const t of ts) {
      const e = t.factors.find((f) => baseKey(f.base) === k)?.exp ?? ZERO
      if (min === null || e.n * min.d < min.n * e.d) min = e
    }
    if (min!.n < 0n) min = rat(rfloor(min!))
    if (min!.n !== 0n) out.push({ base, exp: min! })
  }
  return out
}

/** Forma normal de un cociente. */
export function make(top: Term[], bottom: Term[]): Exact {
  let n = collect(top)
  let d = collect(bottom)
  if (!d.length) throw new ExactError(DIVISION_BY_ZERO)
  if (!n.length) return { num: [], den: [num(ONE)] }
  // Un denominador de un solo término se pasa arriba: así se racionaliza (1/√2 = √2/2).
  if (d.length === 1) {
    const inv = invert(d[0]!)
    n = collect(n.map((t) => tmul(t, inv)))
    d = [num(ONE)]
  }
  const [sn, sd] = [settle(n), settle(d)]
  if (sn || sd) return div(sn ?? make(n, [num(ONE)]), sd ?? make(d, [num(ONE)]))

  const common = commonFactors([...n, ...d])
  if (common.length) {
    const inv = invert(term(ONE, common))
    n = collect(n.map((t) => tmul(t, inv)))
    d = collect(d.map((t) => tmul(t, inv)))
  }
  if (n.length > 1 && d.length > 1) {
    const r = cancel(n, d)
    if (r) return make(r.num, r.den)
  }
  return integral(n, d)
}

/** Coeficientes enteros sin factor común y director del denominador positivo. */
function integral(n: Term[], d: Term[]): Exact {
  const all = [...n, ...d]
  const lcm = all.reduce((m, t) => (m / gcd(m, t.coef.d)) * t.coef.d, 1n)
  let g = all.reduce((m, t) => gcd(m, (t.coef.n * lcm) / t.coef.d), 0n)
  if (d[0]!.coef.n < 0n) g = -g
  const c = rat(lcm, g)
  return { num: scale(n, c), den: scale(d, c) }
}

// ---------------------------------------------------------------- operaciones

const fromRat = (r: Rat): Exact => make(r.n ? [num(r)] : [], [num(ONE)])

export const fromRational = (n: number, d: number): Exact => fromRat(rat(BigInt(n), BigInt(d)))

export function symbol(name: string): Exact {
  return make([term(ONE, [{ base: { kind: 'sym', name }, exp: ONE }])], [num(ONE)])
}

export const add = (a: Exact, b: Exact): Exact =>
  make([...mulTerms(a.num, b.den), ...mulTerms(b.num, a.den)], mulTerms(a.den, b.den))

export const mul = (a: Exact, b: Exact): Exact =>
  make(mulTerms(a.num, b.num), mulTerms(a.den, b.den))

export const div = (a: Exact, b: Exact): Exact =>
  make(mulTerms(a.num, b.den), mulTerms(a.den, b.num))

export const neg = (a: Exact): Exact => ({ num: scale(a.num, rat(-1n)), den: a.den })

/** Valor racional, o null si contiene raíces o símbolos. */
export function asRational(x: Exact): Rat | null {
  if (!x.num.length) return ZERO
  const [n, d] = [x.num[0]!, x.den[0]!]
  if (x.num.length > 1 || x.den.length > 1 || n.factors.length || d.factors.length) return null
  return rdiv(n.coef, d.coef)
}

/** Potencia entera de un solo término, multiplicando exponentes. */
function powTerm(t: Term, n: bigint): Term {
  for (const f of t.factors)
    if (f.base.kind === 'prime' && BigInt(bits(f.base.p)) * abs(n) > BigInt(MAX_BITS))
      throw tooLong()
  return term(
    rpow(t.coef, n),
    t.factors.map((f) => ({ base: f.base, exp: rmul(f.exp, rat(n)) })),
  )
}

export function powInt(x: Exact, n: bigint): Exact {
  if (n === 0n) return fromRat(ONE)
  if (n < 0n) return powInt(div(fromRat(ONE), x), -n)
  if (!x.num.length) return x
  const side = (ts: Term[]): Term[] => {
    if (ts.length === 1) return [powTerm(ts[0]!, n)]
    if (n > BigInt(MAX_EXPONENT)) throw tooLong()
    let out = ts
    for (let i = 1n; i < n; i++) out = mulTerms(out, ts)
    return out
  }
  return make(side(x.num), side(x.den))
}

/** Raíz de un racional positivo; null si el radicando es demasiado grande para factorizarlo. */
function rootOfRat(r: Rat, index: bigint): Exact | null {
  if (r.n > MAX_RADICAND || r.d > MAX_RADICAND) return null
  const factors = (v: bigint, sign: bigint): Factor[] =>
    primeFactors(Number(v)).map(([p, e]) => ({
      base: { kind: 'prime', p: BigInt(p) },
      exp: rat(sign * BigInt(e), index),
    }))
  return make([term(ONE, [...factors(r.n, 1n), ...factors(r.d, -1n)])], [num(ONE)])
}

const one = [num(ONE)]
const single = (base: Base, exp: Rat): Exact => make([term(ONE, [{ base, exp }])], one)
const opaque = (of: Exact, index: bigint) => single({ kind: 'root', of }, rat(1n, index))

/** ¿Vale siempre más que 0 (o 0, si es un valor absoluto)? Las letras podrían ser negativas. */
function isPositive(b: Base): boolean {
  if (b.kind === 'sym') return !isLetter(b.name)
  if (b.kind !== 'root') return true
  return !freeLetters(b.of).length && (approx(b.of) ?? -1) > 0
}

/** Exponentes que se saben escribir: enteros, medios, tercios y sextos. */
const isSimple = (e: Rat) => 6n % e.d === 0n

/** Separa el contenido racional (positivo) de una suma. */
function content(ts: Term[]): { c: Rat; rest: Term[] } {
  const n = ts.reduce((g, t) => gcd(g, t.coef.n), 0n)
  const c = rat(n, ts[0]!.coef.d)
  return { c, rest: scale(ts, rdiv(ONE, c)) }
}

/** √ de un numerador. Con letras, solo salen los factores que son positivos seguros. */
function squareRoot(ts: Term[]): Exact | null {
  if (ts.length > 1) {
    const { c, rest } = content(ts)
    const out = rootOfRat(c, 2n)
    return out && mul(out, opaque(make(rest, one), 2n))
  }
  const t = ts[0]!
  const negative = t.coef.n < 0n
  let out = rootOfRat(negative ? rneg(t.coef) : t.coef, 2n)
  if (!out) return null
  const inside: Factor[] = []
  for (const { base, exp } of t.factors) {
    const half = rmul(exp, rat(1n, 2n))
    if (isPositive(base) && isSimple(half)) out = mul(out, single(base, half))
    else if (base.kind === 'sym' && exp.d === 1n) {
      // √(k²) = |k|, √(k⁴) = k²
      const m = exp.n / 2n
      if (m) out = mul(out, powInt(absolute(symbol(base.name))!, m))
      if (exp.n % 2n) inside.push({ base, exp: ONE })
    } else inside.push({ base, exp })
  }
  if (!inside.length) return negative ? opaque(make(ts, one), 2n) : out
  const [first] = inside
  if (inside.length === 1 && !negative && first!.base.kind === 'sym' && first!.exp.d === 1n)
    return mul(out, single(first!.base, rat(1n, 2n)))
  return mul(out, opaque(make([term(rat(negative ? -1n : 1n), inside)], one), 2n))
}

/** ∛ de un numerador o denominador: el signo y las letras pueden salir. */
function cubeRoot(ts: Term[]): Exact | null {
  const sign = fromRat(rat(ts[0]!.coef.n < 0n ? -1n : 1n))
  const { c, rest } = content(ts[0]!.coef.n < 0n ? scale(ts, rat(-1n)) : ts)
  let out = rootOfRat(c, 3n)
  if (!out) return null
  out = mul(out, sign)
  if (rest.length > 1) return mul(out, opaque(make(rest, one), 3n))
  for (const { base, exp } of rest[0]!.factors) {
    const third = rmul(exp, rat(1n, 3n))
    const splits = isPositive(base) || (base.kind === 'sym' && exp.d === 1n)
    out = mul(out, splits && isSimple(third) ? single(base, third) : opaque(single(base, exp), 3n))
  }
  return out
}

/** Raíz cuadrada o cúbica exacta; null si no tiene forma exacta. */
export function root(x: Exact, index: 2 | 3): Exact | null {
  if (!x.num.length) return x
  if (index === 3) {
    const [n, d] = [cubeRoot(x.num), cubeRoot(x.den)]
    return n && d && div(n, d)
  }
  // Una raíz de un número negativo da un complejo: se calcula con decimales.
  if (!freeLetters(x).length && !((approx(x) ?? -1) > 0)) return null
  const d = x.den[0]!
  if (x.den.length > 1 || !d.factors.every((f) => isPositive(f.base))) return opaque(x, 2n)
  const [top, bottom] = [squareRoot(x.num), squareRoot(x.den)]
  return top && bottom && div(top, bottom)
}

/** ¿Lleva una raíz cuadrada de algo con letras, que podría ser negativo? */
function canBeComplex(ts: Term[]): boolean {
  return ts.some((t) => t.factors.some((f) => !isPositive(f.base) && f.exp.d % 2n === 0n))
}

/** Valor absoluto exacto; null si no tiene una forma segura. */
export function absolute(x: Exact): Exact | null {
  if (!x.num.length) return x
  const side = (ts: Term[]): Exact | null => {
    const all = make(ts, one)
    if (!freeLetters(all).length) {
      const v = approx(all)
      return v === null ? null : v < 0 ? neg(all) : all
    }
    const { c, rest } = content(ts[0]!.coef.n < 0n ? scale(ts, rat(-1n)) : ts)
    if (rest.length > 1)
      return canBeComplex(rest)
        ? null
        : mul(fromRat(c), single({ kind: 'abs', of: make(rest, one) }, ONE))
    let out: Exact | null = fromRat(c)
    for (const { base, exp } of rest[0]!.factors) {
      let v: Exact | null
      if (isPositive(base)) v = single(base, exp)
      else if (base.kind === 'sym')
        // |kⁿ| = |k|ⁿ, también con exponente fraccionario (|√k| = √|k|)
        v = single({ kind: 'abs', of: single(base, ONE) }, exp)
      else {
        const of = absolute((base as { of: Exact }).of)
        v = of && pow(of, exp)
      }
      out = v && out && mul(out, v)
    }
    return out
  }
  const [n, d] = [side(x.num), side(x.den)]
  return n && d && div(n, d)
}

/** Potencia con exponente entero, medio, tercio o sexto. */
function pow(x: Exact, e: Rat): Exact | null {
  if (e.d === 1n) return powInt(x, e.n)
  const { halves, thirds } = splitExponent(e)
  let out: Exact | null = fromRat(ONE)
  if (halves) {
    const r = root(x, 2)
    out = r && powInt(r, halves)
  }
  if (out && thirds) {
    const r = root(x, 3)
    out = r && mul(out, powInt(r, thirds))
  }
  return out
}

/** e = halves/2 + thirds/3. */
export function splitExponent(e: Rat): { halves: bigint; thirds: bigint } {
  if (e.d === 2n) return { halves: e.n, thirds: 0n }
  if (e.d === 3n) return { halves: 0n, thirds: e.n }
  return { halves: 1n, thirds: (e.n - 3n) / 2n }
}

/** Valor decimal de una forma sin letras; null si no se distingue de 0. */
export function approx(x: Exact): number | null {
  const factor = ({ base, exp }: Factor): number => {
    const v =
      base.kind === 'prime'
        ? Number(base.p)
        : base.kind === 'sym'
          ? base.name === 'pi'
            ? Math.PI
            : base.name === 'e'
              ? Math.E
              : constByName(base.name)!.value
          : (approx(base.of) ?? 0)
    if (base.kind === 'abs') return Math.abs(v) ** (Number(exp.n) / Number(exp.d))
    if (exp.d === 1n) return v ** Number(exp.n)
    const { halves, thirds } = splitExponent(exp)
    return Math.sqrt(v) ** Number(halves) * Math.cbrt(v) ** Number(thirds)
  }
  const side = (ts: Term[]): number | null => {
    const values = ts.map((t) => t.factors.reduce((v, f) => v * factor(f), toNumber(t.coef)))
    const sum = values.reduce((a, b) => a + b, 0)
    const size = Math.max(0, ...values.map(Math.abs))
    return Math.abs(sum) <= 1e-12 * size || Number.isNaN(sum) ? null : sum
  }
  const [n, d] = [side(x.num), side(x.den)]
  return n === null || d === null ? null : n / d
}

// ---------------------------------------------------------------- letras

/** Letras sin valor que contiene, en orden alfabético. */
export function freeLetters(x: Exact): string[] {
  const out = new Set<string>()
  const visit = (e: Exact) => {
    for (const t of [...e.num, ...e.den])
      for (const { base } of t.factors)
        if (base.kind === 'sym') {
          if (isLetter(base.name)) out.add(base.name)
        } else if (base.kind !== 'prime') visit(base.of)
  }
  visit(x)
  return [...out].sort()
}

/** Sustituye los símbolos que tienen valor; null si alguno no tiene forma exacta. */
export function substitute(x: Exact, lookup: Lookup): Exact | null {
  const side = (ts: Term[]): Exact | null => {
    let sum = fromRat(ZERO)
    for (const t of ts) {
      let product = fromRat(t.coef)
      for (const f of t.factors) {
        const v = replaceFactor(f, lookup)
        if (!v) return null
        product = mul(product, v)
      }
      sum = add(sum, product)
    }
    return sum
  }
  const n = side(x.num)
  const d = n && side(x.den)
  return n && d && div(n, d)
}

function replaceFactor(f: Factor, lookup: Lookup): Exact | null {
  if (f.base.kind === 'prime') return single(f.base, f.exp)
  if (f.base.kind !== 'sym') {
    const of = substitute(f.base.of, lookup)
    const inner = of && f.base.kind === 'abs' ? absolute(of) : of
    return inner && pow(inner, f.exp)
  }
  const v = lookup(f.base.name)
  return v && pow(v === 'free' ? symbol(f.base.name) : v, f.exp)
}

// ---------------------------------------------------------------- ángulos notables

/** Seno de un número racional de grados, si es múltiplo de 30° o 45°. */
function sine(degrees: Rat): Exact | null {
  if (degrees.d !== 1n) return null
  let d = ((degrees.n % 360n) + 360n) % 360n
  const negative = d >= 180n
  if (negative) d -= 180n
  if (d > 90n) d = 180n - d
  const square: Record<string, Rat> = {
    0: ZERO,
    30: rat(1n, 4n),
    45: rat(1n, 2n),
    60: rat(3n, 4n),
    90: ONE,
  }
  const sq = square[String(d)]
  const v = sq ? root(fromRat(sq), 2) : null
  return v && negative ? neg(v) : v
}

const cosine = (d: Rat) => sine(radd(d, rat(90n)))
const quotient = (a: Exact | null, b: Exact | null) => (a && b?.num.length ? div(a, b) : null)

const TRIG: Record<string, (d: Rat) => Exact | null> = {
  sin: sine,
  cos: cosine,
  tan: (d) => quotient(sine(d), cosine(d)),
  cot: (d) => quotient(cosine(d), sine(d)),
  sec: (d) => quotient(fromRat(ONE), cosine(d)),
  csc: (d) => quotient(fromRat(ONE), sine(d)),
}

/** Ángulo en grados, si es un número racional de ellos. */
function inDegrees(x: Exact, angle: 'deg' | 'rad'): Rat | null {
  return asRational(angle === 'deg' ? x : div(mul(x, fromRat(rat(180n))), symbol('pi')))
}

// ---------------------------------------------------------------- desde math.js

/** Forma exacta de una expresión; null si no la tiene. Lanza ExactError. */
export function toExact(node: MathNode, env: ExactEnv): Exact | null {
  const n = node as unknown as {
    type: string
    value: unknown
    name: string
    content: MathNode
    fn: string | { name?: string }
    args: MathNode[]
  }
  const numeric = (): Exact | null => {
    const v = env.numeric(node)
    const f = v === null ? null : toFractionApprox(v, MAX_NUMERIC_DEN)
    return f && Number.isSafeInteger(f[0]) ? fromRational(f[0], f[1]) : null
  }
  switch (n.type) {
    case 'ParenthesisNode':
      return toExact(n.content, env)
    case 'ConstantNode': {
      const r = typeof n.value === 'number' ? parseDecimal(String(n.value)) : null
      return r && fromRat(r)
    }
    case 'SymbolNode': {
      const v = env.lookup(n.name)
      return v === 'free' ? symbol(n.name) : v
    }
    case 'OperatorNode':
      break
    case 'FunctionNode': {
      const name = typeof n.fn === 'string' ? n.fn : n.fn.name
      const index = name === 'nthRoot' ? toExact(n.args[1]!, env) : null
      const cube = index && asRational(index)
      const isRoot = name === 'sqrt' || (cube?.d === 1n && (cube.n === 2n || cube.n === 3n))
      if (isRoot) {
        const x = toExact(n.args[0]!, env)
        return x && root(x, cube?.n === 3n ? 3 : 2)
      }
      if (name === 'abs') {
        const x = toExact(n.args[0]!, env)
        return x && absolute(x)
      }
      const trig = Object.hasOwn(TRIG, name ?? '') ? TRIG[name!] : undefined
      if (trig && n.args.length === 1) {
        const x = toExact(n.args[0]!, env)
        const degrees = x && inDegrees(x, env.angle)
        if (degrees) return trig(degrees)
      }
      return numeric()
    }
    default:
      return null
  }

  const a = toExact(n.args[0]!, env)
  if (n.args.length === 1) {
    if (n.fn === 'unaryMinus') return a && neg(a)
    if (n.fn === 'unaryPlus') return a
    return numeric()
  }
  const b = a && n.args.length === 2 ? toExact(n.args[1]!, env) : null
  if (!a || !b) return null
  switch (n.fn) {
    case 'add':
      return add(a, b)
    case 'subtract':
      return add(a, neg(b))
    case 'multiply':
      return mul(a, b)
    case 'divide':
      return div(a, b)
    case 'pow': {
      const e = asRational(b)
      if (!e || e.d > 3n) return null
      // (−8)^(1/3) es complejo en math.js y ∛(−8) da −2: una letra podría ser negativa.
      if (e.d === 3n && (freeLetters(a).length || !((approx(a) ?? -1) > 0))) return null
      return pow(a, e)
    }
    default:
      return null
  }
}
