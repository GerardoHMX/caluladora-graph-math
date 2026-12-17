/**
 * Álgebra simbólica básica (spec §25, opcional en la Fase 5): derivar, simplificar, expandir,
 * despejar e integrar casos habituales. Usa math.js; la integración es una tabla de reglas
 * más integración por partes para los productos habituales
 * (polinomios, sen/cos, exponenciales, 1/x y combinaciones lineales).
 */
import { CONST_PREFIX, constByName } from '../tools/constants'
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
      // Constantes físicas: «cte\_g» → su símbolo.
      .replace(/cte\\_([A-Za-z0-9]+)/g, (all: string, id: string) => {
        const c = constByName(CONST_PREFIX + id)
        return c ? `${c.latex} ` : all
      })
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

/**
 * ¿Es un polinomio en x? Revisión estructural (instantánea): sumas, restas, productos,
 * potencias de exponente entero no negativo y divisiones entre constantes.
 * Devuelve 0 para constantes y 1 para cualquier otro polinomio (solo se usa para decidir).
 */
function polyDegree(node: MathNode, x: string): number | null {
  if (freeOf(node, x)) return 0
  const isPoly = (n: MathNode): boolean => {
    if (freeOf(n, x)) return true
    const N = n as MathNode & { fn?: string; args?: MathNode[]; content?: MathNode; name?: string }
    switch (n.type) {
      case 'SymbolNode':
        return N.name === x
      case 'ParenthesisNode':
        return isPoly(N.content!)
      case 'OperatorNode': {
        const [A, B] = N.args!
        switch (N.fn) {
          case 'add':
          case 'subtract':
          case 'multiply':
            return isPoly(A!) && isPoly(B!)
          case 'unaryMinus':
          case 'unaryPlus':
            return isPoly(A!)
          case 'divide':
            return isPoly(A!) && freeOf(B!, x)
          case 'pow': {
            if (!freeOf(B!, x) || !isPoly(A!)) return false
            try {
              const e = B!.evaluate() as number
              return Number.isInteger(e) && e >= 0
            } catch {
              return false
            }
          }
        }
        return false
      }
    }
    return false
  }
  return isPoly(node) ? 1 : null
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
// ---------------------------------------------------------------- sustitución

const U = 'u_sust'

/** Subexpresiones candidatas a u = g(x): argumentos de funciones, bases, exponentes, denominadores… */
function substitutionCandidates(node: MathNode, x: string): MathNode[] {
  const seen = new Map<string, MathNode>()
  const add = (n: MathNode | undefined) => {
    if (!n || freeOf(n, x)) return
    if (n.type === 'SymbolNode') return // u = x no aporta nada
    let m = n
    while (m.type === 'ParenthesisNode') m = (m as unknown as { content: MathNode }).content
    const key = m.toString()
    if (!seen.has(key)) seen.set(key, m)
  }
  node.traverse((n) => {
    const N = n as MathNode & { fn?: string | { name: string }; args?: MathNode[] }
    if (n.type === 'FunctionNode') {
      N.args?.forEach(add)
      add(n)
    } else if (n.type === 'OperatorNode' && N.fn === 'pow') {
      add(N.args![0])
      add(N.args![1])
      add(n)
    } else if (n.type === 'OperatorNode' && N.fn === 'divide') {
      add(N.args![1])
    }
  })
  // Primero las más grandes (suelen ser la sustitución buena: x² + 1 antes que x²).
  return [...seen.values()].sort((p, q) => q.toString().length - p.toString().length)
}

/** Sustituye en `node` cada aparición de g por el símbolo U. */
function replaceWithU(node: MathNode, g: MathNode): MathNode {
  const target = g.toString()
  const targetS = math.simplify(g).toString()
  return node.transform((n) => {
    let m = n
    while (m.type === 'ParenthesisNode') m = (m as unknown as { content: MathNode }).content
    const str = m.toString()
    return str === target || str === targetS ? new math.SymbolNode(U) : n
  })
}

/** ∫ f(x) dx con u = g(x): f/g′ debe quedar solo en función de u. */
function bySubstitution(f: MathNode, x: string): MathNode {
  for (const g of substitutionCandidates(f, x)) {
    let gp: MathNode
    try {
      gp = math.simplify(math.derivative(g, x))
    } catch {
      continue
    }
    if (gp.toString() === '0') continue
    let h: MathNode
    try {
      h = math.simplify(replaceWithU(math.simplify(S(`(${f.toString()}) / (${gp.toString()})`)), g))
    } catch {
      continue
    }
    if (!freeOf(h, x)) {
      // A veces la simplificación reescribe g; se intenta sustituir antes de simplificar.
      try {
        h = math.simplify(
          S(`(${replaceWithU(f, g).toString()}) / (${replaceWithU(gp, g).toString()})`),
        )
      } catch {
        continue
      }
      if (!freeOf(h, x)) continue
    }
    try {
      const H = integrateNode(h, U)
      return H.transform((n) =>
        n.type === 'SymbolNode' && (n as unknown as { name: string }).name === U
          ? new math.ParenthesisNode(g)
          : n,
      )
    } catch (err) {
      if (!(err instanceof NoRule)) throw err
    }
  }
  throw new NoRule()
}

/** ¿La derivada de F coincide con f en varios puntos? (comprobación de cualquier resultado) */
function verifies(F: string, f: string, x: string): boolean {
  let dF: MathNode
  let fn: MathNode
  try {
    dF = math.derivative(parse(F), x)
    fn = parse(f)
  } catch {
    return false
  }
  let valid = 0
  for (const t of [0.37, 0.83, 1.21, 2.9]) {
    try {
      const a = dF.evaluate({ [x]: t }) as number
      const b = fn.evaluate({ [x]: t }) as number
      if (
        typeof a !== 'number' ||
        typeof b !== 'number' ||
        !Number.isFinite(a) ||
        !Number.isFinite(b)
      )
        continue
      if (Math.abs(a - b) > 1e-8 * Math.max(1, Math.abs(b))) return false
      valid++
    } catch {
      /* punto fuera del dominio */
    }
  }
  return valid > 0
}

export function symIntegral(expr: string, x: string): SymResult {
  let simplified: MathNode
  try {
    simplified = math.simplify(parse(expr))
  } catch {
    throw new CalcError('Expresión no válida')
  }
  const rationalized = (() => {
    try {
      return math.rationalize(simplified)
    } catch {
      return simplified
    }
  })()
  // Estrategias en orden: reglas directas (y por partes), sustitución u = g(x) y, al final,
  // desarrollar el polinomio (así 3x²(x³+1)⁴ da (x³+1)⁵/5 y no un polinomio de grado 15).
  const strategies: Array<() => MathNode> = [
    () => integrateNode(simplified, x),
    () => bySubstitution(simplified, x),
    () => bySubstitution(parse(expr), x),
    () => integrateNode(rationalized, x),
  ]
  for (const run of strategies) {
    try {
      const r = out(run())
      if (verifies(r.expr, expr, x)) return r
    } catch (err) {
      if (!(err instanceof NoRule)) throw err
    }
  }
  throw new CalcError(
    'No se encontró la integral: se integran polinomios, sen, cos, exp, 1/x y ln con argumento lineal, productos por partes (polinomio × sen/cos/exp, polinomio × ln, exp × sen/cos) y cambios de variable u = g(x) cuando aparece g′(x)',
  )
}
