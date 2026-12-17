/**
 * Hoja de cálculo (spec §19): celdas con números, texto o fórmulas estilo Excel.
 *
 * - Fórmulas: «=A1*B1^2/2», «=SUMA(A1:A5)» o «=SUM(A1:A5)», separador «,» o «;».
 * - Funciones en español e inglés (SUMA/SUM, PROMEDIO/AVERAGE, SI/IF, RAIZ/SQRT…).
 * - Referencias relativas (A1) y absolutas ($A$1) al copiar o rellenar.
 * - Errores como en Excel: #REF!, #DIV/0!, #NOMBRE?, #VALOR!, #CICLO!
 */
import { formatNumber, getDecimals } from '../core/format'
import { all, create, type EvalFunction, type MathJsInstance } from 'mathjs'

export type CellValue = number | string | boolean | null

export interface CellError {
  error: string
}

export type Computed = CellValue | CellError

export const isError = (v: Computed): v is CellError =>
  typeof v === 'object' && v !== null && 'error' in v

const MAX_COLS = 26 * 2 // A…AZ
const MAX_ROWS = 1000

// ---------------------------------------------------------------- direcciones

export function colToIndex(col: string): number {
  let n = 0
  for (const c of col.toUpperCase()) n = n * 26 + (c.charCodeAt(0) - 64)
  return n - 1
}

export function indexToCol(i: number): string {
  let s = ''
  let n = i + 1
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

export function addr(col: number, row: number): string {
  return `${indexToCol(col)}${row + 1}`
}

export function parseAddr(a: string): { col: number; row: number } | null {
  const m = /^\$?([A-Za-z]{1,2})\$?(\d+)$/.exec(a)
  if (!m) return null
  const col = colToIndex(m[1]!)
  const row = Number(m[2]) - 1
  if (col < 0 || col >= MAX_COLS || row < 0 || row >= MAX_ROWS) return null
  return { col, row }
}

// ---------------------------------------------------------------- funciones

/** Nombre en la hoja (español o inglés) → nombre canónico en inglés (como lo guarda Excel). */
const FN_ALIASES: Record<string, string> = {
  SUMA: 'SUM',
  SUM: 'SUM',
  PROMEDIO: 'AVERAGE',
  AVERAGE: 'AVERAGE',
  MIN: 'MIN',
  MAX: 'MAX',
  CONTAR: 'COUNT',
  COUNT: 'COUNT',
  RAIZ: 'SQRT',
  RAÍZ: 'SQRT',
  SQRT: 'SQRT',
  ABS: 'ABS',
  REDONDEAR: 'ROUND',
  ROUND: 'ROUND',
  POTENCIA: 'POWER',
  POWER: 'POWER',
  EXP: 'EXP',
  LN: 'LN',
  LOG10: 'LOG10',
  LOG: 'LOG',
  SENO: 'SIN',
  SEN: 'SIN',
  SIN: 'SIN',
  COS: 'COS',
  TAN: 'TAN',
  ASENO: 'ASIN',
  ASIN: 'ASIN',
  ACOS: 'ACOS',
  ATAN: 'ATAN',
  RADIANES: 'RADIANS',
  RADIANS: 'RADIANS',
  GRADOS: 'DEGREES',
  DEGREES: 'DEGREES',
  PI: 'PI',
  SI: 'IF',
  IF: 'IF',
  MEDIANA: 'MEDIAN',
  MEDIAN: 'MEDIAN',
  'DESVEST.M': 'STDEV.S',
  DESVEST: 'STDEV.S',
  'STDEV.S': 'STDEV.S',
  STDEV: 'STDEV.S',
  'DESVEST.P': 'STDEV.P',
  'STDEV.P': 'STDEV.P',
  'VAR.S': 'VAR.S',
  'VAR.P': 'VAR.P',
  ENTERO: 'INT',
  INT: 'INT',
  RESIDUO: 'MOD',
  MOD: 'MOD',
  FACT: 'FACT',
  PRODUCTO: 'PRODUCT',
  PRODUCT: 'PRODUCT',
  'SUMA.CUADRADOS': 'SUMSQ',
  SUMSQ: 'SUMSQ',
}

/** Nombre de la función interna de math.js para cada función canónica. */
const FN_IMPL: Record<string, string> = {
  SUM: 'xSUM',
  AVERAGE: 'xAVERAGE',
  MIN: 'xMIN',
  MAX: 'xMAX',
  COUNT: 'xCOUNT',
  SQRT: 'xSQRT',
  ABS: 'abs',
  ROUND: 'xROUND',
  POWER: 'pow',
  EXP: 'exp',
  LN: 'xLN',
  LOG10: 'log10',
  LOG: 'xLOG',
  SIN: 'sin',
  COS: 'cos',
  TAN: 'tan',
  ASIN: 'asin',
  ACOS: 'acos',
  ATAN: 'atan',
  RADIANS: 'xRADIANS',
  DEGREES: 'xDEGREES',
  PI: 'xPI',
  IF: 'xIF',
  MEDIAN: 'xMEDIAN',
  'STDEV.S': 'xSTDEVS',
  'STDEV.P': 'xSTDEVP',
  'VAR.S': 'xVARS',
  'VAR.P': 'xVARP',
  INT: 'floor',
  MOD: 'mod',
  FACT: 'factorial',
  PRODUCT: 'xPRODUCT',
  SUMSQ: 'xSUMSQ',
}

class SheetFnError extends Error {
  constructor(readonly code: string) {
    super(code)
  }
}

function numbers(args: unknown[]): number[] {
  const out: number[] = []
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk)
    else if (typeof v === 'number') out.push(v)
    else if (typeof v === 'boolean') out.push(v ? 1 : 0)
    // texto y vacíos se ignoran en rangos (como Excel)
  }
  args.forEach(walk)
  return out
}

function createSheetMath(): MathJsInstance {
  // Rangos como arreglos simples (no Matrix) para las funciones de agregación.
  const m = create(all!, { matrix: 'Array' })
  const need = (xs: number[]) => {
    if (!xs.length) throw new SheetFnError('#DIV/0!')
    return xs
  }
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const variance = (xs: number[], sample: boolean) => {
    const mu = mean(xs)
    const ss = xs.reduce((a, x) => a + (x - mu) ** 2, 0)
    if (sample && xs.length < 2) throw new SheetFnError('#DIV/0!')
    return ss / (xs.length - (sample ? 1 : 0))
  }
  m.import(
    {
      xSUM: (...a: unknown[]) => numbers(a).reduce((s, x) => s + x, 0),
      xPRODUCT: (...a: unknown[]) => numbers(a).reduce((s, x) => s * x, 1),
      xSUMSQ: (...a: unknown[]) => numbers(a).reduce((s, x) => s + x * x, 0),
      xAVERAGE: (...a: unknown[]) => mean(need(numbers(a))),
      xMIN: (...a: unknown[]) => (numbers(a).length ? Math.min(...numbers(a)) : 0),
      xMAX: (...a: unknown[]) => (numbers(a).length ? Math.max(...numbers(a)) : 0),
      xCOUNT: (...a: unknown[]) => numbers(a).length,
      xMEDIAN: (...a: unknown[]) => {
        const xs = need(numbers(a)).sort((p, q) => p - q)
        const k = Math.floor(xs.length / 2)
        return xs.length % 2 ? xs[k]! : (xs[k - 1]! + xs[k]!) / 2
      },
      xSTDEVS: (...a: unknown[]) => Math.sqrt(variance(need(numbers(a)), true)),
      xSTDEVP: (...a: unknown[]) => Math.sqrt(variance(need(numbers(a)), false)),
      xVARS: (...a: unknown[]) => variance(need(numbers(a)), true),
      xVARP: (...a: unknown[]) => variance(need(numbers(a)), false),
      xSQRT: (x: number) => {
        if (x < 0) throw new SheetFnError('#NUM!')
        return Math.sqrt(x)
      },
      xLN: (x: number) => {
        if (x <= 0) throw new SheetFnError('#NUM!')
        return Math.log(x)
      },
      xLOG: (x: number, b = 10) => {
        if (x <= 0 || b <= 0 || b === 1) throw new SheetFnError('#NUM!')
        return Math.log(x) / Math.log(b)
      },
      xROUND: (x: number, d = 0) => {
        const f = 10 ** d
        return Math.round(x * f) / f
      },
      xRADIANS: (x: number) => (x * Math.PI) / 180,
      xDEGREES: (x: number) => (x * 180) / Math.PI,
      xPI: () => Math.PI,
      xIF: (c: unknown, a: unknown, b: unknown = false) => (c ? a : b),
    },
    { override: true },
  )
  return m
}

// ---------------------------------------------------------------- traducción de fórmulas

interface Translated {
  expr: string
  deps: string[]
}

/** Traduce una fórmula Excel (sin «=») a math.js. Lanza SheetFnError('#NOMBRE?') si no la entiende. */
function translateFormula(f: string): Translated {
  const deps = new Set<string>()
  let out = ''
  let i = 0
  const s = f
  while (i < s.length) {
    const c = s[i]!
    // Texto entre comillas
    if (c === '"') {
      const end = s.indexOf('"', i + 1)
      if (end < 0) throw new SheetFnError('#VALOR!')
      out += JSON.stringify(s.slice(i + 1, end))
      i = end + 1
      continue
    }
    // Referencias y rangos: $A$1, A1:B3
    const ref = /^\$?[A-Za-z]{1,2}\$?\d+(?::\$?[A-Za-z]{1,2}\$?\d+)?/.exec(s.slice(i))
    const fn = /^[A-Za-zÁÉÍÓÚáéíóú][A-Za-zÁÉÍÓÚáéíóú0-9.]*(?=\s*\()/.exec(s.slice(i))
    if (
      fn &&
      !(ref && ref[0].length >= fn[0].length && /\d$/.test(ref[0]) && !fn[0].includes('.'))
    ) {
      const canon = FN_ALIASES[fn[0].toUpperCase()]
      if (!canon) throw new SheetFnError('#NOMBRE?')
      out += FN_IMPL[canon]
      i += fn[0].length
      continue
    }
    if (ref) {
      const [a, b] = ref[0].split(':') as [string, string | undefined]
      const pa = parseAddr(a)
      if (!pa) throw new SheetFnError('#REF!')
      if (b) {
        const pb = parseAddr(b)
        if (!pb) throw new SheetFnError('#REF!')
        const rows: string[] = []
        for (let r = Math.min(pa.row, pb.row); r <= Math.max(pa.row, pb.row); r++) {
          const cells: string[] = []
          for (let cc = Math.min(pa.col, pb.col); cc <= Math.max(pa.col, pb.col); cc++) {
            const ad = addr(cc, r)
            deps.add(ad)
            cells.push(ad)
          }
          rows.push(cells.join(', '))
        }
        out += `[${rows.join(', ')}]`
      } else {
        const ad = addr(pa.col, pa.row)
        deps.add(ad)
        out += ad
      }
      i += ref[0].length
      continue
    }
    const word = /^(VERDADERO|FALSO|TRUE|FALSE)\b/i.exec(s.slice(i))
    if (word) {
      out += /^(VERDADERO|TRUE)$/i.test(word[1]!) ? 'true' : 'false'
      i += word[0].length
      continue
    }
    if (/[A-Za-z]/.test(c)) throw new SheetFnError('#NOMBRE?')
    if (c === ';') out += ','
    else if ((c === '<' || c === '>') && s[i + 1] === '=') {
      out += `${c}=`
      i++
    } else if (c === '=') out += '=='
    else if (c === '<' && s[i + 1] === '>') {
      out += '!='
      i++
    } else if (c === '&') throw new SheetFnError('#VALOR!')
    else if (c === '%') out += '/100'
    else out += c
    i++
  }
  return { expr: out, deps: [...deps] }
}

/** Devuelve la fórmula con los nombres de función en inglés (para guardar en .xlsx). */
export function toExcelSyntax(formula: string): string {
  return formula
    .replace(
      /[A-Za-zÁÉÍÓÚáéíóú][A-Za-zÁÉÍÓÚáéíóú0-9.]*(?=\s*\()/g,
      (name) => FN_ALIASES[name.toUpperCase()] ?? name,
    )
    .replace(/;/g, ',')
}

// ---------------------------------------------------------------- hoja

export class Sheet {
  /** Contenido tal como se escribió (número, texto o «=fórmula»). */
  readonly inputs = new Map<string, string>()
  private values = new Map<string, Computed>()
  private readonly math = createSheetMath()
  private cache = new Map<
    string,
    {
      expr: string
      deps: string[]
      code: EvalFunction | null
      err?: string
    }
  >()

  set(address: string, input: string): void {
    const a = address.toUpperCase()
    if (!parseAddr(a)) throw new Error(`Celda no válida: ${address}`)
    const t = input.trim()
    if (t === '') this.inputs.delete(a)
    else this.inputs.set(a, t)
    this.cache.delete(a)
    this.recalc()
  }

  get(address: string): Computed {
    return this.values.get(address.toUpperCase()) ?? null
  }

  input(address: string): string {
    return this.inputs.get(address.toUpperCase()) ?? ''
  }

  isFormula(address: string): boolean {
    return this.input(address).startsWith('=')
  }

  clear(): void {
    this.inputs.clear()
    this.cache.clear()
    this.values.clear()
  }

  /** Rango usado: última columna y fila con contenido (índices 0). */
  usedRange(): { cols: number; rows: number } {
    let cols = 0
    let rows = 0
    for (const a of this.inputs.keys()) {
      const p = parseAddr(a)!
      cols = Math.max(cols, p.col + 1)
      rows = Math.max(rows, p.row + 1)
    }
    return { cols, rows }
  }

  private literal(t: string): CellValue {
    const n = Number(t.replace(/^\+/, ''))
    if (t !== '' && Number.isFinite(n) && /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return n
    if (/^(VERDADERO|TRUE)$/i.test(t)) return true
    if (/^(FALSO|FALSE)$/i.test(t)) return false
    return t.startsWith("'") ? t.slice(1) : t
  }

  /** Recalcula todas las celdas (evaluación perezosa con detección de ciclos). */
  recalc(): void {
    this.values = new Map()
    const visiting = new Set<string>()
    const evalCell = (a: string): Computed => {
      if (this.values.has(a)) return this.values.get(a)!
      const t = this.inputs.get(a)
      if (t === undefined) return null
      if (!t.startsWith('=')) {
        const v = this.literal(t)
        this.values.set(a, v)
        return v
      }
      if (visiting.has(a)) return { error: '#CICLO!' }
      visiting.add(a)
      let result: Computed
      try {
        let c = this.cache.get(a)
        if (!c) {
          try {
            const tr = translateFormula(t.slice(1))
            c = { ...tr, code: this.math.compile(tr.expr || 'NaN') }
          } catch (err) {
            c = {
              expr: '',
              deps: [],
              code: null,
              err: err instanceof SheetFnError ? err.code : '#VALOR!',
            }
          }
          this.cache.set(a, c)
        }
        if (c.err) throw new SheetFnError(c.err)
        const scope = new Map<string, unknown>()
        for (const d of c.deps) {
          const v = evalCell(d)
          if (isError(v)) throw new SheetFnError(v.error === '#CICLO!' ? '#CICLO!' : v.error)
          scope.set(d, v ?? 0)
        }
        const raw = c.code!.evaluate(scope) as unknown
        result = normalize(raw)
      } catch (err) {
        result = {
          error:
            err instanceof SheetFnError
              ? err.code
              : /Undefined/.test(String(err))
                ? '#NOMBRE?'
                : '#VALOR!',
        }
      }
      visiting.delete(a)
      this.values.set(a, result)
      return result
    }
    for (const a of this.inputs.keys()) evalCell(a)
  }

  /** Copia el contenido de una celda a otra ajustando las referencias relativas. */
  copy(from: string, to: string): void {
    const pf = parseAddr(from)!
    const pt = parseAddr(to)!
    const t = this.input(from)
    this.set(to, t.startsWith('=') ? shiftFormula(t, pt.row - pf.row, pt.col - pf.col) : t)
  }

  /** Rellena hacia abajo: copia `from` en las `count` filas siguientes. */
  fillDown(from: string, count: number): void {
    const p = parseAddr(from)!
    for (let k = 1; k <= count; k++) this.copy(from, addr(p.col, p.row + k))
  }

  /** Serie numérica en una columna: inicio, paso y número de valores. */
  fillSeries(start: string, first: number, step: number, count: number): void {
    const p = parseAddr(start)!
    for (let k = 0; k < count; k++)
      this.inputs.set(addr(p.col, p.row + k), String(Number((first + k * step).toPrecision(12))))
    this.cache.clear()
    this.recalc()
  }

  toJSON(): Record<string, string> {
    return Object.fromEntries(this.inputs)
  }

  load(cells: Record<string, string>): void {
    this.clear()
    for (const [a, v] of Object.entries(cells))
      if (parseAddr(a)) this.inputs.set(a.toUpperCase(), v)
    this.recalc()
  }
}

function normalize(v: unknown): Computed {
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return { error: '#NUM!' }
    if (!Number.isFinite(v)) return { error: '#DIV/0!' }
    return v
  }
  if (typeof v === 'boolean' || typeof v === 'string') return v
  if (v === null || v === undefined) return 0
  if (typeof v === 'object' && (v as { isComplex?: boolean }).isComplex) return { error: '#NUM!' }
  return { error: '#VALOR!' }
}

/** Desplaza las referencias relativas de una fórmula (las que no llevan $). */
export function shiftFormula(formula: string, dRow: number, dCol: number): string {
  return formula.replace(
    /(?<![A-Za-z])(\$?)([A-Za-z]{1,2})(\$?)(\d+)(?![A-Za-z0-9(])/g,
    (m, dc: string, col: string, dr: string, row: string, offset: number, whole: string) => {
      // No tocar texto entre comillas.
      const before = whole.slice(0, offset)
      if ((before.match(/"/g) ?? []).length % 2 === 1) return m
      const c = dc ? colToIndex(col) : colToIndex(col) + dCol
      const r = dr ? Number(row) - 1 : Number(row) - 1 + dRow
      if (c < 0 || r < 0) return '#REF!'
      return `${dc}${indexToCol(c)}${dr}${r + 1}`
    },
  )
}

/** Texto para mostrar un valor de celda; `exact` ignora los decimales elegidos en Ajustes. */
export function displayValue(v: Computed, exact = false): string {
  if (v === null) return ''
  if (isError(v)) return v.error
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO'
  if (typeof v === 'number') {
    if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v)
    if (!exact && getDecimals() !== null) return formatNumber(v).text
    const abs = Math.abs(v)
    if (abs !== 0 && (abs >= 1e10 || abs < 1e-6)) return v.toExponential(6).replace(/\.?0+e/, 'e')
    return String(Number(v.toPrecision(10)))
  }
  return v
}
