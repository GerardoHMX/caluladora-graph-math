/**
 * Sistemas de numeración (spec §20): decimal, binario, octal y hexadecimal con enteros de
 * 32 bits con signo (complemento a dos), como en las calculadoras científicas.
 */

export type Base = 2 | 8 | 10 | 16

export const BASE_NAMES: Record<Base, string> = { 2: 'BIN', 8: 'OCT', 10: 'DEC', 16: 'HEX' }

export class BaseNError extends Error {
  override name = 'BaseNError'
}

const DIGITS: Record<Base, RegExp> = {
  2: /^[01]+$/,
  8: /^[0-7]+$/,
  10: /^[0-9]+$/,
  16: /^[0-9a-f]+$/i,
}

/** Lee un entero escrito en la base dada (admite «-» en decimal y prefijos 0b/0o/0x). */
export function parseInBase(input: string, base: Base): number {
  let s = input.trim().replace(/[\s_]/g, '')
  let neg = false
  if (s.startsWith('-')) {
    neg = true
    s = s.slice(1)
  }
  s = s.replace(/^0[box]/i, '')
  if (!s) throw new BaseNError('Escribe un número')
  if (!DIGITS[base].test(s))
    throw new BaseNError(`«${input}» no es un número ${BASE_NAMES[base]} válido`)
  const value = parseInt(s, base)
  if (base === 10 || neg) {
    const v = neg ? -value : value
    if (v < -(2 ** 31) || v > 2 ** 31 - 1)
      throw new BaseNError('Fuera de rango (enteros de 32 bits)')
    return v
  }
  // En BIN/OCT/HEX el patrón de 32 bits se interpreta en complemento a dos.
  if (value > 2 ** 32 - 1) throw new BaseNError('Fuera de rango (32 bits)')
  return value | 0
}

/** Representación en la base dada; los negativos en BIN/OCT/HEX usan complemento a dos (32 bits). */
export function toBase(n: number, base: Base): string {
  if (!Number.isInteger(n)) throw new BaseNError('Solo enteros')
  if (base === 10) return String(n | 0)
  return ((n | 0) >>> 0).toString(base).toUpperCase()
}

export interface BaseNView {
  dec: string
  hex: string
  bin: string
  oct: string
}

export function allBases(n: number): BaseNView {
  return { dec: toBase(n, 10), hex: toBase(n, 16), bin: toBase(n, 2), oct: toBase(n, 8) }
}

/** Binario agrupado de 4 en 4 para leerlo mejor. */
export function groupBinary(bin: string): string {
  const padded = bin.padStart(Math.ceil(bin.length / 4) * 4, '0')
  return padded.replace(/(.{4})(?=.)/g, '$1 ')
}

export type LogicOp = 'and' | 'or' | 'xor' | 'xnor' | 'not' | 'neg' | '+' | '-' | '*' | '/'

/** Operación entera de 32 bits (como en el modo BASE-N). La división es entera. */
export function baseOp(op: LogicOp, a: number, b = 0): number {
  switch (op) {
    case 'and':
      return a & b
    case 'or':
      return a | b
    case 'xor':
      return a ^ b
    case 'xnor':
      return ~(a ^ b)
    case 'not':
      return ~a
    case 'neg':
      return -a | 0
    case '+':
      return (a + b) | 0
    case '-':
      return (a - b) | 0
    case '*':
      return Math.imul(a, b)
    case '/':
      if (b === 0) throw new BaseNError('División entre cero')
      return Math.trunc(a / b) | 0
  }
}
