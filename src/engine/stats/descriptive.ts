/**
 * Estadística descriptiva (spec §17) de una y dos variables, con frecuencias opcionales.
 * Cuartiles por el método de las calculadoras científicas: Q1 y Q3 son las medianas de la
 * mitad inferior y superior, sin incluir la mediana cuando n es impar.
 */

export class StatsError extends Error {
  override name = 'StatsError'
}

export interface OneVarStats {
  n: number
  sum: number
  sumSq: number
  mean: number
  /** Varianza poblacional σ². */
  varPop: number
  /** Varianza muestral s². */
  varSample: number
  /** Desviación típica poblacional σ. */
  sdPop: number
  /** Desviación típica muestral s. */
  sdSample: number
  min: number
  q1: number
  median: number
  q3: number
  max: number
  range: number
  iqr: number
  /** Moda(s): valores con mayor frecuencia (vacío si todos aparecen igual). */
  modes: number[]
}

/** Expande datos con frecuencias a una lista ordenada. */
function expand(xs: number[], freq?: number[]): number[] {
  if (!freq) return [...xs]
  if (freq.length !== xs.length)
    throw new StatsError('Datos y frecuencias deben tener el mismo tamaño')
  const out: number[] = []
  xs.forEach((x, i) => {
    const f = freq[i]!
    if (!Number.isInteger(f) || f < 0) throw new StatsError('Las frecuencias deben ser enteros ≥ 0')
    for (let k = 0; k < f; k++) out.push(x)
  })
  return out
}

function medianOf(sorted: number[]): number {
  const n = sorted.length
  if (!n) return NaN
  const m = Math.floor(n / 2)
  return n % 2 ? sorted[m]! : (sorted[m - 1]! + sorted[m]!) / 2
}

export function oneVar(xs: number[], freq?: number[]): OneVarStats {
  const data = expand(xs, freq).filter(Number.isFinite)
  const n = data.length
  if (n === 0) throw new StatsError('No hay datos')
  const sorted = [...data].sort((a, b) => a - b)
  const sum = data.reduce((a, b) => a + b, 0)
  const mean = sum / n
  // Varianza con dos pasadas (estable).
  const ss = data.reduce((a, x) => a + (x - mean) ** 2, 0)
  const varPop = ss / n
  const varSample = n > 1 ? ss / (n - 1) : NaN
  const half = Math.floor(n / 2)
  const lower = sorted.slice(0, half)
  const upper = sorted.slice(n % 2 ? half + 1 : half)
  const q1 = n > 1 ? medianOf(lower) : sorted[0]!
  const q3 = n > 1 ? medianOf(upper) : sorted[0]!
  const counts = new Map<number, number>()
  for (const x of data) counts.set(x, (counts.get(x) ?? 0) + 1)
  const maxCount = Math.max(...counts.values())
  // Sin moda si todos los valores se repiten lo mismo (y hay más de uno distinto).
  const noMode = counts.size > 1 && [...counts.values()].every((c) => c === maxCount)
  const modes = noMode
    ? []
    : [...counts.entries()]
        .filter(([, c]) => c === maxCount)
        .map(([x]) => x)
        .sort((a, b) => a - b)
  return {
    n,
    sum,
    sumSq: data.reduce((a, x) => a + x * x, 0),
    mean,
    varPop,
    varSample,
    sdPop: Math.sqrt(varPop),
    sdSample: Math.sqrt(varSample),
    min: sorted[0]!,
    q1,
    median: medianOf(sorted),
    q3,
    max: sorted[n - 1]!,
    range: sorted[n - 1]! - sorted[0]!,
    iqr: q3 - q1,
    modes,
  }
}

export interface FrequencyRow {
  value: number
  abs: number
  rel: number
  cumAbs: number
  cumRel: number
}

/** Tabla de frecuencias por valor (datos discretos). */
export function frequencyTable(xs: number[]): FrequencyRow[] {
  const data = xs.filter(Number.isFinite)
  const n = data.length
  const counts = new Map<number, number>()
  for (const x of data) counts.set(x, (counts.get(x) ?? 0) + 1)
  let cum = 0
  return [...counts.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([value, abs]) => {
      cum += abs
      return { value, abs, rel: abs / n, cumAbs: cum, cumRel: cum / n }
    })
}

export interface Bin {
  lo: number
  hi: number
  count: number
}

/** Clases para histograma. Sin ancho, usa la regla de Sturges con un ancho «redondo». */
export function histogramBins(xs: number[], width?: number, start?: number): Bin[] {
  const data = xs.filter(Number.isFinite)
  if (!data.length) throw new StatsError('No hay datos')
  const min = Math.min(...data)
  const max = Math.max(...data)
  let w = width
  if (!w || w <= 0) {
    const k = Math.ceil(Math.log2(data.length) + 1)
    const raw = (max - min || 1) / k
    const mag = Math.pow(10, Math.floor(Math.log10(raw)))
    const norm = raw / mag
    w = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag
  }
  const s = start ?? Math.floor(min / w) * w
  // Clases [lo, hi): la que contiene al máximo es la última.
  const count = Math.floor((max - s) / w + 1e-9) + 1
  if (count > 500) throw new StatsError('Demasiadas clases: aumenta el ancho')
  const bins: Bin[] = Array.from({ length: count }, (_, i) => ({
    lo: s + i * w!,
    hi: s + (i + 1) * w!,
    count: 0,
  }))
  for (const x of data) {
    const i = Math.min(count - 1, Math.floor((x - s) / w + 1e-12))
    if (i >= 0) bins[i]!.count++
  }
  return bins
}

export interface TwoVarStats {
  n: number
  meanX: number
  meanY: number
  sdX: number
  sdY: number
  /** Covarianza poblacional y muestral. */
  covPop: number
  covSample: number
  /** Coeficiente de correlación de Pearson. */
  r: number
  sumX: number
  sumY: number
  sumXY: number
  sumX2: number
  sumY2: number
}

export function twoVar(xs: number[], ys: number[]): TwoVarStats {
  if (xs.length !== ys.length) throw new StatsError('X e Y deben tener el mismo número de datos')
  const pairs = xs
    .map((x, i) => [x, ys[i]!] as const)
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  const n = pairs.length
  if (n < 2) throw new StatsError('Se necesitan al menos 2 pares de datos')
  const meanX = pairs.reduce((a, [x]) => a + x, 0) / n
  const meanY = pairs.reduce((a, [, y]) => a + y, 0) / n
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const [x, y] of pairs) {
    sxx += (x - meanX) ** 2
    syy += (y - meanY) ** 2
    sxy += (x - meanX) * (y - meanY)
  }
  return {
    n,
    meanX,
    meanY,
    sdX: Math.sqrt(sxx / n),
    sdY: Math.sqrt(syy / n),
    covPop: sxy / n,
    covSample: sxy / (n - 1),
    r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : NaN,
    sumX: pairs.reduce((a, [x]) => a + x, 0),
    sumY: pairs.reduce((a, [, y]) => a + y, 0),
    sumXY: pairs.reduce((a, [x, y]) => a + x * y, 0),
    sumX2: pairs.reduce((a, [x]) => a + x * x, 0),
    sumY2: pairs.reduce((a, [, y]) => a + y * y, 0),
  }
}
