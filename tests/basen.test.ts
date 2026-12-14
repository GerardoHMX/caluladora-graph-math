import { describe, expect, it } from 'vitest'
import { allBases, baseOp, groupBinary, parseInBase, toBase } from '../src/engine/algebra/basen'

describe('Sistemas de numeración (spec §20)', () => {
  it('conversiones', () => {
    expect(allBases(255)).toEqual({ dec: '255', hex: 'FF', bin: '11111111', oct: '377' })
    expect(parseInBase('FF', 16)).toBe(255)
    expect(parseInBase('0b1010', 2)).toBe(10)
    expect(parseInBase('777', 8)).toBe(511)
  })
  it('negativos en complemento a dos', () => {
    expect(toBase(-1, 16)).toBe('FFFFFFFF')
    expect(parseInBase('FFFFFFFF', 16)).toBe(-1)
    expect(toBase(-1, 2)).toBe('1'.repeat(32))
  })
  it('operaciones lógicas', () => {
    expect(baseOp('and', 0b1100, 0b1010)).toBe(0b1000)
    expect(baseOp('or', 0b1100, 0b1010)).toBe(0b1110)
    expect(baseOp('xor', 0b1100, 0b1010)).toBe(0b0110)
    expect(baseOp('not', 0)).toBe(-1)
    expect(baseOp('xnor', 0b1100, 0b1010)).toBe(~0b0110)
  })
  it('aritmética entera', () => {
    expect(baseOp('/', 7, 2)).toBe(3)
    expect(baseOp('+', 2 ** 31 - 1, 1)).toBe(-(2 ** 31))
  })
  it('errores', () => {
    expect(() => parseInBase('102', 2)).toThrow(/no es un número BIN/)
    expect(() => parseInBase('99999999999', 10)).toThrow(/Fuera de rango/)
    expect(() => baseOp('/', 1, 0)).toThrow(/cero/)
  })
  it('agrupar binario', () => expect(groupBinary('101101')).toBe('0010 1101'))
})
