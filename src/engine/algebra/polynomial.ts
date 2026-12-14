/**
 * Polinomios: coeficientes a partir de una expresión y todas sus raíces (reales y complejas).
 */

export interface Cx {
  re: number
  im: number
}

const add = (a: Cx, b: Cx): Cx => ({ re: a.re + b.re, im: a.im + b.im })
const sub = (a: Cx, b: Cx): Cx => ({ re: a.re - b.re, im: a.im - b.im })
const mul = (a: Cx, b: Cx): Cx => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re })
const div = (a: Cx, b: Cx): Cx => {
  const d = b.re * b.re + b.im * b.im
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d }
}
const abs = (a: Cx): number => Math.hypot(a.re, a.im)

/** Evalúa el polinomio (coeficientes en orden ascendente) y su derivada en z (Horner). */
function horner(c: number[], z: Cx): { p: Cx; dp: Cx } {
  let p: Cx = { re: c[c.length - 1]!, im: 0 }
  let dp: Cx = { re: 0, im: 0 }
  for (let k = c.length - 2; k >= 0; k--) {
    dp = add(mul(dp, z), p)
    p = add(mul(p, z), { re: c[k]!, im: 0 })
  }
  return { p, dp }
}

/** Quita coeficientes nulos de mayor grado. Devuelve el grado efectivo. */
export function trimCoefficients(coefs: number[]): number[] {
  const c = [...coefs]
  const scale = Math.max(...c.map(Math.abs), 1)
  while (c.length > 1 && Math.abs(c[c.length - 1]!) <= 1e-14 * scale) c.pop()
  return c
}

/**
 * Raíces de un polinomio con coeficientes reales (orden ascendente: c0 + c1·x + c2·x² …).
 * Método de Aberth–Ehrlich + pulido con Newton. Raíces ordenadas: reales primero (de menor a
 * mayor), luego complejas conjugadas.
 */
export function polynomialRoots(coefs: number[]): Cx[] {
  const c = trimCoefficients(coefs)
  const n = c.length - 1
  if (n < 1) return []

  // Raíces nulas (c0 = 0) se extraen directamente.
  let zeros = 0
  while (zeros < n && c[zeros] === 0) zeros++
  const cc = c.slice(zeros)
  const m = cc.length - 1
  const roots: Cx[] = Array.from({ length: zeros }, () => ({ re: 0, im: 0 }))

  if (m === 1) {
    roots.push({ re: -cc[0]! / cc[1]!, im: 0 })
  } else if (m === 2) {
    const [c0, b, a] = cc as [number, number, number]
    const disc = b * b - 4 * a * c0
    if (disc >= 0) {
      // Fórmula estable (evita cancelación).
      const q = -0.5 * (b + Math.sign(b || 1) * Math.sqrt(disc))
      const r1 = q / a
      const r2 = q !== 0 ? c0 / q : -b / (2 * a)
      roots.push({ re: r1, im: 0 }, { re: r2, im: 0 })
    } else {
      const re = -b / (2 * a)
      const im = Math.sqrt(-disc) / (2 * Math.abs(a))
      roots.push({ re, im }, { re, im: -im })
    }
  } else if (m > 2) {
    roots.push(...aberth(cc))
  }

  return sortRoots(roots.map((r) => cleanRoot(r, cc)))
}

function aberth(c: number[]): Cx[] {
  const n = c.length - 1
  // Cota de Cauchy para el radio inicial.
  const lead = Math.abs(c[n]!)
  const radius = 1 + Math.max(...c.slice(0, n).map((v) => Math.abs(v) / lead))
  let z: Cx[] = Array.from({ length: n }, (_, k) => {
    const ang = (2 * Math.PI * k) / n + 0.4
    return { re: radius * 0.5 * Math.cos(ang), im: radius * 0.5 * Math.sin(ang) }
  })
  for (let iter = 0; iter < 500; iter++) {
    let maxStep = 0
    const next = z.map((zk, k) => {
      const { p, dp } = horner(c, zk)
      if (abs(p) === 0) return zk
      const ratio = div(p, dp)
      let s: Cx = { re: 0, im: 0 }
      for (let j = 0; j < n; j++) {
        if (j === k) continue
        const d = sub(zk, z[j]!)
        if (abs(d) > 0) s = add(s, div({ re: 1, im: 0 }, d))
      }
      const w = div(ratio, sub({ re: 1, im: 0 }, mul(ratio, s)))
      maxStep = Math.max(maxStep, abs(w) / Math.max(1, abs(zk)))
      return sub(zk, w)
    })
    z = next
    if (maxStep < 1e-15) break
  }
  // Pulido con Newton.
  const polished = z.map((zk) => {
    let r = zk
    for (let i = 0; i < 5; i++) {
      const { p, dp } = horner(c, r)
      if (abs(dp) === 0) break
      const step = div(p, dp)
      if (!Number.isFinite(step.re) || !Number.isFinite(step.im)) break
      r = sub(r, step)
    }
    return r
  })
  return clusterMultiple(polished)
}

/**
 * Las raíces múltiples salen como racimos de valores muy próximos (error ~ ε^(1/k)).
 * El promedio del racimo es mucho más preciso: se sustituye cada racimo por su media.
 */
function clusterMultiple(z: Cx[]): Cx[] {
  const used = new Array<boolean>(z.length).fill(false)
  const out: Cx[] = []
  for (let i = 0; i < z.length; i++) {
    if (used[i]) continue
    const group = [i]
    used[i] = true
    for (let j = i + 1; j < z.length; j++) {
      if (!used[j] && abs(sub(z[i]!, z[j]!)) < 1e-5 * Math.max(1, abs(z[i]!))) {
        group.push(j)
        used[j] = true
      }
    }
    const mean = group.reduce<Cx>((acc, k) => add(acc, z[k]!), { re: 0, im: 0 })
    const m: Cx = { re: mean.re / group.length, im: mean.im / group.length }
    for (let k = 0; k < group.length; k++) out.push(m)
  }
  return out
}

/** Limpia ruido numérico: parte imaginaria ínfima → real; enteros y fracciones cercanas. */
function cleanRoot(r: Cx, c: number[]): Cx {
  const scale = Math.max(1, abs(r))
  let { re, im } = r
  if (Math.abs(im) < 1e-9 * scale) {
    // Comprobar que el valor real también es raíz.
    const { p } = horner(c, { re, im: 0 })
    const { p: p2 } = horner(c, r)
    if (abs(p) <= Math.max(abs(p2) * 10, 1e-9)) im = 0
  }
  const snap = (v: number) => {
    const rv = Math.round(v)
    if (Math.abs(v - rv) < 1e-10 * Math.max(1, Math.abs(v))) return rv
    if (Math.abs(v) < 1e-13 * scale) return 0
    return Number(v.toPrecision(13))
  }
  // «+ 0» convierte −0 en 0.
  re = snap(re) + 0
  im = snap(im) + 0
  return { re, im }
}

function sortRoots(roots: Cx[]): Cx[] {
  const real = roots.filter((r) => r.im === 0).sort((a, b) => a.re - b.re)
  const complex = roots.filter((r) => r.im !== 0).sort((a, b) => a.re - b.re || b.im - a.im)
  return [...real, ...complex]
}

/** Raíces reales distintas (sin repetir multiplicidades). */
export function distinctRealRoots(coefs: number[]): number[] {
  const out: number[] = []
  for (const r of polynomialRoots(coefs)) {
    if (r.im !== 0) continue
    if (!out.some((x) => Math.abs(x - r.re) < 1e-9 * Math.max(1, Math.abs(x)))) out.push(r.re)
  }
  return out.sort((a, b) => a - b)
}

/** Evalúa el polinomio real en x. */
export function evalPoly(coefs: number[], x: number): number {
  let y = 0
  for (let k = coefs.length - 1; k >= 0; k--) y = y * x + coefs[k]!
  return y
}
