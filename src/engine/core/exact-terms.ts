/**
 * Piezas de las formas exactas: racionales de enteros grandes y términos
 * «coeficiente × raíces × símbolos» que se juntan, multiplican y ordenan.
 */
import { CONST_PREFIX, constByName } from '../tools/constants'

/** Racional reducido, con d > 0. */
export interface Rat {
  n: bigint
  d: bigint
}

export type Base =
  | { kind: 'prime'; p: bigint }
  | { kind: 'sym'; name: string }
  /** Radicando que no se puede separar: √(ab), √(k + 1). */
  | { kind: 'root'; of: Exact }
  /** Valor absoluto de algo con letras. */
  | { kind: 'abs'; of: Exact }

export interface Factor {
  base: Base
  exp: Rat
}

export interface Term {
  coef: Rat
  /** Ordenados por `baseKey`, con exponente distinto de 0. */
  factors: Factor[]
}

/** Coeficientes enteros sin factor común; el director del denominador es positivo. */
export interface Exact {
  num: Term[]
  den: Term[]
}

export const DIVISION_BY_ZERO = 'Error matemático: división entre cero o desbordamiento'

/** Error con el mensaje ya en español. */
export class ExactError extends Error {
  override name = 'ExactError'
}

const MAX_TERMS = 200
export const MAX_EXPONENT = 99
export const MAX_BITS = 4000

export const tooLong = () => new ExactError('Expresión demasiado larga')

// ---------------------------------------------------------------- racionales

export const abs = (a: bigint) => (a < 0n ? -a : a)

export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a)
  b = abs(b)
  while (b) [a, b] = [b, a % b]
  return a
}

export function rat(n: bigint, d = 1n): Rat {
  if (d < 0n) [n, d] = [-n, -d]
  const g = gcd(n, d) || 1n
  return { n: n / g, d: d / g }
}

export const ZERO = rat(0n)
export const ONE = rat(1n)
export const radd = (a: Rat, b: Rat) => rat(a.n * b.d + b.n * a.d, a.d * b.d)
export const rmul = (a: Rat, b: Rat) => rat(a.n * b.n, a.d * b.d)
export const rdiv = (a: Rat, b: Rat) => rat(a.n * b.d, a.d * b.n)
export const rneg = (a: Rat): Rat => ({ n: -a.n, d: a.d })

export function rfloor(a: Rat): bigint {
  const q = a.n / a.d
  return a.n < 0n && a.n % a.d !== 0n ? q - 1n : q
}

export const bits = (a: bigint) => abs(a).toString(16).length * 4

/** Aproximación decimal, también cuando numerador y denominador no caben en un double. */
export function toNumber(r: Rat): number {
  const extra = Math.max(bits(r.n), bits(r.d)) - 1000
  if (extra <= 0) return Number(r.n) / Number(r.d)
  const s = BigInt(extra)
  return Number(r.n >> s) / Number(r.d >> s)
}

export function rpow(a: Rat, n: bigint): Rat {
  if (a.n === 0n || (abs(a.n) === 1n && a.d === 1n))
    return n === 0n ? ONE : a.n === -1n && n % 2n === 0n ? ONE : a
  const m = abs(n)
  if (BigInt(Math.max(bits(a.n), bits(a.d))) * m > BigInt(MAX_BITS)) throw tooLong()
  return n < 0n ? rat(a.d ** m, a.n ** m) : rat(a.n ** m, a.d ** m)
}

/** Decimal escrito («2.5», «1e-7») como racional. */
export function parseDecimal(s: string): Rat | null {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(s)
  if (!m) return null
  const decimals = m[3] ?? ''
  const e = Number(m[4] ?? 0) - decimals.length
  const n = BigInt(`${m[1]}${m[2]}${decimals}`)
  return e >= 0 ? rat(n * 10n ** BigInt(e)) : rat(n, 10n ** BigInt(-e))
}

// ---------------------------------------------------------------- términos

/** Clave única de una base; ordena los factores y permite comparar. */
export function baseKey(b: Base): string {
  switch (b.kind) {
    case 'prime':
      return `p:${b.p}`
    case 'sym':
      return `s:${b.name}`
    default:
      return `${b.kind}:${exactKey(b.of)}`
  }
}

/** Clave de la parte no numérica: los términos con la misma clave son semejantes. */
export function factorsKey(t: Term): string {
  return t.factors.map((f) => `${baseKey(f.base)}^${f.exp.n}/${f.exp.d}`).join('*')
}

export const sideKey = (ts: Term[]) =>
  ts.map((t) => `${t.coef.n}/${t.coef.d}[${factorsKey(t)}]`).join('+')
export const exactKey = (x: Exact): string => `(${sideKey(x.num)})/(${sideKey(x.den)})`

export const num = (r: Rat): Term => ({ coef: r, factors: [] })

/** Crea un término: junta bases repetidas y saca las potencias enteras de los primos. */
export function term(coef: Rat, factors: Factor[]): Term {
  const byKey = new Map<string, Factor>()
  for (const f of factors) {
    const k = baseKey(f.base)
    const prev = byKey.get(k)
    byKey.set(k, prev ? { base: f.base, exp: radd(prev.exp, f.exp) } : f)
  }
  const out: Array<[string, Factor]> = []
  for (const [k, f] of byKey) {
    let exp = f.exp
    if (f.base.kind === 'prime') {
      const whole = rfloor(exp)
      if (whole !== 0n) {
        coef = rmul(coef, rpow(rat(f.base.p), whole))
        exp = rat(exp.n - whole * exp.d, exp.d)
      }
    } else if (abs(exp.n) > BigInt(MAX_EXPONENT) * exp.d) throw tooLong()
    if (exp.n !== 0n) out.push([k, { base: f.base, exp }])
  }
  out.sort(([a], [b]) => (a < b ? -1 : 1))
  return { coef, factors: out.map(([, f]) => f) }
}

export const tmul = (a: Term, b: Term) => term(rmul(a.coef, b.coef), [...a.factors, ...b.factors])

export const scale = (ts: Term[], c: Rat): Term[] =>
  ts.map((t) => ({ coef: rmul(t.coef, c), factors: t.factors }))

/** Suma términos semejantes y ordena el resultado. */
export function collect(ts: Term[]): Term[] {
  const byKey = new Map<string, Term>()
  for (const t of ts) {
    const k = factorsKey(t)
    const prev = byKey.get(k)
    byKey.set(k, prev ? { coef: radd(prev.coef, t.coef), factors: t.factors } : t)
  }
  const out = [...byKey.values()].filter((t) => t.coef.n !== 0n)
  if (out.length > MAX_TERMS) throw tooLong()
  return out.sort(compareTerms)
}

export function mulTerms(a: Term[], b: Term[]): Term[] {
  if (a.length * b.length > MAX_TERMS * MAX_TERMS) throw tooLong()
  return collect(a.flatMap((x) => b.map((y) => tmul(x, y))))
}

const ORDER = ['pi', 'e', `${CONST_PREFIX}phi`, `${CONST_PREFIX}gamma`]

/** Orden al escribir: π, e, φ, γ, constantes físicas y letras en orden alfabético. */
export function compareSymbols(a: string, b: string): number {
  const rank = (s: string) => {
    const i = ORDER.indexOf(s)
    return i >= 0 ? i : isLetter(s) ? ORDER.length + 1 : ORDER.length
  }
  return rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0)
}

function degree(t: Term): number {
  let d = 0
  for (const { base, exp } of t.factors) {
    const e = Number(exp.n) / Number(exp.d)
    if (base.kind === 'sym') d += e
    else if (base.kind !== 'prime') d += e * degree(base.of.num[0]!)
  }
  return d
}

/** Mayor grado primero; a igual grado, por símbolos; lo que lleva raíces, antes que lo que no. */
function compareTerms(a: Term, b: Term): number {
  const diff = degree(b) - degree(a)
  if (Math.abs(diff) > 1e-9) return diff
  const expOf = (t: Term, s: string) => {
    const f = t.factors.find((x) => x.base.kind === 'sym' && x.base.name === s)
    return f ? Number(f.exp.n) / Number(f.exp.d) : 0
  }
  const names = new Set<string>()
  for (const t of [a, b])
    for (const { base } of t.factors) if (base.kind === 'sym') names.add(base.name)
  for (const s of [...names].sort(compareSymbols)) {
    const d = expOf(b, s) - expOf(a, s)
    if (d) return d
  }
  if (a.factors.length !== b.factors.length) return b.factors.length - a.factors.length
  const [ka, kb] = [factorsKey(a), factorsKey(b)]
  return ka < kb ? -1 : ka > kb ? 1 : 0
}

/** ¿Es una letra del usuario (y no π, e ni una constante)? */
export function isLetter(name: string): boolean {
  return name !== 'pi' && name !== 'e' && !constByName(name)
}
