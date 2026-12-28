import { describe, expect, it } from 'vitest'
import { Calculator, fromCommaLatex, toCommaLatex, toCommaText } from '../src/engine'
import { errorText } from '../src/renderer/src/error-text'

describe('coma decimal (modo calculadora)', () => {
  it.each([
    ['2.5+1', '2{,}5+1'],
    ['\\left[1.5,2\\right]', '\\left[1{,}5;2\\right]'],
    ['\\int_{0}^{1.5}x\\,dx', '\\int_{0}^{1{,}5}x\\,dx'],
    ['\\left.x^{2}\\right|_{x=0.5}', '\\left.x^{2}\\right|_{x=0{,}5}'],
    ['1.5\\times10^{12}', '1{,}5\\times10^{12}'],
  ])('%s ↔ %s', (dot, comma) => {
    expect(toCommaLatex(dot)).toBe(comma)
    expect(fromCommaLatex(comma)).toBe(dot)
  })

  it('acepta la coma simple y también el punto al escribir', () => {
    expect(fromCommaLatex('2,5')).toBe('2.5')
    expect(fromCommaLatex('2.5')).toBe('2.5')
  })

  it('texto para copiar', () => {
    expect(toCommaText('[1.5, 2]')).toBe('[1,5; 2]')
    expect(toCommaText('1.5×10^12')).toBe('1,5×10^12')
  })

  it('calcula lo escrito con coma', () => {
    const calc = new Calculator({ angle: 'deg' })
    const value = (s: string) => calc.evaluate(fromCommaLatex(s)).value
    expect(value('2{,}5\\times2')).toBe(5)
    expect(value('\\operatorname{mcd}\\left(12;18\\right)')).toBe(6)
  })

  it('los errores hablan de la coma', () => {
    expect(errorText('Punto decimal sin número', true)).toBe('Error: coma decimal sin número')
    expect(errorText('Número de argumentos incorrecto', true)).toBe(
      'Error: número de argumentos incorrecto (sepáralos con punto y coma)',
    )
    expect(errorText('Número no válido: 1.2.3', true)).toBe('Error: número no válido: 1,2,3')
    expect(errorText('Coma fuera de una lista de argumentos (usa punto decimal)', true)).toBe(
      'Error: punto y coma fuera de una lista de argumentos (usa coma decimal)',
    )
  })
})
