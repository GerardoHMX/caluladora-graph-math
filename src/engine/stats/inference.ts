/**
 * Inferencia (spec §17): intervalos de confianza y contrastes de hipótesis.
 */
import { StatsError } from './descriptive'
import { chi2Cdf, normalCdf, normalInv, tCdf, tInv } from './distributions'

export type Tail = 'two' | 'left' | 'right'

export const TAIL_LABEL: Record<Tail, string> = {
  two: 'bilateral (≠)',
  left: 'unilateral izquierda (<)',
  right: 'unilateral derecha (>)',
}

export interface IntervalResult {
  method: string
  lower: number
  upper: number
  center: number
  margin: number
  /** Valor crítico usado (z* o t*). */
  critical: number
  df?: number
}

function checkLevel(level: number): void {
  if (!(level > 0 && level < 1))
    throw new StatsError('El nivel de confianza debe estar entre 0 y 1 (p. ej. 0.95)')
}

/** IC para la media con σ conocida (z). */
export function zInterval(mean: number, sigma: number, n: number, level = 0.95): IntervalResult {
  checkLevel(level)
  if (!(sigma > 0) || !(n >= 1)) throw new StatsError('σ y n deben ser positivos')
  const z = normalInv(1 - (1 - level) / 2)
  const margin = (z * sigma) / Math.sqrt(n)
  return {
    method: 'Intervalo z para la media (σ conocida)',
    lower: mean - margin,
    upper: mean + margin,
    center: mean,
    margin,
    critical: z,
  }
}

/** IC para la media con σ desconocida (t de Student, n − 1 g.l.). */
export function tInterval(mean: number, s: number, n: number, level = 0.95): IntervalResult {
  checkLevel(level)
  if (!(s > 0) || !(n >= 2)) throw new StatsError('Se necesitan s > 0 y n ≥ 2')
  const df = n - 1
  const t = tInv(1 - (1 - level) / 2, df)
  const margin = (t * s) / Math.sqrt(n)
  return {
    method: 'Intervalo t para la media (σ desconocida)',
    lower: mean - margin,
    upper: mean + margin,
    center: mean,
    margin,
    critical: t,
    df,
  }
}

/** IC para una proporción (aproximación normal). */
export function propInterval(successes: number, n: number, level = 0.95): IntervalResult {
  checkLevel(level)
  if (!(n >= 1) || successes < 0 || successes > n)
    throw new StatsError('Debe cumplirse 0 ≤ éxitos ≤ n')
  const p = successes / n
  const z = normalInv(1 - (1 - level) / 2)
  const margin = z * Math.sqrt((p * (1 - p)) / n)
  return {
    method: 'Intervalo z para una proporción',
    lower: p - margin,
    upper: p + margin,
    center: p,
    margin,
    critical: z,
  }
}

export interface TestResult {
  method: string
  statistic: number
  /** Nombre del estadístico (z, t, χ²). */
  statName: string
  pValue: number
  df?: number
  tail: Tail
  alpha: number
  reject: boolean
  /** Conclusión en español. */
  conclusion: string
}

function pFromSymmetric(stat: number, cdf: (x: number) => number, tail: Tail): number {
  if (tail === 'left') return cdf(stat)
  if (tail === 'right') return 1 - cdf(stat)
  return 2 * Math.min(cdf(stat), 1 - cdf(stat))
}

function conclude(p: number, alpha: number, h0: string): { reject: boolean; conclusion: string } {
  const reject = p < alpha
  return {
    reject,
    conclusion: reject
      ? `p = ${p.toPrecision(4)} < α = ${alpha}: se rechaza H₀ (${h0}).`
      : `p = ${p.toPrecision(4)} ≥ α = ${alpha}: no hay evidencia suficiente para rechazar H₀ (${h0}).`,
  }
}

/** Contraste z para la media (σ conocida). */
export function zTest(
  mean: number,
  mu0: number,
  sigma: number,
  n: number,
  tail: Tail = 'two',
  alpha = 0.05,
): TestResult {
  if (!(sigma > 0) || !(n >= 1)) throw new StatsError('σ y n deben ser positivos')
  const z = (mean - mu0) / (sigma / Math.sqrt(n))
  const p = pFromSymmetric(z, (x) => normalCdf(x), tail)
  return {
    method: 'Contraste z para la media',
    statistic: z,
    statName: 'z',
    pValue: p,
    tail,
    alpha,
    ...conclude(p, alpha, `μ = ${mu0}`),
  }
}

/** Contraste t para la media (una muestra). */
export function tTest(
  mean: number,
  mu0: number,
  s: number,
  n: number,
  tail: Tail = 'two',
  alpha = 0.05,
): TestResult {
  if (!(s > 0) || !(n >= 2)) throw new StatsError('Se necesitan s > 0 y n ≥ 2')
  const df = n - 1
  const t = (mean - mu0) / (s / Math.sqrt(n))
  const p = pFromSymmetric(t, (x) => tCdf(x, df), tail)
  return {
    method: 'Contraste t para la media',
    statistic: t,
    statName: 't',
    pValue: p,
    df,
    tail,
    alpha,
    ...conclude(p, alpha, `μ = ${mu0}`),
  }
}

/** Contraste t de dos muestras independientes (Welch, varianzas no iguales). */
export function tTest2(
  m1: number,
  s1: number,
  n1: number,
  m2: number,
  s2: number,
  n2: number,
  tail: Tail = 'two',
  alpha = 0.05,
): TestResult {
  if (!(s1 > 0 && s2 > 0 && n1 >= 2 && n2 >= 2))
    throw new StatsError('Se necesitan s > 0 y n ≥ 2 en ambas muestras')
  const v1 = (s1 * s1) / n1
  const v2 = (s2 * s2) / n2
  const t = (m1 - m2) / Math.sqrt(v1 + v2)
  const df = (v1 + v2) ** 2 / (v1 ** 2 / (n1 - 1) + v2 ** 2 / (n2 - 1))
  const p = pFromSymmetric(t, (x) => tCdf(x, df), tail)
  return {
    method: 'Contraste t de dos muestras (Welch)',
    statistic: t,
    statName: 't',
    pValue: p,
    df,
    tail,
    alpha,
    ...conclude(p, alpha, 'μ₁ = μ₂'),
  }
}

/** Contraste z para una proporción. */
export function propTest(
  successes: number,
  n: number,
  p0: number,
  tail: Tail = 'two',
  alpha = 0.05,
): TestResult {
  if (!(p0 > 0 && p0 < 1)) throw new StatsError('p₀ debe estar entre 0 y 1')
  if (!(n >= 1) || successes < 0 || successes > n)
    throw new StatsError('Debe cumplirse 0 ≤ éxitos ≤ n')
  const z = (successes / n - p0) / Math.sqrt((p0 * (1 - p0)) / n)
  const p = pFromSymmetric(z, (x) => normalCdf(x), tail)
  return {
    method: 'Contraste z para una proporción',
    statistic: z,
    statName: 'z',
    pValue: p,
    tail,
    alpha,
    ...conclude(p, alpha, `p = ${p0}`),
  }
}

/** Bondad de ajuste χ²: observados frente a esperados. */
export function chi2Gof(observed: number[], expected: number[], alpha = 0.05): TestResult {
  if (observed.length !== expected.length || observed.length < 2) {
    throw new StatsError('Observados y esperados deben tener el mismo tamaño (≥ 2)')
  }
  if (expected.some((e) => !(e > 0)))
    throw new StatsError('Los valores esperados deben ser positivos')
  const chi = observed.reduce((a, o, i) => a + (o - expected[i]!) ** 2 / expected[i]!, 0)
  const df = observed.length - 1
  const p = 1 - chi2Cdf(chi, df)
  return {
    method: 'Bondad de ajuste χ²',
    statistic: chi,
    statName: 'χ²',
    pValue: p,
    df,
    tail: 'right',
    alpha,
    ...conclude(p, alpha, 'los datos siguen la distribución esperada'),
  }
}
