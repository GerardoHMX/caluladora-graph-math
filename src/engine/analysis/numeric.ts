/**
 * Métodos numéricos básicos. Todas las funciones trabajan sobre f: ℝ → ℝ y devuelven NaN
 * (o lanzan NumericError) cuando no hay resultado fiable.
 */

export type RealFn = (x: number) => number

export class NumericError extends Error {
  override name = 'NumericError'
}

const EPS = Number.EPSILON

/** Raíz de f en [a, b] con cambio de signo (método de Brent). */
export function brentRoot(f: RealFn, a: number, b: number, tol = 1e-14, maxIter = 200): number {
  let fa = f(a)
  let fb = f(b)
  if (fa === 0) return a
  if (fb === 0) return b
  if (!(fa * fb < 0)) throw new NumericError('No hay cambio de signo en el intervalo')
  let c = a
  let fc = fa
  let d = b - a
  let e = d
  for (let iter = 0; iter < maxIter; iter++) {
    if (fb * fc > 0) {
      c = a
      fc = fa
      d = b - a
      e = d
    }
    if (Math.abs(fc) < Math.abs(fb)) {
      a = b
      b = c
      c = a
      fa = fb
      fb = fc
      fc = fa
    }
    const tol1 = 2 * EPS * Math.abs(b) + 0.5 * tol
    const xm = 0.5 * (c - b)
    if (Math.abs(xm) <= tol1 || fb === 0) return b
    if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
      const s = fb / fa
      let p: number
      let q: number
      if (a === c) {
        p = 2 * xm * s
        q = 1 - s
      } else {
        const qq = fa / fc
        const r = fb / fc
        p = s * (2 * xm * qq * (qq - r) - (b - a) * (r - 1))
        q = (qq - 1) * (r - 1) * (s - 1)
      }
      if (p > 0) q = -q
      p = Math.abs(p)
      const min1 = 3 * xm * q - Math.abs(tol1 * q)
      const min2 = Math.abs(e * q)
      if (2 * p < Math.min(min1, min2)) {
        e = d
        d = p / q
      } else {
        d = xm
        e = d
      }
    } else {
      d = xm
      e = d
    }
    a = b
    fa = fb
    b += Math.abs(d) > tol1 ? d : xm > 0 ? tol1 : -tol1
    fb = f(b)
  }
  return b
}

/** Mínimo de f en [a, b] (método de Brent: sección áurea + interpolación parabólica). */
export function brentMinimize(f: RealFn, a: number, b: number, tol = 1e-12, maxIter = 300): number {
  const CGOLD = 0.381966011250105
  let x = a + CGOLD * (b - a)
  let w = x
  let v = x
  let fx = f(x)
  let fw = fx
  let fv = fx
  let d = 0
  let e = 0
  for (let iter = 0; iter < maxIter; iter++) {
    const xm = 0.5 * (a + b)
    const tol1 = tol * Math.abs(x) + 1e-15
    const tol2 = 2 * tol1
    if (Math.abs(x - xm) <= tol2 - 0.5 * (b - a)) return x
    let useGolden = true
    if (Math.abs(e) > tol1) {
      const r = (x - w) * (fx - fv)
      let q = (x - v) * (fx - fw)
      let p = (x - v) * q - (x - w) * r
      q = 2 * (q - r)
      if (q > 0) p = -p
      q = Math.abs(q)
      const etemp = e
      e = d
      if (!(Math.abs(p) >= Math.abs(0.5 * q * etemp) || p <= q * (a - x) || p >= q * (b - x))) {
        d = p / q
        const u = x + d
        if (u - a < tol2 || b - u < tol2) d = xm - x >= 0 ? tol1 : -tol1
        useGolden = false
      }
    }
    if (useGolden) {
      e = x >= xm ? a - x : b - x
      d = CGOLD * e
    }
    const u = Math.abs(d) >= tol1 ? x + d : x + (d >= 0 ? tol1 : -tol1)
    const fu = f(u)
    if (fu <= fx) {
      if (u >= x) a = x
      else b = x
      v = w
      fv = fw
      w = x
      fw = fx
      x = u
      fx = fu
    } else {
      if (u < x) a = u
      else b = u
      if (fu <= fw || w === x) {
        v = w
        fv = fw
        w = u
        fw = fu
      } else if (fu <= fv || v === x || v === w) {
        v = u
        fv = fu
      }
    }
  }
  return x
}

/**
 * Derivada numérica de orden 1 o 2 en x (extrapolación de Richardson / método de Ridders).
 * Precisión típica: 10–12 cifras para funciones suaves.
 */
export function derivative(f: RealFn, x: number, order: 1 | 2 = 1): number {
  const fx = f(x)
  if (!Number.isFinite(fx)) throw new NumericError('La función no está definida en el punto')
  const ntab = 10
  const con = 1.4
  const con2 = con * con
  const safe = 2
  let h = (order === 1 ? 0.1 : 0.2) * Math.max(1, Math.abs(x))
  const a: number[][] = Array.from({ length: ntab }, () => new Array<number>(ntab).fill(0))
  const diff = (hh: number): number =>
    order === 1 ? (f(x + hh) - f(x - hh)) / (2 * hh) : (f(x + hh) - 2 * fx + f(x - hh)) / (hh * hh)
  a[0]![0] = diff(h)
  let err = Infinity
  let ans = a[0]![0]!
  for (let i = 1; i < ntab; i++) {
    h /= con
    a[0]![i] = diff(h)
    let fac = con2
    for (let j = 1; j <= i; j++) {
      a[j]![i] = (a[j - 1]![i]! * fac - a[j - 1]![i - 1]!) / (fac - 1)
      fac *= con2
      const errt = Math.max(
        Math.abs(a[j]![i]! - a[j - 1]![i]!),
        Math.abs(a[j]![i]! - a[j - 1]![i - 1]!),
      )
      if (errt <= err) {
        err = errt
        ans = a[j]![i]!
      }
    }
    if (Math.abs(a[i]![i]! - a[i - 1]![i - 1]!) >= safe * err) break
  }
  if (!Number.isFinite(ans)) throw new NumericError('No se pudo calcular la derivada en el punto')
  // Si el error estimado es grande respecto al valor, la función probablemente no es derivable.
  if (err > 1e-4 * Math.max(1, Math.abs(ans))) {
    throw new NumericError('La función no parece derivable en ese punto')
  }
  return ans
}

// Nodos y pesos de Gauss–Kronrod 7–15 (constantes publicadas; se redondean a doble).
/* eslint-disable no-loss-of-precision */
const XGK = [
  0.991455371120812639206854697526329, 0.949107912342758524526189684047851,
  0.864864423359769072789712788640926, 0.741531185599394439863864773280788,
  0.58608723546769113029414483825873, 0.405845151377397166906606412076961,
  0.207784955007898467600689403773245, 0,
]
const WGK = [
  0.02293532201052922496373200805897, 0.063092092629978553290700663189204,
  0.104790010322250183839876322541518, 0.140653259715525918745189590510238,
  0.16900472663926790282658342659855, 0.190350578064785409913256402421014,
  0.204432940075298892414161999234649, 0.209482141084727828012999174891714,
]
const WG = [
  0.129484966168869693270611432679082, 0.27970539148927666790146777142378,
  0.381830050505118944950369775488975, 0.417959183673469387755102040816327,
]

/* eslint-enable no-loss-of-precision */

function gk15(f: RealFn, a: number, b: number): { value: number; error: number } {
  const c = 0.5 * (a + b)
  const h = 0.5 * (b - a)
  const fc = f(c)
  let resK = fc * WGK[7]!
  let resG = fc * WG[3]!
  for (let j = 0; j < 7; j++) {
    const dx = h * XGK[j]!
    const f1 = f(c - dx)
    const f2 = f(c + dx)
    resK += WGK[j]! * (f1 + f2)
    if (j % 2 === 1) resG += WG[(j - 1) / 2]! * (f1 + f2)
  }
  return { value: resK * h, error: Math.abs((resK - resG) * h) }
}

/** Integral definida por Gauss–Kronrod adaptativo. */
export function integrate(
  f: RealFn,
  a: number,
  b: number,
  tol = 1e-11,
  maxIntervals = 2000,
): number {
  if (!Number.isFinite(a) || !Number.isFinite(b)) {
    throw new NumericError('Los límites de integración deben ser finitos')
  }
  if (a === b) return 0
  if (a > b) return -integrate(f, b, a, tol, maxIntervals)
  type Seg = { a: number; b: number; value: number; error: number }
  const first = gk15(f, a, b)
  const segs: Seg[] = [{ a, b, ...first }]
  let total = first.value
  let totalErr = first.error
  while (totalErr > Math.max(tol, tol * Math.abs(total)) && segs.length < maxIntervals) {
    // Dividir el segmento con mayor error.
    let worst = 0
    for (let k = 1; k < segs.length; k++) if (segs[k]!.error > segs[worst]!.error) worst = k
    const s = segs[worst]!
    const m = 0.5 * (s.a + s.b)
    const left = gk15(f, s.a, m)
    const right = gk15(f, m, s.b)
    segs.splice(worst, 1, { a: s.a, b: m, ...left }, { a: m, b: s.b, ...right })
    total += left.value + right.value - s.value
    totalErr += left.error + right.error - s.error
  }
  if (!Number.isFinite(total))
    throw new NumericError('La integral no converge (¿asíntota en el intervalo?)')
  if (totalErr > 1e-6 * Math.max(1, Math.abs(total))) {
    throw new NumericError('La integral no converge con precisión suficiente')
  }
  return total
}

/** Redondea valores numéricos ruidosos: 2.9999999999999996 → 3, 1e-17 → 0 (relativo a escala). */
export function clean(x: number, scale = 1): number {
  if (!Number.isFinite(x)) return x
  if (Math.abs(x) < 1e-12 * Math.max(1, Math.abs(scale))) return 0
  const r = Math.round(x)
  if (Math.abs(x - r) < 1e-10 * Math.max(1, Math.abs(x))) return r
  return Number(x.toPrecision(12))
}
