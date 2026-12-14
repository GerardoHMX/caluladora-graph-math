/**
 * Simulaciones aleatorias educativas (spec §18) con generador reproducible (semilla).
 */
import { StatsError } from './descriptive'

/** Generador mulberry32: rápido y reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function newSeed(): number {
  return Math.floor(Math.random() * 2 ** 31)
}

function checkCount(n: number): void {
  if (!Number.isInteger(n) || n < 1 || n > 100000)
    throw new StatsError('El número de repeticiones debe estar entre 1 y 100 000')
}

/** Lanzar `dice` dados de `faces` caras `n` veces; devuelve la suma de cada lanzamiento. */
export function rollDice(n: number, dice = 1, faces = 6, seed = newSeed()): number[] {
  checkCount(n)
  if (!Number.isInteger(dice) || dice < 1 || dice > 20) throw new StatsError('Entre 1 y 20 dados')
  if (!Number.isInteger(faces) || faces < 2 || faces > 100)
    throw new StatsError('Entre 2 y 100 caras')
  const r = rng(seed)
  return Array.from({ length: n }, () => {
    let s = 0
    for (let d = 0; d < dice; d++) s += 1 + Math.floor(r() * faces)
    return s
  })
}

/** Lanzar una moneda n veces: 1 = cara, 0 = cruz. */
export function flipCoins(n: number, seed = newSeed()): number[] {
  checkCount(n)
  const r = rng(seed)
  return Array.from({ length: n }, () => (r() < 0.5 ? 1 : 0))
}

/** Enteros aleatorios uniformes en [lo, hi]. */
export function randomInts(n: number, lo: number, hi: number, seed = newSeed()): number[] {
  checkCount(n)
  if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi < lo)
    throw new StatsError('Límites enteros con mínimo ≤ máximo')
  const r = rng(seed)
  return Array.from({ length: n }, () => lo + Math.floor(r() * (hi - lo + 1)))
}

/** Muestra normal N(μ, σ) por Box–Muller. */
export function normalSample(n: number, mu = 0, sigma = 1, seed = newSeed()): number[] {
  checkCount(n)
  if (!(sigma > 0)) throw new StatsError('σ debe ser positiva')
  const r = rng(seed)
  return Array.from({ length: n }, () => {
    const u1 = Math.max(r(), 1e-300)
    const u2 = r()
    return mu + sigma * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2)
  })
}
