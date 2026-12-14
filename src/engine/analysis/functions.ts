/**
 * Análisis de funciones y = f(x) en un intervalo: raíces, extremos, intersecciones,
 * corte con el eje Y, tangente/normal, tabla de valores y muestreo para graficar.
 */
import { brentMinimize, brentRoot, clean, derivative, NumericError, type RealFn } from './numeric'

export interface Point {
  x: number
  y: number
}

export interface Extremum extends Point {
  kind: 'max' | 'min'
}

const DEFAULT_SAMPLES = 1000

function sample(f: RealFn, a: number, b: number, n: number): { xs: number[]; ys: number[] } {
  const xs: number[] = []
  const ys: number[] = []
  for (let i = 0; i <= n; i++) {
    const x = a + ((b - a) * i) / n
    xs.push(x)
    ys.push(f(x))
  }
  return { xs, ys }
}

/** Escala típica de |f| en el intervalo (mediana de los valores finitos). */
function typicalScale(ys: number[]): number {
  const finite = ys
    .filter(Number.isFinite)
    .map(Math.abs)
    .sort((p, q) => p - q)
  if (finite.length === 0) return 1
  return Math.max(1, finite[Math.floor(finite.length / 2)]!)
}

function dedupe<T extends { x: number }>(items: T[], tol: number): T[] {
  const sorted = [...items].sort((p, q) => p.x - q.x)
  const out: T[] = []
  for (const it of sorted) {
    if (out.length === 0 || Math.abs(it.x - out[out.length - 1]!.x) > tol) out.push(it)
  }
  return out
}

/** ¿Es f continua en x? (descarta asíntotas verticales detectadas como raíz o extremo) */
function isContinuousAt(f: RealFn, x: number, width: number): boolean {
  const y = f(x)
  if (!Number.isFinite(y)) return false
  const h = Math.max(1e-9, width * 1e-7)
  const y1 = f(x - h)
  const y2 = f(x + h)
  if (!Number.isFinite(y1) || !Number.isFinite(y2)) return false
  const tol = 1e-3 * Math.max(1, Math.abs(y))
  return Math.abs(y1 - y) <= tol && Math.abs(y2 - y) <= tol
}

/** Raíces de f en [a, b]: cambios de signo + raíces dobles (tangentes al eje). */
export function findRoots(f: RealFn, a: number, b: number, n = DEFAULT_SAMPLES): number[] {
  const { xs, ys } = sample(f, a, b, n)
  const scale = typicalScale(ys)
  const width = b - a
  const roots: number[] = []
  for (let i = 0; i < n; i++) {
    const x0 = xs[i]!
    const x1 = xs[i + 1]!
    const y0 = ys[i]!
    const y1 = ys[i + 1]!
    if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue
    if (y0 === 0) {
      roots.push(x0)
      continue
    }
    if (y0 * y1 < 0) {
      try {
        const r = brentRoot(f, x0, x1)
        if (Math.abs(f(r)) <= 1e-8 * scale && isContinuousAt(f, r, width)) roots.push(r)
      } catch {
        /* sin raíz */
      }
    }
  }
  if (ys[n] === 0) roots.push(xs[n]!)

  // Raíces dobles: mínimos locales de |f| muy cercanos a 0 sin cambio de signo.
  for (let i = 1; i < n; i++) {
    const yPrev = ys[i - 1]!
    const y = ys[i]!
    const yNext = ys[i + 1]!
    if (![yPrev, y, yNext].every(Number.isFinite)) continue
    if (yPrev * y <= 0 || y * yNext <= 0) continue
    if (Math.abs(y) <= Math.abs(yPrev) && Math.abs(y) <= Math.abs(yNext)) {
      const m = brentMinimize((x) => Math.abs(f(x)), xs[i - 1]!, xs[i + 1]!)
      if (Math.abs(f(m)) <= 1e-10 * scale && isContinuousAt(f, m, width)) roots.push(m)
    }
  }
  return dedupe(
    roots.map((x) => ({ x })),
    width * 1e-7,
  ).map((r) => clean(r.x, width))
}

/**
 * La minimización solo da ~8 cifras en x (el mínimo es plano). Si f es derivable,
 * se refina buscando la raíz de f' alrededor de m.
 */
function refineCritical(f: RealFn, m: number, h: number): number {
  try {
    const df = (x: number) => derivative(f, x, 1)
    const a = m - h
    const b = m + h
    const da = df(a)
    const db = df(b)
    if (da * db < 0) return brentRoot(df, a, b, 1e-15)
  } catch {
    /* no derivable (p. ej. |x|): se queda la estimación por minimización */
  }
  return m
}

/** Máximos y mínimos locales de f en el interior de [a, b]. */
export function findExtrema(f: RealFn, a: number, b: number, n = DEFAULT_SAMPLES): Extremum[] {
  const { xs, ys } = sample(f, a, b, n)
  const width = b - a
  const out: Extremum[] = []
  for (let i = 1; i < n; i++) {
    const yPrev = ys[i - 1]!
    const y = ys[i]!
    const yNext = ys[i + 1]!
    if (![yPrev, y, yNext].every(Number.isFinite)) continue
    let kind: 'max' | 'min' | null = null
    if (y >= yPrev && y >= yNext && (y > yPrev || y > yNext)) kind = 'max'
    else if (y <= yPrev && y <= yNext && (y < yPrev || y < yNext)) kind = 'min'
    if (!kind) continue
    const g = kind === 'max' ? (x: number) => -f(x) : f
    let m = brentMinimize(g, xs[i - 1]!, xs[i + 1]!)
    m = refineCritical(f, m, xs[i + 1]! - xs[i]!)
    if (!isContinuousAt(f, m, width)) continue
    out.push({ kind, x: m, y: f(m) })
  }
  return dedupe(out, width * 1e-7).map((e) => ({
    kind: e.kind,
    x: clean(e.x, width),
    y: clean(e.y, 1),
  }))
}

/** Puntos de intersección de f y g en [a, b]. */
export function findIntersections(
  f: RealFn,
  g: RealFn,
  a: number,
  b: number,
  n = DEFAULT_SAMPLES,
): Point[] {
  const h = (x: number) => f(x) - g(x)
  return findRoots(h, a, b, n).map((x) => ({ x, y: clean(f(x), 1) }))
}

/** Corte con el eje Y: (0, f(0)), o null si f no está definida en 0. */
export function yIntercept(f: RealFn): Point | null {
  const y = f(0)
  return Number.isFinite(y) ? { x: 0, y: clean(y, 1) } : null
}

export interface TangentInfo {
  x0: number
  y0: number
  /** Pendiente de la tangente (f'(x0)). */
  slope: number
  /** Ordenada al origen de la tangente: y = slope·x + intercept. */
  intercept: number
  /** Normal: pendiente y ordenada; null si la tangente es horizontal (normal vertical x = x0). */
  normal: { slope: number; intercept: number } | null
}

export function tangentAt(f: RealFn, x0: number): TangentInfo {
  const y0 = f(x0)
  if (!Number.isFinite(y0)) throw new NumericError('La función no está definida en el punto')
  const m = clean(derivative(f, x0, 1), 1)
  const normal = m === 0 ? null : { slope: clean(-1 / m, 1), intercept: clean(y0 + x0 / m, 1) }
  return { x0, y0: clean(y0, 1), slope: m, intercept: clean(y0 - m * x0, 1), normal }
}

export interface TableRow {
  x: number
  y: number[]
}

/** Tabla de valores de una o varias funciones. Máximo 1000 filas. */
export function valueTable(fns: RealFn[], start: number, end: number, step: number): TableRow[] {
  if (!(step > 0)) throw new NumericError('El paso debe ser positivo')
  if (end < start) throw new NumericError('El final debe ser mayor o igual que el inicio')
  const count = Math.floor((end - start) / step + 1e-9) + 1
  if (count > 1000) throw new NumericError('Demasiadas filas (máximo 1000): aumenta el paso')
  const rows: TableRow[] = []
  for (let k = 0; k < count; k++) {
    const x = clean(start + k * step, step)
    rows.push({ x, y: fns.map((f) => f(x)) })
  }
  return rows
}

/**
 * Muestreo para graficar: devuelve tramos continuos (polilíneas). Corta en valores no
 * finitos y en saltos que persisten al refinar (asíntotas como tan x o 1/x).
 */
export function sampleForPlot(
  f: RealFn,
  xmin: number,
  xmax: number,
  ymin: number,
  ymax: number,
  n = 800,
): Point[][] {
  const H = ymax - ymin
  const jump = H * 0.5
  const clampY = (y: number) => Math.max(ymin - 10 * H, Math.min(ymax + 10 * H, y))
  const segments: Point[][] = []
  let current: Point[] = []
  const flush = () => {
    if (current.length > 1) segments.push(current)
    current = []
  }
  const pushPt = (x: number, y: number) => current.push({ x, y: clampY(y) })

  /** ¿Hay una discontinuidad entre (x0,y0) y (x1,y1)? Refina por bisección. */
  const discontinuous = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    depth: number,
  ): boolean => {
    if (Math.abs(y1 - y0) <= jump) return false
    if (depth > 14) return true
    const xm = 0.5 * (x0 + x1)
    const ym = f(xm)
    if (!Number.isFinite(ym)) return true
    return discontinuous(x0, y0, xm, ym, depth + 1) || discontinuous(xm, ym, x1, y1, depth + 1)
  }

  let px = NaN
  let py = NaN
  for (let i = 0; i <= n; i++) {
    const x = xmin + ((xmax - xmin) * i) / n
    const y = f(x)
    if (!Number.isFinite(y)) {
      flush()
      px = NaN
      py = NaN
      continue
    }
    if (Number.isFinite(py) && discontinuous(px, py, x, y, 0)) {
      flush()
    } else if (Number.isFinite(py) && Math.abs(y - py) > H / 50) {
      // Tramo empinado pero continuo: añadir puntos intermedios para suavizar.
      const steps = Math.min(20, Math.ceil(Math.abs(y - py) / (H / 50)))
      for (let s = 1; s < steps; s++) {
        const xs = px + ((x - px) * s) / steps
        const ys = f(xs)
        if (Number.isFinite(ys)) pushPt(xs, ys)
      }
    }
    pushPt(x, y)
    px = x
    py = y
  }
  flush()
  return segments
}

export interface LimitResult {
  /** Estimación del límite (NaN si no existe o diverge). */
  value: number
  left: number
  right: number
  /** «existe», «diverge», «laterales distintos». */
  status: 'exists' | 'infinite' | 'different' | 'unknown'
  /** Tabla de aproximación: x → a por la izquierda y por la derecha. */
  table: Array<{ h: number; left: number; right: number }>
}

/** Límite de f cuando x → a mediante tabla de valores (spec §7). */
export function limitAt(f: RealFn, a: number): LimitResult {
  const scale = Math.max(1, Math.abs(a))
  const table: LimitResult['table'] = []
  for (let k = 1; k <= 7; k++) {
    const h = scale * 10 ** -k
    table.push({ h, left: f(a - h), right: f(a + h) })
  }
  // Extrapolación sencilla: los valores con h = 1e-5…1e-7 (evitando cancelación numérica).
  const pick = (side: 'left' | 'right') => {
    const vals = table.slice(3, 6).map((r) => r[side])
    if (vals.some((v) => !Number.isFinite(v))) return NaN
    return vals[vals.length - 1]!
  }
  const left = pick('left')
  const right = pick('right')
  const growing = (side: 'left' | 'right') => {
    const v = table.map((r) => Math.abs(r[side]))
    return v[6]! > 1e5 && v[6]! > 50 * v[2]!
  }
  if (growing('left') && growing('right')) {
    return { value: NaN, left: NaN, right: NaN, status: 'infinite', table }
  }
  if (!Number.isFinite(left) || !Number.isFinite(right))
    return { value: NaN, left, right, status: 'unknown', table }
  const tol = 1e-4 * Math.max(1, Math.abs(left), Math.abs(right))
  if (Math.abs(left - right) > tol)
    return { value: NaN, left: clean(left), right: clean(right), status: 'different', table }
  const v = clean((left + right) / 2, 1)
  // Redondeo a 8 cifras: la tabla tiene una precisión limitada.
  return {
    value: Number(v.toPrecision(8)),
    left: clean(left),
    right: clean(right),
    status: 'exists',
    table,
  }
}

/** Máximo y mínimo absolutos de f en [a, b] (optimización: extremos interiores y extremos del intervalo). */
export function absoluteExtrema(
  f: RealFn,
  a: number,
  b: number,
): { max: Point | null; min: Point | null } {
  const candidates: Point[] = []
  for (const x of [a, b]) {
    const y = f(x)
    if (Number.isFinite(y)) candidates.push({ x, y })
  }
  for (const e of findExtrema(f, a, b)) candidates.push({ x: e.x, y: e.y })
  if (!candidates.length) return { max: null, min: null }
  const max = candidates.reduce((p, q) => (q.y > p.y ? q : p))
  const min = candidates.reduce((p, q) => (q.y < p.y ? q : p))
  return { max: { x: clean(max.x), y: clean(max.y) }, min: { x: clean(min.x), y: clean(min.y) } }
}

/**
 * Muestreo de una curva paramétrica (x(t), y(t)) para graficar. Corta el trazo en valores no
 * finitos o saltos grandes respecto a la ventana.
 */
export function sampleParametric(
  x: RealFn,
  y: RealFn,
  t0: number,
  t1: number,
  win: { xmin: number; xmax: number; ymin: number; ymax: number },
  n = 1500,
): Point[][] {
  const W = win.xmax - win.xmin
  const H = win.ymax - win.ymin
  const segs: Point[][] = []
  let cur: Point[] = []
  let prev: Point | null = null
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n
    const px = x(t)
    const py = y(t)
    if (!Number.isFinite(px) || !Number.isFinite(py)) {
      if (cur.length > 1) segs.push(cur)
      cur = []
      prev = null
      continue
    }
    const p = {
      x: Math.max(win.xmin - 10 * W, Math.min(win.xmax + 10 * W, px)),
      y: Math.max(win.ymin - 10 * H, Math.min(win.ymax + 10 * H, py)),
    }
    if (prev && (Math.abs(p.x - prev.x) > W * 2 || Math.abs(p.y - prev.y) > H * 2)) {
      if (cur.length > 1) segs.push(cur)
      cur = []
    }
    cur.push(p)
    prev = p
  }
  if (cur.length > 1) segs.push(cur)
  return segs
}
