import { describe, expect, it } from 'vitest'
import { Calculator } from '../src/engine'
import { errorText } from '../src/renderer/src/error-text'

const fail = (latex: string): string => {
  try {
    new Calculator().evaluate(latex)
  } catch (err) {
    return errorText((err as Error).message)
  }
  return 'sin error'
}

describe('Mensajes de error', () => {
  it.each([
    ['5+', 'Error: la operación está incompleta o tiene un signo de más. Revisa qué falta.'],
    ['5\\div0', 'Error: se dividió entre cero o el resultado es demasiado grande.'],
    ['\\left(2+3', 'Error: falta cerrar un paréntesis'],
    ['x+1', 'Error: «x» no tiene un valor. Guárdalo antes, por ejemplo 5 → A.'],
    ['\\tan\\left(90\\right)', 'Error: tangente no definida'],
    ['2,3', 'Error: coma fuera de una lista de argumentos (usa punto decimal)'],
  ])('%s → %s', (latex, text) => expect(fail(latex)).toBe(text))

  it('siempre empieza por «Error:» y tiene explicación', () => {
    expect(errorText('')).toBe('Error: no se pudo calcular.')
    expect(errorText('X tiene 3 datos')).toBe('Error: X tiene 3 datos')
    expect(errorText('MatA no existe')).toBe('Error: MatA no existe')
  })
})
