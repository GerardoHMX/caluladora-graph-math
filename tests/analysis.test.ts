import { describe, expect, it } from 'vitest'
import {
  findExtrema,
  findIntersections,
  findRoots,
  sampleForPlot,
  tangentAt,
  valueTable,
  yIntercept,
} from '../src/engine'

describe('Análisis de funciones (spec §3)', () => {
  it('intersecciones de y = x² − 4 e y = x + 2: (−2, 0) y (3, 5)', () => {
    const pts = findIntersections(
      (x) => x * x - 4,
      (x) => x + 2,
      -10,
      10,
    )
    expect(pts).toEqual([
      { x: -2, y: 0 },
      { x: 3, y: 5 },
    ])
  })

  it('raíces de x² − 4', () => {
    expect(findRoots((x) => x * x - 4, -10, 10)).toEqual([-2, 2])
  })

  it('raíz doble de (x − 1)²', () => {
    expect(findRoots((x) => (x - 1) ** 2, -10, 10)).toEqual([1])
  })

  it('1/x no tiene raíces (la asíntota no cuenta)', () => {
    expect(findRoots((x) => 1 / x, -5, 5)).toEqual([])
  })

  it('tan x: raíces en múltiplos de π, sin asíntotas', () => {
    const r = findRoots(Math.tan, -4, 4)
    expect(r.length).toBe(3)
    expect(r[0]).toBeCloseTo(-Math.PI, 9)
    expect(r[1]).toBe(0)
    expect(r[2]).toBeCloseTo(Math.PI, 9)
  })

  it('extremos de x³ − 3x: máx (−1, 2), mín (1, −2)', () => {
    expect(findExtrema((x) => x ** 3 - 3 * x, -5, 5)).toEqual([
      { kind: 'max', x: -1, y: 2 },
      { kind: 'min', x: 1, y: -2 },
    ])
  })

  it('mínimo de x² − 4 en (0, −4)', () => {
    expect(findExtrema((x) => x * x - 4, -10, 10)).toEqual([{ kind: 'min', x: 0, y: -4 }])
  })

  it('1/x² no reporta un máximo falso en la asíntota', () => {
    expect(findExtrema((x) => 1 / (x * x), -3, 3)).toEqual([])
  })

  it('corte con eje Y', () => {
    expect(yIntercept((x) => x * x - 4)).toEqual({ x: 0, y: -4 })
    expect(yIntercept((x) => 1 / x)).toBeNull()
  })

  it('tangente y normal de x² en x = 1', () => {
    const t = tangentAt((x) => x * x, 1)
    expect(t.slope).toBe(2)
    expect(t.intercept).toBe(-1)
    expect(t.normal).toEqual({ slope: -0.5, intercept: 1.5 })
  })

  it('tabla de energía cinética Ec = ½·m·v² con m = 2 (spec §19)', () => {
    const rows = valueTable([(v) => 0.5 * 2 * v * v], 5, 25, 5)
    expect(rows.map((r) => [r.x, r.y[0]])).toEqual([
      [5, 25],
      [10, 100],
      [15, 225],
      [20, 400],
      [25, 625],
    ])
  })

  it('tabla con paso decimal sin ruido', () => {
    expect(valueTable([(x) => x], 0, 0.3, 0.1).map((r) => r.x)).toEqual([0, 0.1, 0.2, 0.3])
  })

  it('muestreo de tan x se corta en las asíntotas', () => {
    const segs = sampleForPlot(Math.tan, -4, 4, -10, 10)
    expect(segs.length).toBe(3) // asíntotas en ±π/2 dentro de [−4, 4]
  })

  it('muestreo de x² es un solo tramo', () => {
    expect(sampleForPlot((x) => x * x, -5, 5, -1, 25).length).toBe(1)
  })
})
