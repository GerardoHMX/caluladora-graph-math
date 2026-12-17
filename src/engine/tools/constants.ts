/**
 * Constantes físicas y químicas (spec §22). Valores CODATA 2018 (los marcados «exacta» son
 * definiciones del SI desde 2019). También las matemáticas más usadas (π, e, i, φ…).
 */

export interface PhysConstant {
  id: string
  name: string
  /** Símbolo en LaTeX y en texto. */
  latex: string
  symbol: string
  value: number
  unit: string
  exact: boolean
  group:
    'matemática' | 'universal' | 'electromagnética' | 'atómica' | 'fisicoquímica' | 'convencional'
}

export const CONSTANTS: PhysConstant[] = [
  {
    id: 'phi',
    name: 'Número áureo o proporción áurea',
    latex: '\\varphi',
    symbol: 'φ',
    value: (1 + Math.sqrt(5)) / 2,
    unit: '',
    exact: false,
    group: 'matemática',
  },
  {
    id: 'gamma',
    name: 'Constante de Euler–Mascheroni',
    latex: '\\gamma',
    symbol: 'γ',
    value: 0.5772156649015329,
    unit: '',
    exact: false,
    group: 'matemática',
  },
  {
    id: 'c',
    name: 'Velocidad de la luz en el vacío',
    latex: 'c',
    symbol: 'c',
    value: 299792458,
    unit: 'm/s',
    exact: true,
    group: 'universal',
  },
  {
    id: 'G',
    name: 'Constante de gravitación universal',
    latex: 'G',
    symbol: 'G',
    value: 6.6743e-11,
    unit: 'N·m²/kg²',
    exact: false,
    group: 'universal',
  },
  {
    id: 'h',
    name: 'Constante de Planck',
    latex: 'h',
    symbol: 'h',
    value: 6.62607015e-34,
    unit: 'J·s',
    exact: true,
    group: 'universal',
  },
  {
    id: 'hbar',
    name: 'Constante de Planck reducida',
    latex: '\\hbar',
    symbol: 'ħ',
    value: 1.054571817e-34,
    unit: 'J·s',
    exact: false,
    group: 'universal',
  },
  {
    id: 'e',
    name: 'Carga elemental',
    latex: 'e',
    symbol: 'e',
    value: 1.602176634e-19,
    unit: 'C',
    exact: true,
    group: 'electromagnética',
  },
  {
    id: 'eps0',
    name: 'Permitividad del vacío',
    latex: '\\varepsilon_{0}',
    symbol: 'ε₀',
    value: 8.8541878128e-12,
    unit: 'F/m',
    exact: false,
    group: 'electromagnética',
  },
  {
    id: 'mu0',
    name: 'Permeabilidad del vacío',
    latex: '\\mu_{0}',
    symbol: 'μ₀',
    value: 1.25663706212e-6,
    unit: 'N/A²',
    exact: false,
    group: 'electromagnética',
  },
  {
    id: 'ke',
    name: 'Constante de Coulomb',
    latex: 'k_{e}',
    symbol: 'kₑ',
    value: 8.9875517923e9,
    unit: 'N·m²/C²',
    exact: false,
    group: 'electromagnética',
  },
  {
    id: 'me',
    name: 'Masa del electrón',
    latex: 'm_{e}',
    symbol: 'mₑ',
    value: 9.1093837015e-31,
    unit: 'kg',
    exact: false,
    group: 'atómica',
  },
  {
    id: 'mp',
    name: 'Masa del protón',
    latex: 'm_{p}',
    symbol: 'mₚ',
    value: 1.67262192369e-27,
    unit: 'kg',
    exact: false,
    group: 'atómica',
  },
  {
    id: 'mn',
    name: 'Masa del neutrón',
    latex: 'm_{n}',
    symbol: 'mₙ',
    value: 1.67492749804e-27,
    unit: 'kg',
    exact: false,
    group: 'atómica',
  },
  {
    id: 'u',
    name: 'Unidad de masa atómica',
    latex: 'u',
    symbol: 'u',
    value: 1.6605390666e-27,
    unit: 'kg',
    exact: false,
    group: 'atómica',
  },
  {
    id: 'a0',
    name: 'Radio de Bohr',
    latex: 'a_{0}',
    symbol: 'a₀',
    value: 5.29177210903e-11,
    unit: 'm',
    exact: false,
    group: 'atómica',
  },
  {
    id: 'Rinf',
    name: 'Constante de Rydberg',
    latex: 'R_{\\infty}',
    symbol: 'R∞',
    value: 10973731.56816,
    unit: '1/m',
    exact: false,
    group: 'atómica',
  },
  {
    id: 'NA',
    name: 'Número de Avogadro',
    latex: 'N_{A}',
    symbol: 'Nₐ',
    value: 6.02214076e23,
    unit: '1/mol',
    exact: true,
    group: 'fisicoquímica',
  },
  {
    id: 'kB',
    name: 'Constante de Boltzmann',
    latex: 'k_{B}',
    symbol: 'k_B',
    value: 1.380649e-23,
    unit: 'J/K',
    exact: true,
    group: 'fisicoquímica',
  },
  {
    id: 'R',
    name: 'Constante de los gases ideales',
    latex: 'R',
    symbol: 'R',
    value: 8.314462618,
    unit: 'J/(mol·K)',
    exact: true,
    group: 'fisicoquímica',
  },
  {
    id: 'F',
    name: 'Constante de Faraday',
    latex: 'F',
    symbol: 'F',
    value: 96485.33212,
    unit: 'C/mol',
    exact: true,
    group: 'fisicoquímica',
  },
  {
    id: 'sigma',
    name: 'Constante de Stefan–Boltzmann',
    latex: '\\sigma',
    symbol: 'σ',
    value: 5.670374419e-8,
    unit: 'W/(m²·K⁴)',
    exact: true,
    group: 'fisicoquímica',
  },
  {
    id: 'Vm',
    name: 'Volumen molar (0 °C, 1 atm)',
    latex: 'V_{m}',
    symbol: 'Vₘ',
    value: 22.41396954e-3,
    unit: 'm³/mol',
    exact: true,
    group: 'fisicoquímica',
  },
  {
    id: 'g',
    name: 'Aceleración de la gravedad estándar',
    latex: 'g_{n}',
    symbol: 'gₙ',
    value: 9.80665,
    unit: 'm/s²',
    exact: true,
    group: 'convencional',
  },
  {
    id: 'atm',
    name: 'Atmósfera estándar',
    latex: '\\mathrm{atm}',
    symbol: 'atm',
    value: 101325,
    unit: 'Pa',
    exact: true,
    group: 'convencional',
  },
]

/**
 * Constantes matemáticas que la calculadora ya conoce: su símbolo se inserta tal cual, y así
 * conserva los resultados exactos (sen π = 0).
 */
export interface MathConstant {
  id: string
  name: string
  /** LaTeX para mostrar e insertar. */
  latex: string
  symbol: string
  /** null: no es un número real (la unidad imaginaria). */
  value: number | null
}

export const MATH_CONSTANTS: MathConstant[] = [
  { id: 'pi', name: 'Número pi', latex: '\\pi', symbol: 'π', value: Math.PI },
  {
    id: 'euler',
    name: 'Número de Euler o constante de Napier',
    latex: 'e',
    symbol: 'e',
    value: Math.E,
  },
  { id: 'i', name: 'Unidad imaginaria', latex: 'i', symbol: 'i', value: null },
  {
    id: 'sqrt2',
    name: 'Raíz de 2 o constante de Pitágoras',
    latex: '\\sqrt{2}',
    symbol: '√2',
    value: Math.SQRT2,
  },
]

// ---------------------------------------------------------------------------
// Uso por símbolo. Cada constante tiene un comando LaTeX propio (\ctec, \ctemuzero…) y un
// nombre interno (cte_c, cte_mu0…), así no se confunde con las variables (F, A…) ni con el
// número e, aunque en pantalla se vea su símbolo habitual.
// ---------------------------------------------------------------------------

export const CONST_PREFIX = 'cte_'

/** Comando LaTeX (sin barra) de una constante; los comandos solo admiten letras. */
export function constCommand(c: PhysConstant): string {
  return `cte${c.id.replace(/0/g, 'zero')}`
}

const BY_COMMAND = new Map(CONSTANTS.map((c) => [constCommand(c), c]))
const BY_NAME = new Map(CONSTANTS.map((c) => [CONST_PREFIX + c.id, c]))

/** Nombre interno de un comando (\ctec → cte_c), o undefined si no es una constante. */
export function constNameOfCommand(cmd: string): string | undefined {
  const c = BY_COMMAND.get(cmd)
  return c && CONST_PREFIX + c.id
}

export function constByName(name: string): PhysConstant | undefined {
  return BY_NAME.get(name)
}

/** Cambia los comandos propios por el símbolo en LaTeX estándar (para mostrar y exportar). */
export function expandConstants(latex: string): string {
  return latex.replace(
    /(\\[A-Za-z]+)?\\(cte[A-Za-z]+)/g,
    (all: string, before: string | undefined, cmd: string) => {
      const c = BY_COMMAND.get(cmd)
      if (!c) return all
      // Los espacios evitan que un comando se una a la letra siguiente («\cdot» + «c», «\hbar» + «c»).
      const head = before ? `${expandConstants(before)} ` : ''
      return head + (/\\[A-Za-z]+$/.test(c.latex) ? `${c.latex} ` : c.latex)
    },
  )
}
