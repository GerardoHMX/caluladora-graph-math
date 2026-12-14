import { describe, expect, it } from 'vitest'
import {
  Calculator,
  polynomialRoots,
  rref,
  solveEquation,
  solveFormula,
  solveInequality,
  solveLinearSystem,
} from '../src/engine'

const calc = new Calculator({ angle: 'deg' })

describe('Raíces de polinomios', () => {
  it('lineal', () => expect(polynomialRoots([-6, 2])).toEqual([{ re: 3, im: 0 }]))
  it('cuadrática real', () =>
    expect(polynomialRoots([6, -5, 1])).toEqual([
      { re: 2, im: 0 },
      { re: 3, im: 0 },
    ]))
  it('cuadrática compleja x² + 1', () =>
    expect(polynomialRoots([1, 0, 1])).toEqual([
      { re: 0, im: 1 },
      { re: 0, im: -1 },
    ]))
  it('cúbica (x−1)(x−2)(x+3)', () =>
    expect(polynomialRoots([6, -7, 0, 1]).map((r) => r.re)).toEqual([-3, 1, 2]))
  it('raíz doble (x−1)²(x+2)', () => {
    const r = polynomialRoots([2, -3, 0, 1])
    expect(r).toEqual([
      { re: -2, im: 0 },
      { re: 1, im: 0 },
      { re: 1, im: 0 },
    ])
  })
  it('grado 5: x⁵ − 1 tiene 1 raíz real y 4 complejas', () => {
    const r = polynomialRoots([-1, 0, 0, 0, 0, 1])
    expect(r.filter((z) => z.im === 0)).toEqual([{ re: 1, im: 0 }])
    expect(r.filter((z) => z.im !== 0)).toHaveLength(4)
    for (const z of r) expect(Math.hypot(z.re, z.im)).toBeCloseTo(1, 12)
  })
  it('raíz nula', () => expect(polynomialRoots([0, -4, 0, 1]).map((r) => r.re)).toEqual([-2, 0, 2]))
})

describe('Ecuaciones (spec §4)', () => {
  it('x² − 5x + 6 = 0', () => {
    const r = solveEquation(calc, 'x^{2}-5x+6=0')
    expect(r.kind).toBe('polynomial')
    if (r.kind === 'polynomial') expect(r.roots.map((z) => z.re)).toEqual([2, 3])
  })
  it('sin «=» se iguala a 0', () => {
    const r = solveEquation(calc, '2x-8')
    if (r.kind === 'polynomial') expect(r.roots).toEqual([{ re: 4, im: 0 }])
    else throw new Error('no polinómica')
  })
  it('ambos lados: x² = x + 2', () => {
    const r = solveEquation(calc, 'x^{2}=x+2')
    if (r.kind === 'polynomial') expect(r.roots.map((z) => z.re)).toEqual([-1, 2])
  })
  it('identidad y sin solución', () => {
    expect(solveEquation(calc, 'x+1=x+1').kind).toBe('identity')
    expect(solveEquation(calc, 'x+1=x+2').kind).toBe('none')
  })
  it('exponencial numérica: 2^x = 8', () => {
    const r = solveEquation(calc, '2^{x}=8')
    expect(r.kind).toBe('numeric')
    if (r.kind === 'numeric') expect(r.roots).toEqual([3])
  })
  it('logarítmica: log(x) = 2', () => {
    const r = solveEquation(calc, '\\log\\left(x\\right)=2', 'x', [0, 1000])
    if (r.kind === 'numeric') expect(r.roots[0]).toBeCloseTo(100, 9)
  })
  it('trigonométrica en grados: sen(x) = 0.5 en [0, 360]', () => {
    const r = solveEquation(calc, '\\operatorname{sen}\\left(x\\right)=0.5', 'x', [0, 360])
    if (r.kind === 'numeric') {
      expect(r.roots[0]).toBeCloseTo(30, 9)
      expect(r.roots[1]).toBeCloseTo(150, 9)
    } else throw new Error('no numérica')
  })
})

describe('Solver de fórmulas (spec §4)', () => {
  it('Ec = m·v²/2 con Ec = 100, m = 2 → v = ±10', () => {
    expect(solveFormula(calc, 'E_{c}=\\frac{mv^{2}}{2}', 'v', { E_c: 100, m: 2 })).toEqual([
      -10, 10,
    ])
  })
  it('despeja m', () => {
    expect(solveFormula(calc, 'E_{c}=\\frac{mv^{2}}{2}', 'm', { E_c: 100, v: 10 })).toEqual([2])
  })
  it('avisa si faltan datos', () => {
    expect(() => solveFormula(calc, 'E_{c}=\\frac{mv^{2}}{2}', 'v', { m: 2 })).toThrow(/E_c/)
  })
  it('valor inicial', () => {
    const r = solveFormula(calc, 'y=x^{3}-2x-5', 'x', { y: 0 }, 2)
    expect(r[0]).toBeCloseTo(2.0945514815, 9)
  })
})

describe('Inecuaciones (spec §6)', () => {
  it('x² − 5x + 6 > 0 → (−∞, 2) ∪ (3, +∞) (ejemplo de la especificación)', () => {
    expect(solveInequality(calc, 'x^{2}-5x+6>0').text).toBe('x ∈ (−∞, 2) ∪ (3, +∞)')
  })
  it('≤ incluye extremos', () => {
    expect(solveInequality(calc, 'x^{2}-5x+6\\le0').text).toBe('x ∈ [2, 3]')
  })
  it('x² ≥ 0 → todos los reales', () => {
    expect(solveInequality(calc, 'x^{2}\\ge0').text).toBe('ℝ (todos los reales)')
  })
  it('x² < 0 → sin solución', () => {
    expect(solveInequality(calc, 'x^{2}<0').text).toBe('∅ (sin solución)')
  })
  it('x² ≤ 0 → solo x = 0', () => {
    expect(solveInequality(calc, 'x^{2}\\le0').text).toBe('x ∈ {0}')
  })
  it('lineal: 2x − 4 ≥ 0', () => {
    expect(solveInequality(calc, '2x-4\\ge0').text).toBe('x ∈ [2, +∞)')
  })
  it('(x−1)²(x−3) > 0 → (3, +∞)', () => {
    expect(solveInequality(calc, '\\left(x-1\\right)^{2}\\left(x-3\\right)>0').text).toBe(
      'x ∈ (3, +∞)',
    )
  })
})

describe('Sistemas lineales (spec §5)', () => {
  it('2×2 con solución única', () => {
    const s = solveLinearSystem(
      [
        [1, 1],
        [1, -1],
      ],
      [3, 1],
    )
    expect(s.kind).toBe('unique')
    if (s.kind === 'unique') expect(s.values).toEqual([2, 1])
  })
  it('fracciones exactas', () => {
    const s = solveLinearSystem(
      [
        [2, 1],
        [1, 3],
      ],
      [1, 2],
    )
    if (s.kind === 'unique') expect(s.text).toEqual(['1/5', '3/5'])
    else throw new Error()
  })
  it('3×3 (circuito)', () => {
    const s = solveLinearSystem(
      [
        [1, -1, -1],
        [10, 5, 0],
        [0, -5, 20],
      ],
      [0, 20, 0],
    )
    if (s.kind === 'unique') {
      expect(s.text).toEqual(['10/7', '8/7', '2/7']) // I₁, I₂, I₃
    } else throw new Error()
  })
  it('incompatible', () => {
    expect(
      solveLinearSystem(
        [
          [1, 1],
          [2, 2],
        ],
        [3, 7],
      ).kind,
    ).toBe('none')
  })
  it('infinitas soluciones con parámetro', () => {
    const s = solveLinearSystem(
      [
        [1, 1],
        [2, 2],
      ],
      [3, 6],
    )
    expect(s.kind).toBe('infinite')
    if (s.kind === 'infinite') expect(s.text).toEqual(['3 − t1', 't1'])
  })
  it('decimales no racionales usan coma flotante', () => {
    const s = solveLinearSystem([[Math.SQRT2]], [2])
    if (s.kind === 'unique') expect(s.values[0]).toBeCloseTo(Math.SQRT2, 12)
  })
})

describe('Reducción por filas con pasos', () => {
  it('escalonada reducida y rango', () => {
    const r = rref([
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ])
    expect(r.rank).toBe(2)
    expect(r.text).toEqual([
      ['1', '0', '-1'],
      ['0', '1', '2'],
      ['0', '0', '0'],
    ])
    expect(r.exact).toBe(true)
    expect(r.steps[0]!.op).toBe('F2 → F2 − 4·F1')
  })
})
