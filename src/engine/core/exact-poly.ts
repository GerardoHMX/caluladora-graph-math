/**
 * Polinomios en varias letras sobre las formas exactas: máximo común divisor para simplificar
 * cocientes. Las constantes (π, e…) cuentan como letras.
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
  tmul,
  type Term,
} from './exact-terms'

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

/** Simplifica num/den; null si no hay nada que simplificar o el cálculo es muy largo. */
export function cancel(num: Poly, den: Poly): { num: Poly; den: Poly } | null {
  if (!isPolynomial(num) || !isPolynomial(den)) return null
  for (const v of [...variables(num), ...variables(den)])
    if (maxDegree(num, v) > MAX_DEGREE || maxDegree(den, v) > MAX_DEGREE) return null
  return limited(() => {
    const g = polyGcd(num, den)
    if (!g[0]!.factors.length) return null
    return { num: divide(num, g)!, den: divide(den, g)! }
  })
}
