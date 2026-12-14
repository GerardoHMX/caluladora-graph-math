/**
 * Distribuciones de probabilidad (spec §18): normal, binomial, Poisson, t de Student, χ² y F.
 * Cada una con densidad/probabilidad puntual, acumulada (P(X ≤ x)) e inversa (cuantil).
 */
import { betaInc, gammaP, invertCdf, lnChoose, lnGamma } from './special'

export class DistError extends Error {
  override name = 'DistError'
}

function check(cond: boolean, msg: string): void {
  if (!cond) throw new DistError(msg)
}

function checkP(p: number): void {
  check(p > 0 && p < 1, 'La probabilidad debe estar entre 0 y 1 (sin incluirlos)')
}

/** Q(a, x) = 1 − P(a, x) con buena precisión en la cola. */
function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1
  if (x < a + 1) return 1 - gammaP(a, x)
  // Fracción continua (copiada de special para la cola superior).
  const FPMIN = 1e-300
  let b = x + 1 - a
  let c = 1 / FPMIN
  let d = 1 / b
  let h = d
  for (let i = 1; i < 1000; i++) {
    const an = -i * (i - a)
    b += 2
    d = an * d + b
    if (Math.abs(d) < FPMIN) d = FPMIN
    c = b + an / c
    if (Math.abs(c) < FPMIN) c = FPMIN
    d = 1 / d
    const del = d * c
    h *= del
    if (Math.abs(del - 1) < 3e-16) break
  }
  return Math.exp(-x + a * Math.log(x) - lnGamma(a)) * h
}

// ---------------------------------------------------------------- normal

export function normalPdf(x: number, mu = 0, sigma = 1): number {
  check(sigma > 0, 'σ debe ser positiva')
  const z = (x - mu) / sigma
  return Math.exp(-0.5 * z * z) / (sigma * Math.sqrt(2 * Math.PI))
}

export function normalCdf(x: number, mu = 0, sigma = 1): number {
  check(sigma > 0, 'σ debe ser positiva')
  const z = (x - mu) / sigma
  if (z === -Infinity) return 0
  if (z === Infinity) return 1
  const half = 0.5 * gammaQ(0.5, (z * z) / 2) // P(Z > |z|)
  return z < 0 ? half : 1 - half
}

export function normalInv(p: number, mu = 0, sigma = 1): number {
  checkP(p)
  check(sigma > 0, 'σ debe ser positiva')
  return mu + sigma * invertCdf((z) => normalCdf(z), p, -10, 10)
}

// ---------------------------------------------------------------- binomial

export function binomialPmf(k: number, n: number, p: number): number {
  check(Number.isInteger(n) && n >= 0, 'n debe ser un entero ≥ 0')
  check(p >= 0 && p <= 1, 'p debe estar entre 0 y 1')
  if (!Number.isInteger(k) || k < 0 || k > n) return 0
  if (p === 0) return k === 0 ? 1 : 0
  if (p === 1) return k === n ? 1 : 0
  return Math.exp(lnChoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p))
}

export function binomialCdf(k: number, n: number, p: number): number {
  check(Number.isInteger(n) && n >= 0, 'n debe ser un entero ≥ 0')
  check(p >= 0 && p <= 1, 'p debe estar entre 0 y 1')
  const kk = Math.floor(k)
  if (kk < 0) return 0
  if (kk >= n) return 1
  // P(X ≤ k) = I_{1−p}(n − k, k + 1)
  return betaInc(1 - p, n - kk, kk + 1)
}

export function binomialInv(prob: number, n: number, p: number): number {
  checkP(prob)
  for (let k = 0; k <= n; k++) if (binomialCdf(k, n, p) >= prob - 1e-15) return k
  return n
}

// ---------------------------------------------------------------- Poisson

export function poissonPmf(k: number, lambda: number): number {
  check(lambda > 0, 'λ debe ser positiva')
  if (!Number.isInteger(k) || k < 0) return 0
  return Math.exp(k * Math.log(lambda) - lambda - lnGamma(k + 1))
}

export function poissonCdf(k: number, lambda: number): number {
  check(lambda > 0, 'λ debe ser positiva')
  const kk = Math.floor(k)
  if (kk < 0) return 0
  return gammaQ(kk + 1, lambda)
}

export function poissonInv(prob: number, lambda: number): number {
  checkP(prob)
  let k = 0
  while (poissonCdf(k, lambda) < prob - 1e-15 && k < 1e7) k++
  return k
}

// ---------------------------------------------------------------- t de Student

export function tPdf(x: number, df: number): number {
  check(df > 0, 'Los grados de libertad deben ser positivos')
  return Math.exp(
    lnGamma((df + 1) / 2) -
      lnGamma(df / 2) -
      0.5 * Math.log(df * Math.PI) -
      ((df + 1) / 2) * Math.log(1 + (x * x) / df),
  )
}

export function tCdf(x: number, df: number): number {
  check(df > 0, 'Los grados de libertad deben ser positivos')
  if (x === Infinity) return 1
  if (x === -Infinity) return 0
  const ib = betaInc(df / (df + x * x), df / 2, 0.5)
  return x >= 0 ? 1 - 0.5 * ib : 0.5 * ib
}

export function tInv(p: number, df: number): number {
  checkP(p)
  return invertCdf((x) => tCdf(x, df), p, -50, 50)
}

// ---------------------------------------------------------------- χ²

export function chi2Pdf(x: number, df: number): number {
  check(df > 0, 'Los grados de libertad deben ser positivos')
  if (x < 0) return 0
  if (x === 0) return df === 2 ? 0.5 : df < 2 ? Infinity : 0
  return Math.exp((df / 2 - 1) * Math.log(x) - x / 2 - (df / 2) * Math.log(2) - lnGamma(df / 2))
}

export function chi2Cdf(x: number, df: number): number {
  check(df > 0, 'Los grados de libertad deben ser positivos')
  return x <= 0 ? 0 : gammaP(df / 2, x / 2)
}

export function chi2Inv(p: number, df: number): number {
  checkP(p)
  return invertCdf((x) => chi2Cdf(x, df), p, 0, Math.max(10, df * 4))
}

// ---------------------------------------------------------------- F

export function fPdf(x: number, d1: number, d2: number): number {
  check(d1 > 0 && d2 > 0, 'Los grados de libertad deben ser positivos')
  if (x <= 0) return 0
  return Math.exp(
    0.5 * (d1 * Math.log(d1 * x) + d2 * Math.log(d2) - (d1 + d2) * Math.log(d1 * x + d2)) -
      Math.log(x) -
      (lnGamma(d1 / 2) + lnGamma(d2 / 2) - lnGamma((d1 + d2) / 2)),
  )
}

export function fCdf(x: number, d1: number, d2: number): number {
  check(d1 > 0 && d2 > 0, 'Los grados de libertad deben ser positivos')
  return x <= 0 ? 0 : betaInc((d1 * x) / (d1 * x + d2), d1 / 2, d2 / 2)
}

export function fInv(p: number, d1: number, d2: number): number {
  checkP(p)
  return invertCdf((x) => fCdf(x, d1, d2), p, 0, 50)
}

// ---------------------------------------------------------------- catálogo para la interfaz

export type DistId = 'normal' | 'binomial' | 'poisson' | 't' | 'chi2' | 'f'

export interface DistInfo {
  id: DistId
  name: string
  discrete: boolean
  params: Array<{ key: string; label: string; default: number }>
  pdf: (x: number, p: number[]) => number
  cdf: (x: number, p: number[]) => number
  inv: (q: number, p: number[]) => number
  /** Rango razonable para graficar. */
  range: (p: number[]) => [number, number]
  mean: (p: number[]) => number
  variance: (p: number[]) => number
}

export const DISTRIBUTIONS: DistInfo[] = [
  {
    id: 'normal',
    name: 'Normal',
    discrete: false,
    params: [
      { key: 'mu', label: 'μ (media)', default: 0 },
      { key: 'sigma', label: 'σ (desviación)', default: 1 },
    ],
    pdf: (x, [m, s]) => normalPdf(x, m, s),
    cdf: (x, [m, s]) => normalCdf(x, m, s),
    inv: (q, [m, s]) => normalInv(q, m, s),
    range: ([m, s]) => [m! - 4 * s!, m! + 4 * s!],
    mean: ([m]) => m!,
    variance: ([, s]) => s! * s!,
  },
  {
    id: 'binomial',
    name: 'Binomial',
    discrete: true,
    params: [
      { key: 'n', label: 'n (ensayos)', default: 10 },
      { key: 'p', label: 'p (éxito)', default: 0.5 },
    ],
    pdf: (x, [n, p]) => binomialPmf(x, n!, p!),
    cdf: (x, [n, p]) => binomialCdf(x, n!, p!),
    inv: (q, [n, p]) => binomialInv(q, n!, p!),
    range: ([n]) => [-0.5, n! + 0.5],
    mean: ([n, p]) => n! * p!,
    variance: ([n, p]) => n! * p! * (1 - p!),
  },
  {
    id: 'poisson',
    name: 'Poisson',
    discrete: true,
    params: [{ key: 'lambda', label: 'λ (media)', default: 4 }],
    pdf: (x, [l]) => poissonPmf(x, l!),
    cdf: (x, [l]) => poissonCdf(x, l!),
    inv: (q, [l]) => poissonInv(q, l!),
    range: ([l]) => [-0.5, Math.ceil(l! + 5 * Math.sqrt(l!) + 2) + 0.5],
    mean: ([l]) => l!,
    variance: ([l]) => l!,
  },
  {
    id: 't',
    name: 't de Student',
    discrete: false,
    params: [{ key: 'df', label: 'ν (grados de libertad)', default: 10 }],
    pdf: (x, [d]) => tPdf(x, d!),
    cdf: (x, [d]) => tCdf(x, d!),
    inv: (q, [d]) => tInv(q, d!),
    range: () => [-5, 5],
    mean: ([d]) => (d! > 1 ? 0 : NaN),
    variance: ([d]) => (d! > 2 ? d! / (d! - 2) : NaN),
  },
  {
    id: 'chi2',
    name: 'χ² (chi-cuadrado)',
    discrete: false,
    params: [{ key: 'df', label: 'k (grados de libertad)', default: 5 }],
    pdf: (x, [d]) => chi2Pdf(x, d!),
    cdf: (x, [d]) => chi2Cdf(x, d!),
    inv: (q, [d]) => chi2Inv(q, d!),
    range: ([d]) => [0, Math.max(10, d! + 5 * Math.sqrt(2 * d!))],
    mean: ([d]) => d!,
    variance: ([d]) => 2 * d!,
  },
  {
    id: 'f',
    name: 'F de Snedecor',
    discrete: false,
    params: [
      { key: 'd1', label: 'd₁ (numerador)', default: 5 },
      { key: 'd2', label: 'd₂ (denominador)', default: 10 },
    ],
    pdf: (x, [a, b]) => fPdf(x, a!, b!),
    cdf: (x, [a, b]) => fCdf(x, a!, b!),
    inv: (q, [a, b]) => fInv(q, a!, b!),
    range: () => [0, 5],
    mean: ([, b]) => (b! > 2 ? b! / (b! - 2) : NaN),
    variance: ([a, b]) =>
      b! > 4 ? (2 * b! * b! * (a! + b! - 2)) / (a! * (b! - 2) ** 2 * (b! - 4)) : NaN,
  },
]
