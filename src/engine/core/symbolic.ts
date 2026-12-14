/**
 * Álgebra simbólica básica (spec §25, opcional en la Fase 5): derivar, simplificar, expandir,
 * despejar e integrar casos habituales. Usa math.js; la integración es una tabla de reglas
 * más integración por partes para los productos habituales
 * (polinomios, sen/cos, exponenciales, 1/x y combinaciones lineales).
 */
import { all, create, type MathNode } from 'mathjs'
import { CalcError } from './calculator'
import { prettyExpr } from './pretty'

const math = create(all!, {})

export interface SymResult {
  latex: string
  text: string
  /** Expresión math.js del resultado. */
  expr: string
}

/** Texto legible: «3 * x ^ 2 + 2» → «3x² + 2». */
function plain(node: MathNode): string {
  return prettyExpr(
    node
      .toString()
      .replace(/ \^ /g, '^')
      .replace(/\^\(([^()]+)\)/g, '^($1)'),
  )
}

function out(node: MathNode): SymResult {
  const s = math.simplify(node)
  return { latex: toLatex(s), text: plain(s), expr: s.toString() }
}

/** LaTeX con notación habitual: log10 → log, log → ln, sin → sen. */
export function toLatex(node: MathNode): string {
  return (
    node
      .toTex({ parenthesis: 'auto', implicit: 'hide' })
      .replace(/\\log_\{10\}/g, '\\log')
      .replace(/\\ln\\left\(/g, '\\ln\\left(')
      .replace(/\\log\\left\(/g, '\\ln\\left(')
      .replace(/\\sin/g, '\\operatorname{sen}')
      .replace(/~/g, '\\,')
      // «+ \frac{-1}{4}» → «- \frac{1}{4}» y «+-» → «-»
      .replace(/\+\s*\\frac\{-/g, '-\\frac{')
      .replace(/\+\s*-/g, '-')
  )
}

function parse(expr: string): MathNode {
  try {
    return math.parse(expr)
  } catch {
    throw new CalcError('Expresión no válida')
  }
}

/** Derivada simbólica respecto a `v` (ángulos en radianes). */
export function symDerivative(expr: string, v: string): SymResult {
  try {
    return out(math.derivative(parse(expr), v))
  } catch (err) {
    throw new CalcError(`No se pudo derivar: ${err instanceof Error ? err.message : ''}`)
  }
}

export function symSimplify(expr: string): SymResult {
  return out(parse(expr))
}

/** Expande productos y potencias de polinomios (y reduce fracciones). */
export function symExpand(expr: string): SymResult {
  try {
    const r = math.rationalize(parse(expr))
    return { latex: toLatex(r), text: plain(r), expr: r.toString() }
  } catch {
    // Si no es racional, al menos se simplifica.
    return symSimplify(expr)
  }
}

// ---------------------------------------------------------------- despejar

/**
 * Despeja `v` en «lhs = rhs» cuando la ecuación es lineal en v (a·v + b = 0) o de la forma
 * a·vⁿ + b = 0 (n = 2, 3). Devuelve una o dos soluciones simbólicas.
 */
export function symSolveFor(lhs: string, rhs: string, v: string): SymResult[] {
  const f = math.simplify(parse(`(${lhs}) - (${rhs})`))
  const contains = (node: MathNode) => {
    let found = false
    node.traverse((n) => {
      if (n.type === 'SymbolNode' && (n as unknown as { name: string }).name === v) found = true
    })
    return found
  }
  if (!contains(f)) throw new CalcError(`La ecuación no contiene ${v}`)
  const at0 = math.simplify(f, { [v]: 0 } as never)
  // Lineal: f' no depende de v.
  const d1 = math.simplify(math.derivative(f, v))
  if (!contains(d1)) {
    return [out(parse(`-(${at0.toString()}) / (${d1.toString()})`))]
  }
  for (const nPow of [2, 3]) {
    const a = math.simplify(parse(`((${f.toString()}) - (${at0.toString()})) / (${v})^${nPow}`))
    if (contains(a)) continue
    const base = `-(${at0.toString()}) / (${a.toString()})`
    if (nPow === 2) {
      const r = out(parse(`sqrt(${base})`))
      return [
        { latex: r.latex, text: r.text, expr: r.expr },
        { latex: `-${r.latex}`, text: `−${r.text}`, expr: `-(${r.expr})` },
      ]
    }
    return [out(parse(`cbrt(${base})`))]
  }
  throw new CalcError(`Solo se despejan ecuaciones lineales en ${v} o de la forma a·${v}² + b = 0`)
}

// ---------------------------------------------------------------- integrar

class NoRule extends Error {}

const S = (s: string) => math.parse(s)

/** Coeficientes (a, b) si el nodo es a·x + b (lineal en x); null si no. */
function linear(node: MathNode, x: string): { a: string; b: string } | null {
  const d = math.simplify(math.derivative(node, x))
  let hasX = false
  d.traverse((n) => {
    if (n.type === 'SymbolNode' && (n as unknown as { name: string }).name === x) hasX = true
  })
  if (hasX) return null
  const b = math.simplify(node, { [x]: 0 } as never)
  return { a: d.toString(), b: b.toString() }
}

function freeOf(node: MathNode, x: string): boolean {
  let found = false
  node.traverse((n) => {
    if (n.type === 'SymbolNode' && (n as unknown as { name: string }).name === x) found = true
  })
  return !found
}

function integrateNode(node: MathNode, x: string): MathNode {
  const N = node as MathNode & {
    fn?: string | { name: string }
    args?: MathNode[]
    op?: string
    content?: MathNode
  }
  if (freeOf(node, x)) return S(`(${node.toString()}) * ${x}`)
  if (node.type === 'ParenthesisNode') return integrateNode(N.content!, x)
  if (node.type === 'SymbolNode') return S(`${x}^2 / 2`)
  if (node.type === 'OperatorNode') {
    const [A, B] = N.args!
    switch (N.fn) {
      case 'add':
        return S(`(${integrateNode(A!, x).toString()}) + (${integrateNode(B!, x).toString()})`)
      case 'subtract':
        return S(`(${integrateNode(A!, x).toString()}) - (${integrateNode(B!, x).toString()})`)
      case 'unaryMinus':
        return S(`-(${integrateNode(A!, x).toString()})`)
      case 'multiply':
        if (freeOf(A!, x)) return S(`(${A!.toString()}) * (${integrateNode(B!, x).toString()})`)
        if (freeOf(B!, x)) return S(`(${B!.toString()}) * (${integrateNode(A!, x).toString()})`)
        return byParts(A!, B!, x)
      case 'divide':
        if (freeOf(B!, x)) return S(`(${integrateNode(A!, x).toString()}) / (${B!.toString()})`)
        if (freeOf(A!, x)) {
          const l = linear(B!, x)
          if (l) return S(`(${A!.toString()}) * log(abs(${B!.toString()})) / (${l.a})`)
        }
        throw new NoRule()
      case 'pow': {
        // (a·x + b)^n  y  c^(a·x + b)
        if (freeOf(B!, x)) {
          const l = linear(A!, x)
          if (!l) throw new NoRule()
          const nVal = math.evaluate(B!.toString()) as number
          if (typeof nVal === 'number' && Math.abs(nVal + 1) < 1e-12)
            return S(`log(abs(${A!.toString()})) / (${l.a})`)
          return S(
            `(${A!.toString()})^((${B!.toString()}) + 1) / (((${B!.toString()}) + 1) * (${l.a}))`,
          )
        }
        if (freeOf(A!, x)) {
          const l = linear(B!, x)
          if (!l) throw new NoRule()
          return A!.toString() === 'e'
            ? S(`e^(${B!.toString()}) / (${l.a})`)
            : S(`(${A!.toString()})^(${B!.toString()}) / ((${l.a}) * log(${A!.toString()}))`)
        }
        throw new NoRule()
      }
    }
    throw new NoRule()
  }
  if (node.type === 'FunctionNode') {
    const name = typeof N.fn === 'string' ? N.fn : N.fn!.name
    const arg = N.args![0]!
    const l = linear(arg, x)
    if (!l || N.args!.length !== 1) throw new NoRule()
    const u = arg.toString()
    const rules: Record<string, string> = {
      sin: `-cos(${u}) / (${l.a})`,
      cos: `sin(${u}) / (${l.a})`,
      tan: `-log(abs(cos(${u}))) / (${l.a})`,
      exp: `exp(${u}) / (${l.a})`,
      sinh: `cosh(${u}) / (${l.a})`,
      cosh: `sinh(${u}) / (${l.a})`,
      sqrt: `2 * (${u})^(3/2) / (3 * (${l.a}))`,
      // ∫ln(u) = u·ln(u) − u (por partes con dv = dx); log10 = ln / ln 10
      log: `((${u}) * log(${u}) - (${u})) / (${l.a})`,
      log10: `((${u}) * log(${u}) - (${u})) / ((${l.a}) * log(10))`,
    }
    if (rules[name]) return S(rules[name])
  }
  throw new NoRule()
}

// ---------------------------------------------------------------- integración por partes

const MAX_PARTS_DEPTH = 8
let partsDepth = 0

/** Grado del polinomio en x (null si no es un polinomio de grado ≤ 8). */
function polyDegree(node: MathNode, x: string): number | null {
  let n = node
  for (let k = 0; k <= 8; k++) {
    if (freeOf(n, x)) return k
    n = math.simplify(math.derivative(n, x))
  }
  return null
}

/** ¿Es ln(a·x + b) o log10(a·x + b)? */
function isLog(node: MathNode, x: string): boolean {
  const N = node as MathNode & { fn?: { name: string }; args?: MathNode[] }
  if (node.type !== 'FunctionNode' || N.args?.length !== 1) return false
  return ['log', 'log10'].includes(N.fn!.name) && linear(N.args[0]!, x) !== null
}

/** ¿Es e^(lineal) o exp(lineal)? Devuelve el exponente. */
function expArg(node: MathNode, x: string): MathNode | null {
  const N = node as MathNode & { fn?: string | { name: string }; args?: MathNode[] }
  if (
    node.type === 'OperatorNode' &&
    N.fn === 'pow' &&
    N.args![0]!.toString() === 'e' &&
    linear(N.args![1]!, x)
  )
    return N.args![1]!
  if (
    node.type === 'FunctionNode' &&
    (N.fn as { name: string }).name === 'exp' &&
    linear(N.args![0]!, x)
  )
    return N.args![0]!
  return null
}

/** ¿Es sen(lineal) o cos(lineal)? */
function trigArg(node: MathNode, x: string): { fn: 'sin' | 'cos'; arg: MathNode } | null {
  const N = node as MathNode & { fn?: { name: string }; args?: MathNode[] }
  if (node.type !== 'FunctionNode' || N.args?.length !== 1) return null
  const name = N.fn!.name
  if ((name === 'sin' || name === 'cos') && linear(N.args[0]!, x))
    return { fn: name, arg: N.args[0]! }
  return null
}

/**
 * ∫ f·g dx por partes (∫u dv = u·v − ∫v du), eligiendo u según la regla LIATE:
 * - polinomio × (sen, cos, exp): u = polinomio (se repite hasta agotarlo);
 * - ln × polinomio: u = ln;
 * - exp × sen/cos: fórmula cerrada (la integración por partes «da la vuelta»).
 */
function byParts(f: MathNode, g: MathNode, x: string): MathNode {
  // exp(αx+β)·sen/cos(γx+δ)
  for (const [E, T] of [
    [f, g],
    [g, f],
  ] as const) {
    const ea = expArg(E, x)
    const tr = trigArg(T, x)
    if (ea && tr) {
      const al = linear(ea, x)!.a
      const ga = linear(tr.arg, x)!.a
      const ex = `e^(${ea.toString()})`
      const s = `sin(${tr.arg.toString()})`
      const c = `cos(${tr.arg.toString()})`
      const num =
        tr.fn === 'sin' ? `(${al}) * ${s} - (${ga}) * ${c}` : `(${al}) * ${c} + (${ga}) * ${s}`
      return S(`${ex} * (${num}) / ((${al})^2 + (${ga})^2)`)
    }
  }
  if (partsDepth >= MAX_PARTS_DEPTH) throw new NoRule()
  // Elegir u (se deriva) y dv (se integra).
  let u: MathNode | null = null
  let dv: MathNode | null = null
  const df = polyDegree(f, x)
  const dg = polyDegree(g, x)
  if (isLog(f, x) && dg !== null) [u, dv] = [f, g]
  else if (isLog(g, x) && df !== null) [u, dv] = [g, f]
  else if (df !== null && dg === null) [u, dv] = [f, g]
  else if (dg !== null && df === null) [u, dv] = [g, f]
  if (!u || !dv) throw new NoRule()
  partsDepth++
  try {
    const v = math.simplify(integrateNode(dv, x))
    const du = math.simplify(math.derivative(u, x))
    const rest = integrateNode(math.simplify(S(`(${v.toString()}) * (${du.toString()})`)), x)
    return S(`(${u.toString()}) * (${v.toString()}) - (${rest.toString()})`)
  } finally {
    partsDepth--
  }
}

/** Integral indefinida (sin la constante C) de casos habituales. */
export function symIntegral(expr: string, x: string): SymResult {
  let expanded: MathNode
  try {
    expanded = math.simplify(parse(expr))
  } catch {
    throw new CalcError('Expresión no válida')
  }
  // Primero se intenta tal cual; si no, con el polinomio expandido.
  for (const candidate of [
    expanded,
    (() => {
      try {
        return math.rationalize(expanded)
      } catch {
        return expanded
      }
    })(),
  ]) {
    try {
      const r = out(integrateNode(candidate, x))
      // Comprobación: la derivada del resultado debe coincidir con el integrando.
      const check = math.simplify(
        parse(`(${math.derivative(parse(r.expr), x).toString()}) - (${expr})`),
      )
      const ok = [0.37, 1.21, 2.9].every((t) => {
        try {
          const v = check.evaluate({ [x]: t }) as number
          return typeof v === 'number' && Math.abs(v) < 1e-8
        } catch {
          return true
        }
      })
      if (ok) return r
    } catch (err) {
      if (!(err instanceof NoRule)) throw err
    }
  }
  throw new CalcError(
    'No se encontró la integral: se integran polinomios, sen, cos, exp, 1/x y ln con argumento lineal, y productos por partes (polinomio × sen/cos/exp, polinomio × ln, exp × sen/cos)',
  )
}
