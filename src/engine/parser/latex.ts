/**
 * Traduce el LaTeX que produce el editor de fórmulas (MathLive) a una expresión de math.js.
 *
 * Reglas principales:
 * - Multiplicación implícita explícita: «2x», «2\pi», «x\left(x+1\right)» → «2*x», «2*pi», «x*(x+1)».
 * - Notación en español: sen, tg, arcsen, mcd, mcm…
 * - «log» es logaritmo decimal y «ln» el natural (como en las calculadoras).
 * - Plantillas especiales: Σ, ∫, d/dx|x=a, raíz n-ésima, valor absoluto, grados (°), asignación (→).
 */
import { constNameOfCommand } from '../tools/constants'

export class LatexError extends Error {
  override name = 'LatexError'
}

export interface TranslateOptions {
  /** Modo angular. Solo afecta al símbolo de grados «°». */
  angle: 'deg' | 'rad'
}

type Token =
  | { t: 'cmd'; v: string }
  | { t: 'char'; v: string }
  | { t: 'open' } // {
  | { t: 'close' } // }

/** Funciones reconocidas (nombre escrito → nombre en math.js). */
const FUNCTIONS: Record<string, string> = {
  sin: 'sin',
  sen: 'sin',
  cos: 'cos',
  tan: 'tan',
  tg: 'tan',
  cot: 'cot',
  ctg: 'cot',
  sec: 'sec',
  csc: 'csc',
  cosec: 'csc',
  arcsin: 'asin',
  arcsen: 'asin',
  asin: 'asin',
  asen: 'asin',
  arccos: 'acos',
  acos: 'acos',
  arctan: 'atan',
  arctg: 'atan',
  atan: 'atan',
  sinh: 'sinh',
  senh: 'sinh',
  cosh: 'cosh',
  tanh: 'tanh',
  tgh: 'tanh',
  arsinh: 'asinh',
  arcsinh: 'asinh',
  asinh: 'asinh',
  arcosh: 'acosh',
  arccosh: 'acosh',
  acosh: 'acosh',
  artanh: 'atanh',
  arctanh: 'atanh',
  atanh: 'atanh',
  ln: 'log',
  log: 'log10',
  exp: 'exp',
  abs: 'abs',
  sqrt: 'sqrt',
  gcd: 'gcd',
  mcd: 'gcd',
  lcm: 'lcm',
  mcm: 'lcm',
  nCr: 'combinations',
  nPr: 'permutations',
  comb: 'combinations',
  perm: 'permutations',
  factorizar: 'factorizar',
  fact: 'factorizar',
  floor: 'floor',
  ceil: 'ceil',
  round: 'round',
  redondear: 'round',
  mod: 'mod',
  sign: 'sign',
  signo: 'sign',
  max: 'max',
  min: 'min',
  isPrime: 'isPrime',
  primo: 'isPrime',
  // Matrices y vectores
  det: 'det',
  inv: 'inv',
  inversa: 'inv',
  trn: 'transpose',
  transpuesta: 'transpose',
  rref: 'escalonada',
  escalonada: 'escalonada',
  identidad: 'identity',
  dot: 'dot',
  punto: 'dot',
  cross: 'cross',
  cruz: 'cross',
  norma: 'norm',
  modulo: 'norm',
  angulo: 'angulo',
  unitario: 'unitario',
  // Estadística y probabilidad
  media: 'mean',
  mean: 'mean',
  mediana: 'median',
  median: 'median',
  desv: 'std',
  std: 'std',
  varianza: 'variance',
  suma: 'sum',
  normpdf: 'normpdf',
  normcd: 'normcd',
  invnorm: 'invnorm',
  binompdf: 'binompdf',
  binomcd: 'binomcd',
  poissonpdf: 'poissonpdf',
  poissoncd: 'poissoncd',
  tcd: 'tcd',
  invt: 'invt',
  chicd: 'chicd',
  fcd: 'fcd',
  // Complejos
  arg: 'arg',
  conj: 'conj',
  Re: 're',
  Im: 'im',
  re: 're',
  im: 'im',
}

/** Nombres que solo se reconocen escritos como función (\operatorname{…}), no como letras sueltas. */
const ROMAN_ONLY = new Set(['re', 'im', 'Re', 'Im', 'inv', 'dot', 'arg', 'conj', 'trn', 'rref'])

const INVERSE: Record<string, string> = {
  sin: 'asin',
  cos: 'acos',
  tan: 'atan',
  cot: 'acot',
  sec: 'asec',
  csc: 'acsc',
  sinh: 'asinh',
  cosh: 'acosh',
  tanh: 'atanh',
}

/** Nombres de función ordenados de más largo a más corto, para reconocerlos dentro de palabras. */
const FUNCTION_NAMES = Object.keys(FUNCTIONS)
  .filter((n) => !ROMAN_ONLY.has(n))
  .sort((a, b) => b.length - a.length)

const GREEK: Record<string, string> = {
  alpha: 'alpha',
  beta: 'beta',
  gamma: 'gamma',
  delta: 'delta',
  theta: 'theta',
  lambda: 'lambda',
  mu: 'mu',
  sigma: 'sigma',
  phi: 'phi',
  varphi: 'phi',
  omega: 'omega',
  rho: 'rho',
  tau: 'tau',
}

const SPACING = new Set([',', ';', ':', '!', ' ', 'quad', 'qquad', 'thinspace', 'enspace'])
const SIZING = new Set([
  'big',
  'Big',
  'bigg',
  'Bigg',
  'bigr',
  'Bigr',
  'biggr',
  'Biggr',
  'bigl',
  'Bigl',
  'biggl',
  'Biggl',
  'middle',
])
const ARROWS = new Set(['to', 'rightarrow', 'longrightarrow', 'Rightarrow'])
const RELATIONS: Record<string, string> = {
  lt: '<',
  gt: '>',
  le: '<=',
  leq: '<=',
  ge: '>=',
  geq: '>=',
  ne: '!=',
  neq: '!=',
}

// ---------------------------------------------------------------------------
// Tokenizador
// ---------------------------------------------------------------------------

export function tokenize(latex: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < latex.length) {
    const c = latex[i]!
    if (c === '\\') {
      const rest = latex.slice(i + 1)
      const word = /^[a-zA-Z]+/.exec(rest)
      if (word) {
        out.push({ t: 'cmd', v: word[0] })
        i += 1 + word[0].length
      } else if (rest.length > 0) {
        // Símbolo de control: \, \; \% \{ \} \| \  …
        const sym = rest[0]!
        if (sym === '{' || sym === '}') out.push({ t: 'char', v: sym === '{' ? '(' : ')' })
        else if (sym === '%') out.push({ t: 'char', v: '%' })
        else if (sym === '|') out.push({ t: 'char', v: '|' })
        else out.push({ t: 'cmd', v: sym })
        i += 2
      } else {
        i += 1
      }
    } else if (c === '{') {
      out.push({ t: 'open' })
      i++
    } else if (c === '}') {
      out.push({ t: 'close' })
      i++
    } else if (/\s/.test(c)) {
      i++
    } else {
      out.push({ t: 'char', v: c })
      i++
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// Utilidades sobre listas de tokens
// ---------------------------------------------------------------------------

type CharTok = { t: 'char'; v: string }
type CmdTok = { t: 'cmd'; v: string }

// Con valor concreto devuelven boolean (no deben estrechar el tipo en la rama falsa).
function isChar(tok: Token | undefined, v: string): boolean
function isChar(tok: Token | undefined): tok is CharTok
function isChar(tok: Token | undefined, v?: string): boolean {
  return tok?.t === 'char' && (v === undefined || tok.v === v)
}
function isCmd(tok: Token | undefined, v: string): boolean
function isCmd(tok: Token | undefined): tok is CmdTok
function isCmd(tok: Token | undefined, v?: string): boolean {
  return tok?.t === 'cmd' && (v === undefined || tok.v === v)
}

/** Texto plano de una lista de tokens de letras (para \mathrm{…}, \operatorname{…}). */
function plainText(tokens: Token[]): string {
  const FONT = new Set([
    'mathrm',
    'operatorname',
    'text',
    'mathit',
    'mathbf',
    'textrm',
    'mathsf',
    'textit',
  ])
  return tokens
    .map((tk) => {
      if (tk.t === 'char') return tk.v
      // MathLive anida fuentes: \operatorname{\mathrm{sen}} → «sen».
      if (tk.t === 'cmd' && (SPACING.has(tk.v) || FONT.has(tk.v))) return ''
      if (tk.t === 'cmd') return `\\${tk.v}`
      return ''
    })
    .join('')
}

/** ¿Es la lista de tokens la «d» de una derivada o diferencial? (d, \mathrm{d}, \differentialD) */
function isDifferentialD(tokens: Token[]): boolean {
  if (tokens.length === 1 && isChar(tokens[0], 'd')) return true
  if (tokens.length === 1 && isCmd(tokens[0], 'differentialD')) return true
  if (
    tokens.length === 4 &&
    isCmd(tokens[0]) &&
    ['mathrm', 'operatorname', 'text', 'mathit'].includes(tokens[0].v) &&
    tokens[1]?.t === 'open' &&
    isChar(tokens[2], 'd') &&
    tokens[3]?.t === 'close'
  ) {
    return true
  }
  return false
}

// ---------------------------------------------------------------------------
// Analizador
// ---------------------------------------------------------------------------

type Piece = { k: 'v'; s: string } | { k: 'o'; s: string }

class Parser {
  private i = 0

  constructor(
    private readonly toks: Token[],
    private readonly opts: TranslateOptions,
  ) {}

  private peek(offset = 0): Token | undefined {
    return this.toks[this.i + offset]
  }

  private next(): Token | undefined {
    return this.toks[this.i++]
  }

  private eof(): boolean {
    return this.i >= this.toks.length
  }

  /** Lee un grupo {…} y devuelve sus tokens; si no hay llave, devuelve un solo token. */
  private readGroupRaw(): Token[] {
    const tok = this.next()
    if (!tok) throw new LatexError('Expresión incompleta')
    if (tok.t !== 'open') {
      if (tok.t === 'close') throw new LatexError('Llave de cierre inesperada')
      return [tok]
    }
    const start = this.i
    let depth = 1
    while (!this.eof()) {
      const t = this.next()!
      if (t.t === 'open') depth++
      else if (t.t === 'close') {
        depth--
        if (depth === 0) return this.toks.slice(start, this.i - 1)
      }
    }
    throw new LatexError('Falta cerrar una llave')
  }

  /** Lee el contenido entre \left<d> … \right<d'> (el \left ya fue consumido). */
  private readLeftRight(): { open: string; close: string; inner: Token[] } {
    const open = this.readDelimiter()
    const start = this.i
    let depth = 1
    while (!this.eof()) {
      const t = this.next()!
      if (isCmd(t, 'left')) depth++
      else if (isCmd(t, 'right')) {
        depth--
        if (depth === 0) {
          const inner = this.toks.slice(start, this.i - 1)
          const close = this.readDelimiter()
          return { open, close, inner }
        }
      }
    }
    throw new LatexError('Falta cerrar un paréntesis')
  }

  private readDelimiter(): string {
    const t = this.next()
    if (!t) throw new LatexError('Falta un delimitador')
    if (t.t === 'char') return t.v
    if (t.t === 'cmd') {
      if (['vert', 'lvert', 'rvert', 'mid'].includes(t.v)) return '|'
      if (t.v === 'lbrack') return '['
      if (t.v === 'rbrack') return ']'
      if (t.v === 'lbrace') return '('
      if (t.v === 'rbrace') return ')'
      if (t.v === 'langle' || t.v === 'rangle') return t.v
      return t.v
    }
    throw new LatexError('Delimitador no válido')
  }

  /** Lee hasta el cierre correspondiente de un ( o [ sin \left (ya consumido). */
  private readPlainParen(open: string): Token[] {
    const close = open === '(' ? ')' : ']'
    const start = this.i
    let depth = 1
    while (!this.eof()) {
      const t = this.next()!
      if (isChar(t, open)) depth++
      else if (isChar(t, close)) {
        depth--
        if (depth === 0) return this.toks.slice(start, this.i - 1)
      }
    }
    throw new LatexError('Falta cerrar un paréntesis')
  }

  /** Lee hasta la siguiente barra | del mismo nivel (valor absoluto sin \left). */
  private readUntilBar(): Token[] {
    const start = this.i
    let depth = 0
    while (!this.eof()) {
      const t = this.next()!
      if (t.t === 'open' || isCmd(t, 'left')) depth++
      else if (t.t === 'close' || isCmd(t, 'right')) depth--
      else if (depth === 0 && isChar(t, '|')) return this.toks.slice(start, this.i - 1)
    }
    throw new LatexError('Falta cerrar el valor absoluto |…|')
  }

  /**
   * Lee un «término» como argumento de una función sin paréntesis (\sin 2x) o el cuerpo
   * de Σ: hasta el siguiente + / − / = / coma / relación de nivel superior.
   */
  private readTermTokens(stopAtFunction: boolean): Token[] {
    const start = this.i
    let depth = 0
    let first = true
    while (!this.eof()) {
      const t = this.peek()!
      if (t.t === 'open' || isCmd(t, 'left')) depth++
      else if (t.t === 'close' || isCmd(t, 'right')) depth--
      else if (depth === 0 && !first) {
        if (isChar(t) && ['+', '-', '=', ',', '<', '>'].includes(t.v)) break
        if (isCmd(t) && (ARROWS.has(t.v) || t.v in RELATIONS || t.v === 'pm')) break
        if (
          stopAtFunction &&
          isCmd(t) &&
          (t.v in FUNCTIONS || ['sum', 'int', 'prod'].includes(t.v))
        )
          break
      }
      first = false
      this.i++
      // Un comando \left abre: avanzar hasta su \right lo hace el bucle mediante depth.
    }
    return this.toks.slice(start, this.i)
  }

  /** Traduce una sublista de tokens. */
  private sub(tokens: Token[]): string {
    return new Parser(tokens, this.opts).parse()
  }

  /** Traduce argumentos separados por comas de nivel superior. */
  private args(tokens: Token[]): string {
    const parts: Token[][] = [[]]
    let depth = 0
    for (const t of tokens) {
      if (t.t === 'open' || isCmd(t, 'left') || isChar(t, '(') || isChar(t, '[')) depth++
      else if (t.t === 'close' || isCmd(t, 'right') || isChar(t, ')') || isChar(t, ']')) depth--
      if (depth === 0 && isChar(t, ',')) parts.push([])
      else parts[parts.length - 1]!.push(t)
    }
    return parts.map((p) => this.sub(p)).join(', ')
  }

  parse(): string {
    const pieces: Piece[] = []

    const pushValue = (s: string): void => {
      const last = pieces[pieces.length - 1]
      if (last && last.k === 'v') pieces.push({ k: 'o', s: '*' })
      pieces.push({ k: 'v', s })
    }
    const pushOp = (s: string): void => {
      pieces.push({ k: 'o', s })
    }
    const lastValue = (what: string): Piece & { k: 'v' } => {
      const last = pieces[pieces.length - 1]
      if (!last || last.k !== 'v') throw new LatexError(`«${what}» necesita un valor antes`)
      return last
    }
    const wrap = (s: string): string =>
      /^[A-Za-z_][A-Za-z0-9_]*$|^[0-9.]+$/.test(s) ? s : `(${s})`

    /** Exponente, subíndice, factorial, porcentaje y grados que siguen a un valor. */
    const postfix = (): void => {
      for (;;) {
        const t = this.peek()
        if (isChar(t, '^')) {
          this.i++
          const raw = this.readGroupRaw()
          const v = lastValue('^')
          if (raw.length === 1 && isCmd(raw[0], 'circ')) {
            v.s = this.degrees(v.s)
          } else if (
            raw.length === 1 &&
            (isChar(raw[0], 'T') ||
              isCmd(raw[0], 'top') ||
              isCmd(raw[0], 'intercal') ||
              isCmd(raw[0], 'mathsf'))
          ) {
            v.s = `transpose(${v.s})`
          } else if (raw.length === 4 && isCmd(raw[0], 'mathsf') && isChar(raw[2], 'T')) {
            v.s = `transpose(${v.s})`
          } else {
            v.s = `${wrap(v.s)}^(${this.sub(raw)})`
          }
        } else if (isChar(t, '!')) {
          this.i++
          const v = lastValue('!')
          v.s = `${wrap(v.s)}!`
        } else if (isChar(t, '%')) {
          this.i++
          const v = lastValue('%')
          v.s = `${wrap(v.s)}%`
        } else if (isCmd(t, 'degree') || isChar(t, '°')) {
          this.i++
          const v = lastValue('°')
          v.s = this.degrees(v.s)
        } else if (isChar(t, "'")) {
          throw new LatexError('La notación prima (f′) no está disponible; usa d/dx')
        } else {
          return
        }
      }
    }

    while (!this.eof()) {
      const t = this.next()!

      if (t.t === 'open') {
        // Grupo suelto {…}: se trata como paréntesis.
        this.i--
        const raw = this.readGroupRaw()
        if (raw.length) pushValue(`(${this.sub(raw)})`)
        postfix()
        continue
      }
      if (t.t === 'close') throw new LatexError('Llave de cierre inesperada')

      if (t.t === 'char') {
        const c = t.v
        if (/[0-9.]/.test(c)) {
          let num = c
          while (isChar(this.peek()) && /[0-9.]/.test((this.peek() as { v: string }).v)) {
            num += (this.next() as { v: string }).v
          }
          if ((num.match(/\./g) ?? []).length > 1) throw new LatexError(`Número no válido: ${num}`)
          if (num === '.') throw new LatexError('Punto decimal sin número')
          pushValue(num.startsWith('.') ? `0${num}` : num)
          postfix()
          continue
        }
        if (/[a-zA-Z]/.test(c)) {
          let word = c
          while (isChar(this.peek()) && /[a-zA-Z]/.test((this.peek() as { v: string }).v)) {
            word += (this.next() as { v: string }).v
          }
          this.word(word, pushValue, postfix)
          continue
        }
        if (c === '(' || c === '[') {
          const inner = this.readPlainParen(c)
          pushValue(c === '[' ? `[${this.args(inner)}]` : `(${this.args(inner)})`)
          postfix()
          continue
        }
        if (c === '|') {
          const inner = this.readUntilBar()
          pushValue(`abs(${this.sub(inner)})`)
          postfix()
          continue
        }
        if (
          c === '+' ||
          c === '-' ||
          c === '*' ||
          c === '/' ||
          c === '=' ||
          c === '<' ||
          c === '>'
        ) {
          // «<=» y «>=» escritos como dos caracteres.
          if ((c === '<' || c === '>') && isChar(this.peek(), '=')) {
            this.i++
            pushOp(`${c}=`)
          } else {
            pushOp(c)
          }
          continue
        }
        if (c === '×' || c === '·') {
          pushOp('*')
          continue
        }
        if (c === '÷') {
          pushOp('/')
          continue
        }
        if (c === ',')
          throw new LatexError('Coma fuera de una lista de argumentos (usa punto decimal)')
        if (c === ')' || c === ']') throw new LatexError('Paréntesis de cierre inesperado')
        if (c === 'π') {
          pushValue('pi')
          postfix()
          continue
        }
        if (c === 'θ') {
          pushValue('theta')
          postfix()
          continue
        }
        if (c === '_') throw new LatexError('Subíndice inesperado')
        if (c === '^') throw new LatexError('Exponente sin base')
        if (c === '!' || c === '%') throw new LatexError(`«${c}» necesita un valor antes`)
        throw new LatexError(`Símbolo no reconocido: ${c}`)
      }

      // --- Comandos ---
      const cmd = t.v
      if (SPACING.has(cmd)) continue
      if (SIZING.has(cmd)) continue // \Bigr| → la barra se procesa a continuación
      if (cmd === 'placeholder') throw new LatexError('Falta completar un espacio de la expresión')
      if (cmd === 'cdot' || cmd === 'times' || cmd === 'ast') {
        pushOp('*')
        continue
      }
      if (cmd === 'div') {
        pushOp('/')
        continue
      }
      if (ARROWS.has(cmd)) {
        pushOp('→')
        continue
      }
      if (cmd in RELATIONS) {
        pushOp(RELATIONS[cmd]!)
        continue
      }
      if (cmd === 'pi') {
        pushValue('pi')
        postfix()
        continue
      }
      if (cmd === 'exponentialE') {
        pushValue('e')
        postfix()
        continue
      }
      if (cmd === 'imaginaryI') {
        pushValue('i')
        postfix()
        continue
      }
      if (cmd === 'infty') {
        pushValue('Infinity')
        postfix()
        continue
      }
      const constant = constNameOfCommand(cmd)
      if (constant) {
        pushValue(constant)
        postfix()
        continue
      }
      if (cmd in GREEK) {
        pushValue(GREEK[cmd]!)
        postfix()
        continue
      }
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac' || cmd === 'cfrac') {
        const num = this.readGroupRaw()
        const den = this.readGroupRaw()
        const deriv = this.derivative(num, den)
        if (deriv) {
          pushValue(deriv)
        } else {
          pushValue(`(${this.sub(num)})/(${this.sub(den)})`)
        }
        postfix()
        continue
      }
      if (cmd === 'sqrt') {
        let index: Token[] | null = null
        if (isChar(this.peek(), '[')) {
          this.i++
          index = this.readPlainParen('[')
        }
        const radicand = this.readGroupRaw()
        pushValue(
          index
            ? `nthRoot(${this.sub(radicand)}, ${this.sub(index)})`
            : `sqrt(${this.sub(radicand)})`,
        )
        postfix()
        continue
      }
      if (cmd === 'left') {
        const { open, close, inner } = this.readLeftRight()
        if (open === '|' && close === '|') pushValue(`abs(${this.sub(inner)})`)
        else if (open === '.' && close === '|') {
          // \left. f \right|_{x=a}: barra de evaluación (solo válida tras d/dx).
          throw new LatexError('Barra de evaluación sin derivada')
        } else if (open === '[' && close === ']') pushValue(`[${this.args(inner)}]`)
        else if (
          (open === '(' || open === '[' || open === '.') &&
          (close === ')' || close === ']' || close === '.')
        )
          pushValue(`(${this.args(inner)})`)
        else if (open === 'lfloor') pushValue(`floor(${this.sub(inner)})`)
        else if (open === 'lceil') pushValue(`ceil(${this.sub(inner)})`)
        else throw new LatexError(`Delimitadores no soportados: ${open} ${close}`)
        postfix()
        continue
      }
      if (cmd === 'right') throw new LatexError('Paréntesis de cierre inesperado')
      if (cmd === 'lfloor' || cmd === 'lceil') {
        const close = cmd === 'lfloor' ? 'rfloor' : 'rceil'
        const start = this.i
        while (!this.eof() && !isCmd(this.peek(), close)) this.i++
        if (this.eof()) throw new LatexError('Falta cerrar la función parte entera')
        const inner = this.toks.slice(start, this.i)
        this.i++
        pushValue(`${cmd === 'lfloor' ? 'floor' : 'ceil'}(${this.sub(inner)})`)
        postfix()
        continue
      }
      if (['vert', 'lvert', 'mid'].includes(cmd)) {
        const start = this.i
        let depth = 0
        while (!this.eof()) {
          const tk = this.peek()!
          if (tk.t === 'open' || isCmd(tk, 'left')) depth++
          else if (tk.t === 'close' || isCmd(tk, 'right')) depth--
          else if (depth === 0 && (isCmd(tk, 'vert') || isCmd(tk, 'rvert') || isCmd(tk, 'mid')))
            break
          this.i++
        }
        if (this.eof()) throw new LatexError('Falta cerrar el valor absoluto |…|')
        const inner = this.toks.slice(start, this.i)
        this.i++
        pushValue(`abs(${this.sub(inner)})`)
        postfix()
        continue
      }
      if (
        ['mathrm', 'operatorname', 'text', 'mathit', 'mathbf', 'textrm', 'mathsf'].includes(cmd)
      ) {
        const raw = this.readGroupRaw()
        const name = plainText(raw).trim()
        if (!name) continue
        if (/^[0-9.]+$/.test(name)) {
          pushValue(name)
          postfix()
          continue
        }
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name)) throw new LatexError(`Nombre no válido: ${name}`)
        this.word(name, pushValue, postfix, true)
        continue
      }
      if (cmd in FUNCTIONS) {
        this.func(cmd, pushValue, postfix)
        continue
      }
      if (cmd === 'sum' || cmd === 'prod') {
        pushValue(this.bigOperator(cmd))
        postfix()
        continue
      }
      if (cmd === 'int') {
        pushValue(this.integral())
        postfix()
        continue
      }
      if (cmd === 'begin') {
        pushValue(this.matrixEnv())
        postfix()
        continue
      }
      if (cmd === 'angle' || cmd === 'measuredangle') {
        // Forma polar r∠θ (θ en el modo angular actual).
        const last = pieces[pieces.length - 1]
        if (!last || last.k !== 'v') throw new LatexError('«∠» necesita el módulo antes: r∠θ')
        const term = this.readTermTokens(true)
        if (!term.length) throw new LatexError('Falta el ángulo después de ∠')
        last.s = `polar(${last.s}, ${this.sub(term)})`
        continue
      }
      if (cmd === 'circ') throw new LatexError('Usa ° como exponente: 30^{\\circ}')
      if (cmd === 'pm') throw new LatexError('«±» no se puede evaluar directamente')
      throw new LatexError(`Comando no reconocido: \\${cmd}`)
    }

    // Asignación «expr → A».
    const arrow = pieces.findIndex((p) => p.k === 'o' && p.s === '→')
    if (arrow >= 0) {
      const target = pieces.slice(arrow + 1)
      if (
        target.length !== 1 ||
        target[0]!.k !== 'v' ||
        !/^[A-Za-z_][A-Za-z0-9_]*$/.test(target[0]!.s)
      ) {
        throw new LatexError('Después de → debe ir el nombre de una variable')
      }
      const expr = join(pieces.slice(0, arrow))
      if (!expr) throw new LatexError('Falta la expresión antes de →')
      return `${target[0]!.s} = (${expr})`
    }
    return join(pieces)
  }

  /** \begin{pmatrix} a & b \\ c & d \end{pmatrix} → [[a, b], [c, d]]. Una fila o columna → vector. */
  private matrixEnv(): string {
    const envName = plainText(this.readGroupRaw())
    const kinds = ['pmatrix', 'bmatrix', 'matrix', 'vmatrix', 'Bmatrix', 'smallmatrix', 'array']
    if (!kinds.includes(envName)) throw new LatexError(`Entorno no soportado: ${envName}`)
    if (envName === 'array' && this.peek()?.t === 'open') this.readGroupRaw() // {cc}
    const start = this.i
    let depth = 0
    while (!this.eof()) {
      const t = this.peek()!
      if (isCmd(t, 'begin')) depth++
      if (isCmd(t, 'end')) {
        if (depth === 0) break
        depth--
      }
      this.i++
    }
    if (this.eof()) throw new LatexError('Falta cerrar la matriz')
    const body = this.toks.slice(start, this.i)
    this.i++ // \end
    this.readGroupRaw() // {pmatrix}
    const rows: Token[][][] = [[[]]]
    let d = 0
    for (const t of body) {
      if (t.t === 'open' || isCmd(t, 'left') || isCmd(t, 'begin')) d++
      else if (t.t === 'close' || isCmd(t, 'right') || isCmd(t, 'end')) d--
      if (d === 0 && isCmd(t, '\\')) rows.push([[]])
      else if (d === 0 && isChar(t, '&')) rows[rows.length - 1]!.push([])
      else rows[rows.length - 1]![rows[rows.length - 1]!.length - 1]!.push(t)
    }
    // Quitar una fila vacía final (\\ al final).
    const clean = rows.filter((r) => r.some((c) => c.length))
    if (!clean.length) throw new LatexError('Matriz vacía')
    const cells = clean.map((r) =>
      r.map((c) => {
        if (
          !c.length ||
          c.every((t) => isCmd(t, 'placeholder') || t.t === 'open' || t.t === 'close')
        )
          throw new LatexError('Falta completar un elemento de la matriz')
        return this.sub(c)
      }),
    )
    const width = cells[0]!.length
    if (cells.some((r) => r.length !== width))
      throw new LatexError('Todas las filas deben tener el mismo número de elementos')
    let out: string
    if (cells.length === 1) out = `[${cells[0]!.join(', ')}]`
    else if (width === 1) out = `[${cells.map((r) => r[0]).join(', ')}]`
    else out = `[${cells.map((r) => `[${r.join(', ')}]`).join(', ')}]`
    return envName === 'vmatrix' ? `det(${out})` : out
  }

  private degrees(s: string): string {
    const w = /^[A-Za-z_][A-Za-z0-9_]*$|^[0-9.]+$/.test(s) ? s : `(${s})`
    return this.opts.angle === 'deg' ? w : `(${w} * pi / 180)`
  }

  /** Palabra de letras: funciones conocidas, Ans, o variables de una letra (AB = A·B). */
  private word(
    word: string,
    pushValue: (s: string) => void,
    postfix: () => void,
    fromRoman = false,
  ): void {
    if (fromRoman) {
      if (word in FUNCTIONS) return this.func(word, pushValue, postfix)
      if (word === 'pi') {
        pushValue('pi')
        postfix()
        return
      }
      if (word.toLowerCase() === 'ans') {
        pushValue('ans')
        postfix()
        return
      }
      // \mathrm{abc}: un identificador de varias letras.
      pushValue(word)
      postfix()
      return
    }
    let i = 0
    while (i < word.length) {
      const rest = word.slice(i)
      const fn = FUNCTION_NAMES.find((n) => rest.startsWith(n))
      if (fn && i + fn.length === word.length) {
        // Solo reconocemos funciones al final de la palabra (p. ej. «2xsen(x)»).
        this.func(fn, pushValue, postfix)
        return
      }
      if (rest.startsWith('pi')) {
        pushValue('pi')
        i += 2
        if (i === word.length) postfix()
        continue
      }
      if (rest.toLowerCase().startsWith('ans') && (rest.length === 3 || i + 3 === word.length)) {
        pushValue('ans')
        i += 3
        if (i === word.length) postfix()
        continue
      }
      const letter = word[i]!
      i++
      let name = letter
      if (i === word.length && isChar(this.peek(), '_')) {
        this.i++
        const raw = this.readGroupRaw()
        const subName = plainText(raw)
        if (!/^[A-Za-z0-9]+$/.test(subName)) throw new LatexError('Subíndice no válido')
        name = `${letter}_${subName}`
      }
      pushValue(name)
      if (i === word.length) postfix()
    }
  }

  /** Función con argumento entre paréntesis o término siguiente. Soporta ^{-1}, ^{n} y log_{b}. */
  private func(name: string, pushValue: (s: string) => void, postfix: () => void): void {
    let fn = FUNCTIONS[name]!
    let power: string | null = null
    let base: string | null = null
    for (;;) {
      if (isChar(this.peek(), '^')) {
        this.i++
        const raw = this.readGroupRaw()
        const p = plainText(raw)
        if (p === '-1' && fn in INVERSE) fn = INVERSE[fn]!
        else power = this.sub(raw)
      } else if (isChar(this.peek(), '_')) {
        this.i++
        base = this.sub(this.readGroupRaw())
      } else break
    }
    // Saltar espacios explícitos.
    while (isCmd(this.peek()) && SPACING.has((this.peek() as { v: string }).v)) this.i++

    let arg: string
    const t = this.peek()
    if (isCmd(t, 'left')) {
      this.i++
      const { inner } = this.readLeftRight()
      arg = this.args(inner)
    } else if (isChar(t, '(')) {
      this.i++
      arg = this.args(this.readPlainParen('('))
    } else {
      const term = this.readTermTokens(true)
      if (term.length === 0) throw new LatexError(`Falta el argumento de ${name}`)
      arg = this.sub(term)
    }
    if (!arg) throw new LatexError(`Falta el argumento de ${name}`)

    let call: string
    if (base !== null) {
      if (fn !== 'log10' && fn !== 'log') throw new LatexError(`${name} no admite base`)
      call = `log(${arg}, ${base})`
    } else {
      call = `${fn}(${arg})`
    }
    pushValue(power ? `(${call})^(${power})` : call)
    postfix()
  }

  /** Σ y Π: \sum_{i=a}^{b} cuerpo → sumatorio(cuerpo, i, a, b). */
  private bigOperator(cmd: 'sum' | 'prod'): string {
    let lower: Token[] | null = null
    let upper: Token[] | null = null
    for (let k = 0; k < 2; k++) {
      if (isChar(this.peek(), '_')) {
        this.i++
        lower = this.readGroupRaw()
      } else if (isChar(this.peek(), '^')) {
        this.i++
        upper = this.readGroupRaw()
      }
    }
    const label = cmd === 'sum' ? 'Σ' : 'Π'
    if (!lower || !upper) throw new LatexError(`${label} necesita límites: ${label}(i=1 hasta n)`)
    const eq = lower.findIndex((tk) => isChar(tk, '='))
    if (eq < 1) throw new LatexError(`El límite inferior de ${label} debe ser «i=valor»`)
    const variable = plainText(lower.slice(0, eq))
    if (!/^[A-Za-z]$/.test(variable)) throw new LatexError(`Variable de ${label} no válida`)
    const from = this.sub(lower.slice(eq + 1))
    const to = this.sub(upper)
    while (isCmd(this.peek()) && SPACING.has((this.peek() as { v: string }).v)) this.i++
    const body = this.readTermTokens(false)
    if (body.length === 0) throw new LatexError(`Falta la expresión de ${label}`)
    const fn = cmd === 'sum' ? 'sumatorio' : 'productorio'
    return `${fn}(${this.sub(body)}, ${variable}, ${from}, ${to})`
  }

  /** ∫_{a}^{b} f dx → integral(f, x, a, b). */
  private integral(): string {
    let lower: Token[] | null = null
    let upper: Token[] | null = null
    for (let k = 0; k < 2; k++) {
      if (isChar(this.peek(), '_')) {
        this.i++
        lower = this.readGroupRaw()
      } else if (isChar(this.peek(), '^')) {
        this.i++
        upper = this.readGroupRaw()
      }
    }
    if (!lower || !upper) {
      throw new LatexError('Solo hay integrales definidas: indica los límites ∫ de a hasta b')
    }
    // Buscar el diferencial «d x» al nivel superior.
    const start = this.i
    let depth = 0
    let j = this.i
    let dStart = -1
    let dLen = 0
    while (j < this.toks.length) {
      const tk = this.toks[j]!
      if (tk.t === 'open' || isCmd(tk, 'left')) depth++
      else if (tk.t === 'close' || isCmd(tk, 'right')) depth--
      else if (depth === 0) {
        // \mathrm{d}x  |  \differentialD x  |  d x (al final)
        if (isCmd(tk) && ['mathrm', 'operatorname', 'text', 'mathit'].includes(tk.v)) {
          const slice = this.toks.slice(j, j + 4)
          if (
            isDifferentialD(slice) &&
            isChar(this.toks[j + 4]) &&
            /[a-zA-Z]/.test((this.toks[j + 4] as { v: string }).v)
          ) {
            dStart = j
            dLen = 5
            break
          }
        }
        if (isCmd(tk, 'differentialD') && isChar(this.toks[j + 1])) {
          dStart = j
          dLen = 2
          break
        }
        if (
          isChar(tk, 'd') &&
          isChar(this.toks[j + 1]) &&
          /[a-zA-Z]/.test((this.toks[j + 1] as { v: string }).v) &&
          j + 2 >= this.toks.length
        ) {
          dStart = j
          dLen = 2
          break
        }
      }
      j++
    }
    if (dStart < 0) throw new LatexError('Falta el diferencial de la integral (por ejemplo dx)')
    const body = this.toks.slice(start, dStart)
    const variable = (this.toks[dStart + dLen - 1] as { v: string }).v
    this.i = dStart + dLen
    if (body.length === 0) throw new LatexError('Falta la función a integrar')
    return `integral(${this.sub(body)}, ${variable}, ${this.sub(lower)}, ${this.sub(upper)})`
  }

  /**
   * Derivada en un punto: \frac{d}{dx}\left(f\right)\Bigr|_{x=a}  (también d^2/dx^2).
   * Devuelve null si la fracción no es una derivada.
   */
  private derivative(num: Token[], den: Token[]): string | null {
    // Numerador: d   o   d^2 / d^{2}
    let order = 1
    let numD = num
    const caret = num.findIndex((tk) => isChar(tk, '^'))
    if (caret >= 0) {
      numD = num.slice(0, caret)
      const p = plainText(num.slice(caret + 1).filter((tk) => tk.t === 'char'))
      if (p !== '2') return null
      order = 2
    }
    if (!isDifferentialD(numD)) return null
    // Denominador: d x   o   d x^2
    let denBody = den
    const dcaret = den.findIndex((tk) => isChar(tk, '^'))
    if (dcaret >= 0) denBody = den.slice(0, dcaret)
    const last = denBody[denBody.length - 1]
    if (!isChar(last) || !/[a-zA-Z]/.test(last.v)) return null
    if (!isDifferentialD(denBody.slice(0, -1))) return null
    const variable = last.v

    // Cuerpo: (f) entre paréntesis.
    let body: Token[]
    const t = this.peek()
    if (isCmd(t, 'left')) {
      this.i++
      body = this.readLeftRight().inner
    } else if (isChar(t, '(')) {
      this.i++
      body = this.readPlainParen('(')
    } else {
      throw new LatexError('Escribe la función de la derivada entre paréntesis: d/dx(f)|x=a')
    }
    // Barra de evaluación: | , \Bigr| , \right| , \vert
    while (
      isCmd(this.peek()) &&
      (SIZING.has((this.peek() as { v: string }).v) ||
        SPACING.has((this.peek() as { v: string }).v))
    )
      this.i++
    if (isChar(this.peek(), '|') || isCmd(this.peek(), 'vert') || isCmd(this.peek(), 'mid'))
      this.i++
    if (!isChar(this.peek(), '_')) {
      throw new LatexError('Indica el punto de la derivada: d/dx(f)|x=a')
    }
    this.i++
    const at = this.readGroupRaw()
    const eq = at.findIndex((tk) => isChar(tk, '='))
    if (eq < 1 || plainText(at.slice(0, eq)) !== variable) {
      throw new LatexError(`El punto debe escribirse como ${variable}=valor`)
    }
    const point = this.sub(at.slice(eq + 1))
    const fn = order === 1 ? 'derivada' : 'derivada2'
    return `${fn}(${this.sub(body)}, ${variable}, ${point})`
  }
}

function join(pieces: Piece[]): string {
  return pieces
    .map((p) => p.s)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Traduce LaTeX del editor a una expresión de math.js. Lanza LatexError si no es válida. */
export function latexToMath(latex: string, opts: TranslateOptions = { angle: 'rad' }): string {
  const tokens = tokenize(latex)
  const out = new Parser(tokens, opts).parse()
  if (!out) throw new LatexError('Expresión vacía')
  return out
}
