/**
 * Regresiones (spec §17): lineal, polinómica, exponencial, logarítmica y potencial.
 * Las no lineales se ajustan linealizando (como las calculadoras): se reporta r del modelo
 * linealizado y R² sobre los datos originales.
 */
import { formatNumber } from '../core/format'
import { StatsError } from './descriptive'

export type RegressionKind = 'linear' | 'poly' | 'exp' | 'log' | 'power'

export const REGRESSION_NAMES: Record<RegressionKind, string> = {
  linear: 'Lineal  y = a + b·x',
  poly: 'Polinómica',
  exp: 'Exponencial  y = a·e^(b·x)',
  log: 'Logarítmica  y = a + b·ln(x)',
  power: 'Potencial  y = a·x^b',
}

export interface RegressionResult {
  kind: RegressionKind
  /** Coeficientes: lineal/exp/log/power → [a, b]; polinómica → [c0, c1, …, ck]. */
  coef: number[]
  /** r del modelo (linealizado para exp/log/power). NaN en polinómica. */
  r: number
  /** Coeficiente de determinación sobre los datos originales. */
  r2: number
  predict: (x: number) => number
  latex: string
  text: string
  /** Expresión math.js para graficar o exportar. */
  expr: string
}

/** Mínimos cuadrados por QR (Householder): resuelve min ||A·c − y||. */
export function leastSquares(A: number[][], y: number[]): number[] {
  const m = A.length
  const n = A[0]!.length
  if (m < n) throw new StatsError(`Se necesitan al menos ${n} datos`)
  const R = A.map((r) => [...r])
  const b = [...y]
  for (let k = 0; k < n; k++) {
    let norm = 0
    for (let i = k; i < m; i++) norm += R[i]![k]! ** 2
    norm = Math.sqrt(norm)
    if (norm === 0)
      throw new StatsError('Los datos no permiten este ajuste (columnas dependientes)')
    const alpha = R[k]![k]! > 0 ? -norm : norm
    const v = new Array<number>(m).fill(0)
    v[k] = R[k]![k]! - alpha
    for (let i = k + 1; i < m; i++) v[i] = R[i]![k]!
    const vv = v.reduce((a, x) => a + x * x, 0)
    if (vv === 0) continue
    for (let j = k; j < n; j++) {
      let s = 0
      for (let i = k; i < m; i++) s += v[i]! * R[i]![j]!
      const f = (2 * s) / vv
      for (let i = k; i < m; i++) R[i]![j] = R[i]![j]! - f * v[i]!
    }
    let s = 0
    for (let i = k; i < m; i++) s += v[i]! * b[i]!
    const f = (2 * s) / vv
    for (let i = k; i < m; i++) b[i] = b[i]! - f * v[i]!
  }
  const c = new Array<number>(n).fill(0)
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]!
    for (let j = i + 1; j < n; j++) s -= R[i]![j]! * c[j]!
    if (Math.abs(R[i]![i]!) < 1e-13) throw new StatsError('Los datos no permiten este ajuste')
    c[i] = s / R[i]![i]!
  }
  return c
}

function pearson(xs: number[], ys: number[]): number {
  const n = xs.length
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0
  let sxx = 0
  let syy = 0
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my)
    sxx += (xs[i]! - mx) ** 2
    syy += (ys[i]! - my) ** 2
  }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN
}

function rSquared(xs: number[], ys: number[], f: (x: number) => number): number {
  const my = ys.reduce((a, b) => a + b, 0) / ys.length
  let ssRes = 0
  let ssTot = 0
  for (let i = 0; i < xs.length; i++) {
    ssRes += (ys[i]! - f(xs[i]!)) ** 2
    ssTot += (ys[i]! - my) ** 2
  }
  return ssTot ? 1 - ssRes / ssTot : NaN
}

const N = (v: number) => formatNumber(v, 8)

/** «+ 3x» / «− 3x» */
function term(c: number, body: string, first: boolean): { latex: string; text: string } {
  const f = N(Math.abs(c))
  const sign = c < 0 ? '-' : first ? '' : '+'
  const signT = c < 0 ? (first ? '−' : ' − ') : first ? '' : ' + '
  return {
    latex: `${sign}${f.latex}${body}`,
    text: `${signT}${f.text}${body.replace(/\^\{(\d+)\}/g, '^$1')}`,
  }
}

export function regression(
  kind: RegressionKind,
  xs: number[],
  ys: number[],
  degree = 2,
): RegressionResult {
  const pairs = xs
    .map((x, i) => [x, ys[i]!] as const)
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  const X = pairs.map(([x]) => x)
  const Y = pairs.map(([, y]) => y)
  if (X.length < 2) throw new StatsError('Se necesitan al menos 2 pares de datos')

  const lin = (u: number[], v: number[]) =>
    leastSquares(
      u.map((x) => [1, x]),
      v,
    )

  switch (kind) {
    case 'linear': {
      const [a, b] = lin(X, Y) as [number, number]
      const predict = (x: number) => a + b * x
      const t = term(b, 'x', false)
      return {
        kind,
        coef: [a, b],
        r: pearson(X, Y),
        r2: rSquared(X, Y, predict),
        predict,
        latex: `y=${N(a).latex}${t.latex}`,
        text: `y = ${N(a).text}${t.text}`,
        expr: `${a} + ${b} * x`,
      }
    }
    case 'poly': {
      if (!Number.isInteger(degree) || degree < 2 || degree > 6)
        throw new StatsError('El grado debe estar entre 2 y 6')
      if (X.length <= degree)
        throw new StatsError(`Para grado ${degree} se necesitan al menos ${degree + 1} datos`)
      // Escalar x mejora el condicionamiento; luego se des-escalan los coeficientes.
      const s = Math.max(...X.map(Math.abs)) || 1
      const cs = leastSquares(
        X.map((x) => Array.from({ length: degree + 1 }, (_, k) => (x / s) ** k)),
        Y,
      )
      const coef = cs.map((c, k) => c / s ** k)
      const predict = (x: number) => coef.reduceRight((acc, c) => acc * x + c, 0)
      let latex = ''
      let text = ''
      for (let k = degree; k >= 0; k--) {
        const body = k === 0 ? '' : k === 1 ? 'x' : `x^{${k}}`
        const t = term(coef[k]!, body, k === degree)
        latex += t.latex
        text += t.text
      }
      return {
        kind,
        coef,
        r: NaN,
        r2: rSquared(X, Y, predict),
        predict,
        latex: `y=${latex}`,
        text: `y = ${text}`,
        expr: coef.map((c, k) => `${c} * x^${k}`).join(' + '),
      }
    }
    case 'exp': {
      if (Y.some((y) => y <= 0))
        throw new StatsError('La regresión exponencial necesita todos los valores de y positivos')
      const [la, b] = lin(X, Y.map(Math.log)) as [number, number]
      const a = Math.exp(la)
      const predict = (x: number) => a * Math.exp(b * x)
      return {
        kind,
        coef: [a, b],
        r: pearson(X, Y.map(Math.log)),
        r2: rSquared(X, Y, predict),
        predict,
        latex: `y=${N(a).latex}\\cdot e^{${N(b).latex}x}`,
        text: `y = ${N(a).text}·e^(${N(b).text}x)`,
        expr: `${a} * exp(${b} * x)`,
      }
    }
    case 'log': {
      if (X.some((x) => x <= 0))
        throw new StatsError('La regresión logarítmica necesita todos los valores de x positivos')
      const [a, b] = lin(X.map(Math.log), Y) as [number, number]
      const predict = (x: number) => a + b * Math.log(x)
      const t = term(b, '\\ln x', false)
      return {
        kind,
        coef: [a, b],
        r: pearson(X.map(Math.log), Y),
        r2: rSquared(X, Y, predict),
        predict,
        latex: `y=${N(a).latex}${t.latex}`,
        text: `y = ${N(a).text}${t.text.replace('\\ln x', '·ln(x)')}`,
        expr: `${a} + ${b} * log(x)`,
      }
    }
    case 'power': {
      if (X.some((x) => x <= 0) || Y.some((y) => y <= 0)) {
        throw new StatsError('La regresión potencial necesita x e y positivos')
      }
      const [la, b] = lin(X.map(Math.log), Y.map(Math.log)) as [number, number]
      const a = Math.exp(la)
      const predict = (x: number) => a * Math.pow(x, b)
      return {
        kind,
        coef: [a, b],
        r: pearson(X.map(Math.log), Y.map(Math.log)),
        r2: rSquared(X, Y, predict),
        predict,
        latex: `y=${N(a).latex}\\cdot x^{${N(b).latex}}`,
        text: `y = ${N(a).text}·x^${N(b).text}`,
        expr: `${a} * x^(${b})`,
      }
    }
  }
}
