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
  it('rechaza ecuaciones que no son de segundo grado', () => {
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

describe('Cónicas rotadas (término xy)', () => {
  /** Comprueba que los puntos de las curvas dibujadas cumplen la ecuación original. */
  const onCurve = (r: ReturnType<typeof analyzeConic>) => {
    const [A, B, C, D, E, F] = r.coef
    for (const c of r.curves) {
      for (const t of [c.t0 + 0.3, (c.t0 + c.t1) / 2, c.t1 - 0.7]) {
        const x = c.x(t)
        const y = c.y(t)
        const q = A * x * x + B * x * y + C * y * y + D * x + E * y + F
        expect(Math.abs(q)).toBeLessThan(1e-7 * Math.max(1, x * x + y * y))
      }
    }
  }

  it('hipérbola equilátera xy = 1', () => {
    const r = analyzeConic(calc, 'xy=1')
    expect(r.type).toBe('hyperbola')
    expect(r.rotation).toBeCloseTo(45, 12)
    expect(el(r, 'Centro')).toBe('(0, 0)')
    expect(el(r, 'Vértices')).toBe('(-1, -1), (1, 1)')
    expect(el(r, 'Focos')).toBe('(-1.4142136, -1.4142136), (1.4142136, 1.4142136)')
    expect(el(r, 'Asíntotas')).toBe('x = 0; y = 0')
    expect(el(r, 'Excentricidad')).toBe('1.4142136')
    expect(r.canonical.text).toBe('x′²/2 − y′²/2 = 1')
    onCurve(r)
  })

  it('elipse 5x² − 6xy + 5y² = 8 (girada 45°)', () => {
    const r = analyzeConic(calc, '5x^{2}-6xy+5y^{2}=8')
    expect(r.type).toBe('ellipse')
    expect(el(r, 'Semieje mayor a')).toBe('2')
    expect(el(r, 'Semieje menor b')).toBe('1')
    expect(el(r, 'Eje mayor')).toBe('y = x')
    expect(el(r, 'Vértices')).toBe('(-1.4142136, -1.4142136), (1.4142136, 1.4142136)')
    expect(el(r, 'Focos')).toBe('(-1.2247449, -1.2247449), (1.2247449, 1.2247449)')
    expect(el(r, 'Discriminante B² − 4AC')).toBe('-64 (tipo elipse)')
    onCurve(r)
  })

  it('parábola x² + 2xy + y² + x − y = 0', () => {
    const r = analyzeConic(calc, 'x^{2}+2xy+y^{2}+x-y=0')
    expect(r.type).toBe('parabola')
    expect(el(r, 'Vértice')).toBe('(0, 0)')
    expect(el(r, 'Eje')).toBe('y = −x')
    expect(el(r, 'Abre hacia')).toBe('la dirección de 135°')
    onCurve(r)
  })

  it('elipse desplazada y girada: el centro vuelve al sistema original', () => {
    // (x − 1)² + (x − 1)(y − 2) + (y − 2)² = 3
    const r = analyzeConic(
      calc,
      '\\left(x-1\\right)^{2}+\\left(x-1\\right)\\left(y-2\\right)+\\left(y-2\\right)^{2}=3',
    )
    expect(r.type).toBe('ellipse')
    expect(el(r, 'Centro')).toBe('(1, 2)')
    onCurve(r)
  })

  it('degeneradas con término xy', () => {
    expect(() => analyzeConic(calc, 'xy=0')).toThrow(/degenerada/)
    expect(() => analyzeConic(calc, 'x^{2}+2xy+y^{2}=0')).toThrow(/degenerada/)
  })
})
