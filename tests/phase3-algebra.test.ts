import { describe, expect, it } from 'vitest'
import {
  absoluteExtrema,
  analyzeConic,
  arithmetic,
  Calculator,
  explicitSequence,
  geometric,
  limitAt,
  recursiveSequence,
} from '../src/engine'

const calc = new Calculator({ angle: 'rad' })
const el = (r: ReturnType<typeof analyzeConic>, label: string) =>
  r.elements.find((e) => e.label === label)?.text

describe('Sucesiones (spec §16)', () => {
  it('aritmética', () => {
    const t = arithmetic(2, 3, 5)
    expect(t.map((x) => x.value)).toEqual([2, 5, 8, 11, 14])
    expect(t[4]!.sum).toBe(40)
  })
  it('geométrica', () => expect(geometric(3, 2, 4).map((x) => x.value)).toEqual([3, 6, 12, 24]))
  it('término general n²', () =>
    expect(explicitSequence(calc, 'n^{2}', 4).map((x) => x.value)).toEqual([1, 4, 9, 16]))
  it('Fibonacci (ejemplo de la especificación)', () => {
    const t = recursiveSequence(calc, 'a+b', [1, 1], 10)
    expect(t.map((x) => x.value)).toEqual([1, 1, 2, 3, 5, 8, 13, 21, 34, 55])
    expect(t[9]!.sum).toBe(143)
  })
})

describe('Cónicas (spec §14)', () => {
  it('elipse x²/9 + y²/4 = 1', () => {
    const r = analyzeConic(calc, '\\frac{x^{2}}{9}+\\frac{y^{2}}{4}=1')
    expect(r.type).toBe('ellipse')
    expect(el(r, 'Semieje mayor a')).toBe('3')
    expect(el(r, 'Semieje menor b')).toBe('2')
    expect(el(r, 'Focos')).toBe('(−2.236068, 0), (2.236068, 0)'.replace(/−/g, '-'))
    expect(el(r, 'Excentricidad')).toBe('0.74535599')
  })
  it('circunferencia x² + y² − 4x + 6y − 12 = 0', () => {
    const r = analyzeConic(calc, 'x^{2}+y^{2}-4x+6y-12=0')
    expect(r.type).toBe('circle')
    expect(el(r, 'Centro')).toBe('(2, -3)')
    expect(el(r, 'Radio')).toBe('5')
    expect(r.canonical.text).toBe('(x − 2)² + (y + 3)² = 25')
  })
  it('hipérbola x²/16 − y²/9 = 1', () => {
    const r = analyzeConic(calc, '\\frac{x^{2}}{16}-\\frac{y^{2}}{9}=1')
    expect(r.type).toBe('hyperbola')
    expect(el(r, 'Focos')).toBe('(-5, 0), (5, 0)')
    expect(el(r, 'Asíntotas')).toBe('y = 3/4x; y = −3/4x')
    expect(el(r, 'Excentricidad')).toBe('5/4')
  })
  it('hipérbola vertical', () => {
    const r = analyzeConic(calc, '\\frac{y^{2}}{4}-x^{2}=1')
    expect(r.type).toBe('hyperbola')
    expect(el(r, 'Vértices')).toBe('(0, -2), (0, 2)')
  })
  it('parábola y² = 8x', () => {
    const r = analyzeConic(calc, 'y^{2}=8x')
    expect(r.type).toBe('parabola')
    expect(el(r, 'Vértice')).toBe('(0, 0)')
    expect(el(r, 'Foco')).toBe('(2, 0)')
    expect(el(r, 'Directriz')).toBe('x = -2')
  })
  it('parábola vertical y = x² − 4', () => {
    const r = analyzeConic(calc, 'y=x^{2}-4')
    expect(el(r, 'Vértice')).toBe('(0, -4)')
    expect(el(r, 'Foco')).toBe('(0, -15/4)')
    expect(el(r, 'Directriz')).toBe('y = -17/4')
  })
  it('rechaza término xy y grado 3', () => {
    expect(() => analyzeConic(calc, 'xy=1')).toThrow(/rotadas/)
    expect(() => analyzeConic(calc, 'x^{3}+y=0')).toThrow(/segundo grado/)
  })
  it('degenerada', () => expect(() => analyzeConic(calc, 'x^{2}+y^{2}=0')).toThrow(/degenerada/))
})

describe('Límites y optimización (spec §7)', () => {
  it('sen(x)/x → 1', () => expect(limitAt((x) => Math.sin(x) / x, 0).value).toBe(1))
  it('(x² − 1)/(x − 1) → 2', () => expect(limitAt((x) => (x * x - 1) / (x - 1), 1).value).toBe(2))
  it('|x|/x: laterales distintos', () => {
    const r = limitAt((x) => Math.abs(x) / x, 0)
    expect(r.status).toBe('different')
    expect([r.left, r.right]).toEqual([-1, 1])
  })
  it('1/x² diverge', () => expect(limitAt((x) => 1 / (x * x), 0).status).toBe('infinite'))
  it('extremos absolutos de x³ − 3x en [−3, 3]', () => {
    expect(absoluteExtrema((x) => x ** 3 - 3 * x, -3, 3)).toEqual({
      max: { x: 3, y: 18 },
      min: { x: -3, y: -18 },
    })
  })
})
