/**
 * Polinomios en varias letras sobre las formas exactas: máximo común divisor para simplificar
 * cocientes, y factorización. Las constantes (π, e…) cuentan como letras.
 */
import {
  collect,
  ExactError,
  gcd,
  mulTerms,
  ONE,
  rat,
  rdiv,
  rneg,
  sideKey,
  term,
  tmul,
  baseKey,
  type Base,
  type Factor,
  type Rat,
  type Term,
} from './exact-terms'
import { primeFactors } from './primes'

type Poly = Term[]

const MAX_DEGREE = 20
/** Divisiones permitidas en un cálculo: si se superan, el cociente queda sin reducir. */
const MAX_STEPS = 2000

/** El cálculo es demasiado largo: se deja sin simplificar. */
class TooHard extends Error {}

let steps = 0
function step(): void {
  if (++steps > MAX_STEPS) throw new TooHard()
}

/** Ejecuta un cálculo con límite; null si es demasiado largo. */
function limited<T>(f: () => T): T | null {
  steps = 0
  try {
    return f()
  } catch (err) {
    if (err instanceof TooHard || err instanceof ExactError) return null
    throw err
  }
}

const unit: Poly = [{ coef: ONE, factors: [] }]
const negate = (p: Poly): Poly => p.map((t) => ({ ...t, coef: rneg(t.coef) }))
const subtract = (a: Poly, b: Poly): Poly => collect([...a, ...negate(b)])

/** ¿Solo símbolos con exponente entero positivo? */
function isPolynomial(p: Poly): boolean {
  return p.every((t) =>
    t.factors.every(({ base, exp }) => base.kind === 'sym' && exp.d === 1n && exp.n > 0n),
  )
}

const degreeIn = (t: Term, v: string): bigint =>
  t.factors.find((f) => f.base.kind === 'sym' && f.base.name === v)?.exp.n ?? 0n

const maxDegree = (p: Poly, v: string): bigint =>
  p.reduce((m, t) => (degreeIn(t, v) > m ? degreeIn(t, v) : m), 0n)

const power = (v: string, n: bigint): Poly =>
  n ? [{ coef: ONE, factors: [{ base: { kind: 'sym', name: v }, exp: rat(n) }] }] : unit

export function variables(p: Poly): string[] {
  const out = new Set<string>()
  for (const t of p) for (const { base } of t.factors) if (base.kind === 'sym') out.add(base.name)
  return [...out]
}

/** Coeficientes enteros sin factor común y director positivo. */
function primitive(p: Poly): Poly {
  if (!p.length) return p
  const lcm = p.reduce((m, t) => (m / gcd(m, t.coef.d)) * t.coef.d, 1n)
  let g = p.reduce((m, t) => gcd(m, (t.coef.n * lcm) / t.coef.d), 0n)
  if (p[0]!.coef.n < 0n) g = -g
  const c = rat(lcm, g)
  return p.map((t) => ({ coef: rat(t.coef.n * c.n, t.coef.d * c.d), factors: t.factors }))
}

/** Coeficiente de vⁿ: un polinomio en las demás letras. */
function coefficient(p: Poly, v: string, n: bigint): Poly {
  return collect(
    p
      .filter((t) => degreeIn(t, v) === n)
      .map((t) => ({
        coef: t.coef,
        factors: t.factors.filter((f) => !(f.base.kind === 'sym' && f.base.name === v)),
      })),
  )
}

/** Cociente exacto a/b; null si la división no es exacta. */
export function divide(a: Poly, b: Poly): Poly | null {
  const lead = b[0]!
  const inverse: Term = {
    coef: rdiv(ONE, lead.coef),
    factors: lead.factors.map((f) => ({ base: f.base, exp: rneg(f.exp) })),
  }
  const quotient: Poly = []
  let r = a
  while (r.length) {
    step()
    const t = tmul(r[0]!, inverse)
    if (!isPolynomial([t])) return null
    quotient.push(t)
    r = subtract(r, mulTerms([t], b))
  }
  return collect(quotient)
}

/** Máximo común divisor de los coeficientes respecto a v. */
function contentIn(p: Poly, v: string): Poly {
  let g: Poly = []
  for (let n = 0n; n <= maxDegree(p, v); n++) {
    const c = coefficient(p, v, n)
    if (c.length) g = polyGcd(g, c)
  }
  return g
}

/** Resto de la pseudodivisión de a entre b respecto a v. */
function pseudoRemainder(a: Poly, b: Poly, v: string): Poly {
  const db = maxDegree(b, v)
  const lead = coefficient(b, v, db)
  let r = a
  while (r.length && maxDegree(r, v) >= db) {
    step()
    const dr = maxDegree(r, v)
    const top = mulTerms(coefficient(r, v, dr), power(v, dr - db))
    r = subtract(mulTerms(r, lead), mulTerms(top, b))
  }
  return r
}

/** Máximo común divisor, con coeficientes enteros y director positivo. */
export function polyGcd(a: Poly, b: Poly): Poly {
  step()
  if (!a.length) return primitive(b)
  if (!b.length) return primitive(a)
  const v = variables(a).find((x) => maxDegree(b, x) > 0n)
  // Sin letras comunes, el divisor común no puede contener ninguna letra.
  if (v === undefined) return unit
  const [ca, cb] = [contentIn(a, v), contentIn(b, v)]
  let [p, q] = [divide(a, ca)!, divide(b, cb)!]
  if (maxDegree(p, v) < maxDegree(q, v)) [p, q] = [q, p]
  while (q.length) {
    if (maxDegree(q, v) === 0n) {
      p = unit
      break
    }
    const r = pseudoRemainder(p, q, v)
    p = q
    q = r.length ? primitive(divide(r, contentIn(r, v))!) : r
  }
  return primitive(mulTerms(polyGcd(ca, cb), p))
}

/**
 * Cambia raíces y valores absolutos por letras auxiliares, para tratarlos como una letra más:
 * √2·k + √2 pasa a ser r·k + r.
 */
function encode(sides: Poly[]): { sides: Poly[]; decode: (p: Poly) => Poly } {
  const bases = new Map<string, { base: Base; den: bigint }>()
  for (const { base, exp } of sides.flatMap((p) => p.flatMap((t) => t.factors))) {
    const k = baseKey(base)
    const den = bases.get(k)?.den ?? 1n
    bases.set(k, { base, den: (den / gcd(den, exp.d)) * exp.d })
  }
  const map = (p: Poly, f: (x: Factor) => Factor) =>
    collect(p.map((t) => term(t.coef, t.factors.map(f))))
  return {
    sides: sides.map((p) =>
      map(p, ({ base, exp }) => {
        const k = baseKey(base)
        return { base: { kind: 'sym', name: k }, exp: rat(exp.n * bases.get(k)!.den, exp.d) }
      }),
    ),
    decode: (p) =>
      map(p, ({ base, exp }) => {
        const b = bases.get((base as { name: string }).name)!
        return { base: b.base, exp: rat(exp.n, exp.d * b.den) }
      }),
  }
}

/** Simplifica num/den; null si no hay nada que simplificar o el cálculo es muy largo. */
export function cancel(num: Poly, den: Poly): { num: Poly; den: Poly } | null {
  return limited(() => {
    const { sides, decode } = encode([num, den])
    const [n, d] = sides as [Poly, Poly]
    for (const v of new Set([...variables(n), ...variables(d)]))
      if (maxDegree(n, v) > MAX_DEGREE || maxDegree(d, v) > MAX_DEGREE) return null
    const g = polyGcd(n, d)
    if (!g[0]!.factors.length) return null
    return { num: decode(divide(n, g)!), den: decode(divide(d, g)!) }
  })
}

// ---------------------------------------------------------------- factorizar

const MAX_FACTOR_DEGREE = 10n
/** Coeficiente máximo para buscar raíces racionales, y número máximo de candidatas. */
const MAX_ROOT_COEF = 10n ** 9n
const MAX_CANDIDATES = 20_000

/** coef · Π factorᵉˣᵖ, con factores de coeficientes enteros y director positivo. */
export interface Factored {
  coef: Rat
  factors: Array<{ of: Poly; exp: number }>
}

const totalDegree = (t: Term) => t.factors.reduce((d, f) => d + f.exp.n, 0n)
const isConstant = (p: Poly) => p.length === 1 && !p[0]!.factors.length

/** Derivada respecto a v. */
const derivative = (p: Poly, v: string): Poly =>
  collect(
    p.flatMap((t) => {
      const n = degreeIn(t, v)
      return n ? mulTerms([{ ...t, coef: rat(t.coef.n * n, t.coef.d) }], [invertSymbol(v)]) : []
    }),
  )

const invertSymbol = (v: string): Term => ({
  coef: ONE,
  factors: [{ base: { kind: 'sym', name: v }, exp: rat(-1n) }],
})

function integerRoot(n: bigint): bigint | null {
  if (n < 0n) return null
  let r = BigInt(Math.round(Math.sqrt(Number(n))))
  while (r * r > n) r--
  while ((r + 1n) * (r + 1n) <= n) r++
  return r * r === n ? r : null
}

/** Raíz cuadrada exacta de un término (con el coeficiente en valor absoluto). */
function termRoot(t: Term): Term | null {
  const r = integerRoot(t.coef.n < 0n ? -t.coef.n : t.coef.n)
  if (r === null || t.factors.some((f) => f.exp.n % 2n)) return null
  return {
    coef: rat(r),
    factors: t.factors.map((f) => ({ base: f.base, exp: rat(f.exp.n / 2n) })),
  }
}

function divisors(n: bigint): bigint[] {
  let out = [1n]
  for (const [p, e] of primeFactors(Number(n < 0n ? -n : n))) {
    const powers = Array.from({ length: e + 1 }, (_, i) => BigInt(p) ** BigInt(i))
    out = out.flatMap((d) => powers.map((x) => d * x))
  }
  return out
}

/** Factor q·v − p de una raíz racional p/q; null si no hay o hay demasiadas candidatas. */
function rationalFactor(p: Poly, v: string): Poly | null {
  const n = Number(maxDegree(p, v))
  const c = Array.from({ length: n + 1 }, (_, i) => coefficient(p, v, BigInt(i))[0]?.coef.n ?? 0n)
  const [last, lead] = [c[0]!, c[n]!]
  if (!last || last > MAX_ROOT_COEF || last < -MAX_ROOT_COEF || lead > MAX_ROOT_COEF) return null
  const [tops, bottoms] = [divisors(last), divisors(lead)]
  if (tops.length * bottoms.length > MAX_CANDIDATES) return null
  for (const q of bottoms)
    for (const t of tops)
      for (const s of [t, -t]) {
        if (gcd(s, q) !== 1n) continue
        // Σ cᵢ·sⁱ·qⁿ⁻ⁱ, por Horner.
        let value = 0n
        let qn = 1n
        for (let i = n; i >= 0; i--) {
          value = value * s + c[i]! * qn
          qn *= q
        }
        if (value === 0n) return primitive(linear(v, q, -s))
      }
  return null
}

const linear = (v: string, a: bigint, b: bigint): Poly =>
  collect([
    { ...power(v, 1n)[0]!, coef: rat(a) },
    { coef: rat(b), factors: [] },
  ])

/** Factores irreducibles (hasta donde llegan estas reglas) de un polinomio sin repetidos. */
function split(p: Poly): Poly[] {
  step()
  if (isConstant(p)) return []
  const pair = (a: Poly) => [...split(primitive(a)), ...split(primitive(divide(p, a)!))]
  const vars = variables(p)
  for (const v of vars) {
    // Un factor sin v: a(b + c)
    const c = contentIn(p, v)
    if (!isConstant(c)) return maxDegree(p, v) === 0n || isConstant(divide(p, c)!) ? [p] : pair(c)
    // Factores repetidos
    const g = polyGcd(p, derivative(p, v))
    if (!isConstant(g)) return pair(g)
  }
  if (p.length === 2 && p[0]!.coef.n > 0n !== p[1]!.coef.n > 0n) {
    const [a, b] = [termRoot(p[0]!), termRoot(p[1]!)]
    if (a && b) return pair(subtract([a], [b]))
  }
  const linearFactor = vars.length === 1 && p.length > 1 && maxDegree(p, vars[0]!) > 1n
  const f = linearFactor ? rationalFactor(p, vars[0]!) : null
  return f ? pair(f) : [p]
}

/** Orden al escribir: letras sueltas, menor grado y después por coeficientes. */
function compareFactors(a: Poly, b: Poly): number {
  const d = Number(totalDegree(a[0]!) - totalDegree(b[0]!))
  if ((a.length === 1) !== (b.length === 1)) return a.length === 1 ? -1 : 1
  if (d) return d
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const c = a[i]!.coef.n - b[i]!.coef.n
    if (c) return c < 0n ? -1 : 1
  }
  return sideKey(a) < sideKey(b) ? -1 : 1
}

/** Factoriza un polinomio; null si no lo es, es de grado mayor que 10 o es demasiado largo. */
export function factorExact(x: { num: Poly; den: Poly }): Factored | null {
  if (!x.num.length || !isConstant(x.den) || !isPolynomial(x.num)) return null
  if (x.num.some((t) => totalDegree(t) > MAX_FACTOR_DEGREE)) return null
  return limited(() => {
    const base = primitive(x.num)
    const coef = rdiv(rdiv(x.num[0]!.coef, base[0]!.coef), x.den[0]!.coef)
    const factors: Factored['factors'] = []
    let rest = base
    // Letras que multiplican a todo.
    for (const v of variables(base)) {
      const n = base.reduce((m, t) => (degreeIn(t, v) < m ? degreeIn(t, v) : m), MAX_FACTOR_DEGREE)
      if (!n) continue
      factors.push({ of: power(v, 1n), exp: Number(n) })
      rest = divide(rest, power(v, n))!
    }
    const seen = new Map(split(rest).map((p) => [sideKey(p), p]))
    for (const of of seen.values()) {
      let exp = 0
      for (let q = divide(rest, of); q; q = divide(rest, of)) {
        rest = q
        exp++
      }
      if (exp) factors.push({ of, exp })
    }
    factors.sort((a, b) => compareFactors(a.of, b.of))
    return { coef, factors }
  })
}
