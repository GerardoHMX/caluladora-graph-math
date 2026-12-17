/**
 * Modelo del cuaderno de trabajo (D2). Se guarda como JSON en archivos .calcnb
 * y se comparte entre la interfaz (renderer) y la exportación (proceso principal).
 */

export const NOTEBOOK_FORMAT = 'calcnb'
export const NOTEBOOK_VERSION = 1

export type AngleMode = 'deg' | 'rad'
/** Todo se entrega en A4 (el campo se conserva en el archivo para las versiones anteriores). */
export type PageSize = 'A4'

export interface HeadingBlock {
  id: string
  type: 'heading'
  text: string
}

export interface NoteBlock {
  id: string
  type: 'note'
  text: string
}

export interface CalcBlock {
  id: string
  type: 'calc'
  /** LaTeX de la entrada, tal como se escribió. */
  latex: string
  /** Expresión math.js equivalente (para Word/Excel). */
  expr: string
  /** Resultado mostrado (LaTeX y texto). */
  resultLatex: string
  resultText: string
  /** Valor numérico del resultado, si es un número real. */
  resultValue: number | null
  angle: AngleMode
}

export interface PlotFunction {
  latex: string
  expr: string
  color: string
  label: string
}

export interface PlotWindow {
  xmin: number
  xmax: number
  ymin: number
  ymax: number
}

export interface ResultLine {
  /** Descripción («Intersección», «Raíz», «Máximo»…). */
  label: string
  /** Texto del resultado («(3, 5)»). */
  text: string
}

export interface GraphBlock {
  id: string
  type: 'graph'
  title: string
  functions: PlotFunction[]
  window: PlotWindow
  /** SVG autocontenido de la gráfica. */
  svg: string
  /** PNG en alta resolución (data URL) para Word/Excel/portapapeles. */
  png: string
  width: number
  height: number
  results: ResultLine[]
  /** Valores de los parámetros (deslizadores) usados en las funciones. */
  params?: Record<string, number>
  angle: AngleMode
}

export interface TableColumn {
  header: string
  /** Expresión math.js en función de x (null para la columna x). */
  expr: string | null
}

export interface TableBlock {
  id: string
  type: 'table'
  title: string
  columns: TableColumn[]
  /** Filas de valores (NaN = no definido). */
  rows: number[][]
  angle: AngleMode
}

export interface MathLine {
  latex: string
  text: string
}

/** Resultado de un problema de álgebra (ecuación, sistema, inecuación, solver, matrices, base N). */
export interface SolutionBlock {
  id: string
  type: 'solution'
  title: string
  /** Planteamiento (ecuaciones del problema). */
  problem: MathLine[]
  /** Resultado. */
  lines: MathLine[]
  /** Nota aclaratoria (p. ej. «búsqueda numérica en [−100, 100]»). */
  note?: string
  /** Pasos de la reducción por filas, si los hay. */
  steps?: Array<{ op: string; latex: string }>
  angle: AngleMode
}

/** Instantánea de la hoja de cálculo (celdas con fórmulas y valores calculados). */
export interface SheetBlock {
  id: string
  type: 'sheet'
  title: string
  /** Contenido de cada celda tal como se escribió («=A2*B2^2/2», «Masa», «2»). */
  cells: Record<string, string>
  /** Valor calculado de cada celda (número, texto, booleano o código de error «#DIV/0!»). */
  values: Record<string, number | string | boolean>
  /** Rango usado: columnas y filas. */
  cols: number
  rows: number
}

export type Block =
  HeadingBlock | NoteBlock | CalcBlock | GraphBlock | TableBlock | SolutionBlock | SheetBlock

export interface NotebookMeta {
  title: string
  author: string
  /** Fecha ISO (AAAA-MM-DD). */
  date: string
  pageSize: PageSize
  /** Empresa, escuela o departamento (encabezado del reporte). */
  organization?: string
  /** Logo como data URL (PNG/JPEG). */
  logo?: string
}

export interface Notebook {
  format: typeof NOTEBOOK_FORMAT
  version: number
  meta: NotebookMeta
  blocks: Block[]
  /** Variables de la calculadora (solo números) para recalcular al abrir. */
  variables: Record<string, number>
  /** Hoja de cálculo de trabajo (celda → contenido). */
  sheet?: Record<string, string>
  /** Construcción de geometría en el plano (objetos con sus dependencias). */
  geometry?: Array<{ def: Record<string, unknown> & { id: string; kind: string }; label: string }>
}

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
}

export function emptyNotebook(): Notebook {
  return {
    format: NOTEBOOK_FORMAT,
    version: NOTEBOOK_VERSION,
    meta: {
      title: 'Cuaderno sin título',
      author: '',
      date: new Date().toISOString().slice(0, 10),
      pageSize: 'A4',
    },
    blocks: [],
    variables: {},
  }
}

/** Valida y normaliza un cuaderno leído de disco. Lanza Error con mensaje en español. */
export function parseNotebook(json: string): Notebook {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    throw new Error('El archivo no es un cuaderno válido (JSON dañado)')
  }
  const nb = data as Partial<Notebook>
  if (nb.format !== NOTEBOOK_FORMAT)
    throw new Error('El archivo no es un cuaderno de la calculadora')
  if (typeof nb.version !== 'number' || nb.version > NOTEBOOK_VERSION) {
    throw new Error('El cuaderno se creó con una versión más nueva de la aplicación')
  }
  if (!Array.isArray(nb.blocks) || typeof nb.meta !== 'object' || nb.meta === null) {
    throw new Error('El cuaderno está incompleto')
  }
  const valid = new Set(['heading', 'note', 'calc', 'graph', 'table', 'solution', 'sheet'])
  const blocks = nb.blocks.filter(
    (b): b is Block => typeof b === 'object' && b !== null && valid.has((b as Block).type),
  )
  const base = emptyNotebook()
  return {
    ...base,
    meta: { ...base.meta, ...nb.meta, pageSize: 'A4' },
    blocks,
    variables: typeof nb.variables === 'object' && nb.variables !== null ? nb.variables : {},
    sheet: typeof nb.sheet === 'object' && nb.sheet !== null ? nb.sheet : undefined,
    geometry: Array.isArray(nb.geometry) ? nb.geometry : undefined,
  }
}

export function serializeNotebook(nb: Notebook): string {
  return JSON.stringify(nb, null, 1)
}
