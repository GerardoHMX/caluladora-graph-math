import { afterEach, describe, expect, it } from 'vitest'
import { Calculator, displayValue, exactNumber, formatNumber, setDecimals } from '../src/engine'

const show = (x: number, d: number | null) => {
  setDecimals(d)
  return formatNumber(x).text
}

describe('Decimales elegidos en Ajustes', () => {
  afterEach(() => setDecimals(null))

  it('automático: hasta 10 cifras, sin ceros sobrantes (modo Norm)', () => {
    expect(show(2 / 3, null)).toBe('0.6666666667')
    expect(show(0.5, null)).toBe('0.5')
  })

  it.each([
    [2 / 3, 2, '0.67'],
    [-2 / 3, 3, '-0.667'],
    [0.5, 2, '0.50'],
    [1.005, 2, '1.01'],
    [2.675, 2, '2.68'],
    [1234.5678, 1, '1234.6'],
    [5, 2, '5'],
    [0.999, 2, '1.00'],
    [0.4, 0, '0'],
    [-0.4, 0, '0'],
    [2.5, 0, '3'],
    [0.00001234, 2, '1.23×10^-5'],
    [123456789012.3, 2, '1.23×10^11'],
    [0.1 + 0.2, 9, '0.300000000'],
  ])('%d con %d decimales → %s', (x, d, text) => expect(show(x, d)).toBe(text))

  it('no cambia los datos exactos', () => {
    setDecimals(2)
    expect(exactNumber(6.6743e-11, 11).text).toBe('6.6743×10^-11')
    expect(displayValue(1.23456)).toBe('1.23')
    expect(displayValue(1.23456, true)).toBe('1.23456')
  })

  it('redondea lo que se ve, no Ans', () => {
    setDecimals(2)
    const calc = new Calculator()
    expect(calc.evaluate('\\sqrt{2}').display.text).toBe('1.41')
    expect(calc.evaluate('\\mathrm{Ans}^{2}').value).toBeCloseTo(2, 12)
  })

  it('vuelve a dar formato a resultados anteriores', () => {
    const calc = new Calculator()
    const frac = calc.evaluate('\\frac{2}{3}')
    const root = calc.evaluate('\\sqrt{2}')
    const z = calc.evaluate('\\sqrt{-2}')
    setDecimals(2)
    expect(calc.reformat(frac).display.text).toBe('2/3')
    expect(calc.reformat(frac).alternate!.text).toBe('0.67')
    expect(calc.reformat(root).display.text).toBe('1.41')
    expect(calc.reformat(z).display.text).toBe('1.41i')
    expect(calc.reformat(z).alternate!.text).toBe('1.41∠90°')
  })
})
