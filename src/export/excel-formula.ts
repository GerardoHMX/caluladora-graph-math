/**
 * Convierte una expresión de math.js en una fórmula de Excel (D5: fórmulas reales).
 * Devuelve null si usa algo que Excel no tiene (integrales, Σ, derivadas…): entonces
 * se exporta el valor.
 */
import { parse, type MathNode } from 'mathjs'
import { constByName } from '../engine/tools/constants'
import type { AngleMode } from '../notebook/model'

export interface FormulaContext {
  /** Variables que se sustituyen por una referencia de celda (p. ej. x → A3). */
  cells: Record<string, string>
  /** Variables con valor numérico fijo (p. ej. A = 5). */
  values: Record<string, number>
  angle: AngleMode
}

const SIMPLE: Record<string, string> = {
  sqrt: 'SQRT',
  abs: 'ABS',
  exp: 'EXP',
  log10: 'LOG10',
  floor: 'INT',
  sign: 'SIGN',
  mod: 'MOD',
  gcd: 'GCD',
  lcm: 'LCM',
  combinations: 'COMBIN',
  permutations: 'PERMUT',
  sinh: 'SINH',
  cosh: 'COSH',
  tanh: 'TANH',
  asinh: 'ASINH',
  acosh: 'ACOSH',
  atanh: 'ATANH',
  max: 'MAX',
  min: 'MIN',
}
const TRIG: Record<string, string> = { sin: 'SIN', cos: 'COS', tan: 'TAN' }
const TRIG_RECIP: Record<string, string> = { sec: 'COS', csc: 'SIN', cot: 'TAN' }
const INV_TRIG: Record<string, string> = { asin: 'ASIN', acos: 'ACOS', atan: 'ATAN' }

class Unsupported extends Error {}

function num(v: number): string {
  if (!Number.isFinite(v)) throw new Unsupported()
  return Number(v.toPrecision(15)).toString().toUpperCase()
}

function conv(node: MathNode, ctx: FormulaContext): string {
  const n = node as MathNode & Record<string, unknown>
  switch (node.type) {
    case 'ConstantNode': {
      const v = n['value']
      if (typeof v !== 'number') throw new Unsupported()
      return num(v)
    }
    case 'SymbolNode': {
      const name = n['name'] as string
      if (name in ctx.cells) return ctx.cells[name]!
      if (name in ctx.values) return `(${num(ctx.values[name]!)})`
      const constant = constByName(name)
      if (constant) return num(constant.value)
      if (name === 'pi') return 'PI()'
      if (name === 'e') return 'EXP(1)'
      throw new Unsupported()
    }
    case 'ParenthesisNode': {
      const content = n['content'] as MathNode
      const inner = conv(content, ctx)
      // (2) o (x) no necesitan paréntesis en Excel.
      return content.type === 'ConstantNode' || content.type === 'SymbolNode' ? inner : `(${inner})`
    }
    case 'OperatorNode': {
      const fn = n['fn'] as string
      const args = n['args'] as MathNode[]
      const wrap = (a: MathNode) => (a.type === 'OperatorNode' ? `(${conv(a, ctx)})` : conv(a, ctx))
      if (fn === 'unaryMinus') return `-(${conv(args[0]!, ctx)})`
      if (fn === 'unaryPlus') return conv(args[0]!, ctx)
      if (fn === 'factorial') return `FACT(${conv(args[0]!, ctx)})`
      const ops: Record<string, string> = {
        add: '+',
        subtract: '-',
        multiply: '*',
        divide: '/',
        pow: '^',
      }
      const op = ops[fn]
      if (!op || args.length !== 2) throw new Unsupported()
      return `${wrap(args[0]!)}${op}${wrap(args[1]!)}`
    }
    case 'FunctionNode': {
      const name = (n['fn'] as { name?: string }).name ?? ''
      const args = (n['args'] as MathNode[]).map((a) => conv(a, ctx))
      const deg = ctx.angle === 'deg'
      const one = () => {
        if (args.length !== 1) throw new Unsupported()
        return args[0]!
      }
      if (name in TRIG) return `${TRIG[name]}(${deg ? `RADIANS(${one()})` : one()})`
      if (name in TRIG_RECIP) return `1/${TRIG_RECIP[name]}(${deg ? `RADIANS(${one()})` : one()})`
      if (name in INV_TRIG)
        return deg ? `DEGREES(${INV_TRIG[name]}(${one()}))` : `${INV_TRIG[name]}(${one()})`
      if (name === 'log') return args.length === 2 ? `LOG(${args[0]},${args[1]})` : `LN(${one()})`
      if (name === 'nthRoot') {
        if (args.length !== 2) throw new Unsupported()
        // Raíz impar de negativos: SIGN(a)·|a|^(1/n).
        return `SIGN(${args[0]})*ABS(${args[0]})^(1/(${args[1]}))`
      }
      if (name === 'ceil') return `CEILING(${one()},1)`
      if (name === 'round') return `ROUND(${one()},0)`
      if (name === 'factorial') return `FACT(${one()})`
      if (name in SIMPLE) return `${SIMPLE[name]}(${args.join(',')})`
      throw new Unsupported()
    }
    default:
      throw new Unsupported()
  }
}

/** Fórmula de Excel (sin «=») o null si no es convertible. */
export function toExcelFormula(expr: string, ctx: FormulaContext): string | null {
  try {
    return conv(parse(expr), ctx)
  } catch {
    return null
  }
}
