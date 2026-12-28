/**
 * Teclado en pantalla (D11): capas SHIFT y ALPHA de un solo uso, pestañas por aplicación.
 * Escribe en el editor de fórmulas (math-field) que tenga el foco.
 */
import type { MathfieldElement } from 'mathlive'
import { CONSTANTS, constCommand, toCommaLatex } from '@engine/index'
import { confirmLoss, h, tex } from './dom'
import { openGuide, tourViews } from './guide-ui'
import { BASIC_EXAMPLES, FRACTION_KEY, KEYPAD_EXAMPLES } from './guides'
import { state } from './state'

type Action =
  | { insert: string }
  | { command: string }
  | { special: 'exe' | 'ac' | 'del' | 'left' | 'right' | 'sd' | 'shift' | 'alpha' }

interface KeyDef {
  /** Etiqueta principal (LaTeX si empieza con «$», si no texto). */
  label: string
  action: Action
  shift?: { label: string; action: Action }
  alpha?: { label: string; action: Action }
  cls?: string
  span?: number
}

const ins = (latex: string): Action => ({ insert: latex })
const sp = (s: 'exe' | 'ac' | 'del' | 'left' | 'right' | 'sd' | 'shift' | 'alpha'): Action => ({
  special: s,
})
const letter = (l: string) => ({ label: l, action: ins(l) })
const fn = (name: string) => `\\operatorname{${name}}\\left(#0\\right)`

/** Cambia el último resultado entre fracción y decimal; siempre visible, junto a EXE. */
const FRAC_DEC: KeyDef = { label: 'S⇔D', action: sp('sd'), cls: 'k-sd' }

const CALC_KEYS: KeyDef[] = [
  { label: 'SHIFT', action: sp('shift'), cls: 'k-shift' },
  { label: 'ALPHA', action: sp('alpha'), cls: 'k-alpha' },
  { label: '◀', action: sp('left'), cls: 'k-nav' },
  { label: '▶', action: sp('right'), cls: 'k-nav' },
  { label: 'DEL', action: sp('del'), cls: 'k-del' },
  { label: 'AC', action: sp('ac'), cls: 'k-del' },

  {
    label: '$\\frac{\\blacksquare }{\\square }',
    action: ins('\\frac{#@}{#?}'),
    shift: { label: 'S⇔D', action: sp('sd') },
    alpha: letter('A'),
  },
  {
    label: '$\\sqrt{\\square }',
    action: ins('\\sqrt{#0}'),
    shift: { label: '$\\sqrt[n]{\\square }', action: ins('\\sqrt[#?]{#0}') },
    alpha: letter('B'),
  },
  {
    label: '$x^2',
    action: ins('#@^{2}'),
    shift: { label: '$x^3', action: ins('#@^{3}') },
    alpha: letter('C'),
  },
  {
    label: '$x^{\\square }',
    action: ins('#@^{#?}'),
    shift: { label: '$10^{\\square }', action: ins('10^{#?}') },
    alpha: letter('D'),
  },
  {
    label: 'log',
    action: ins('\\log\\left(#0\\right)'),
    shift: { label: '$\\log_{\\square }', action: ins('\\log_{#?}\\left(#0\\right)') },
    alpha: letter('E'),
  },
  {
    label: 'ln',
    action: ins('\\ln\\left(#0\\right)'),
    shift: { label: '$e^{\\square }', action: ins('e^{#?}') },
    alpha: letter('F'),
  },

  {
    label: '(−)',
    action: ins('-'),
    shift: { label: '|□|', action: ins('\\left|#0\\right|') },
    alpha: letter('M'),
  },
  {
    label: 'sen',
    action: ins(fn('sen')),
    shift: { label: '$\\text{sen}^{-1}', action: ins('\\operatorname{sen}^{-1}\\left(#0\\right)') },
    alpha: letter('a'),
  },
  {
    label: 'cos',
    action: ins('\\cos\\left(#0\\right)'),
    shift: { label: '$\\cos^{-1}', action: ins('\\cos^{-1}\\left(#0\\right)') },
    alpha: letter('b'),
  },
  {
    label: 'tan',
    action: ins('\\tan\\left(#0\\right)'),
    shift: { label: '$\\tan^{-1}', action: ins('\\tan^{-1}\\left(#0\\right)') },
    alpha: letter('c'),
  },
  {
    label: '$\\pi',
    action: ins('\\pi'),
    shift: { label: '$e', action: ins('e') },
    alpha: letter('X'),
  },
  {
    label: '°',
    action: ins('^{\\circ}'),
    shift: { label: 'FACT', action: ins(fn('factorizar')) },
    alpha: letter('Y'),
  },

  { label: '$x', action: ins('x'), shift: { label: '$\\theta', action: ins('\\theta') } },
  {
    label: '(',
    action: ins('\\left(#0\\right)'),
    shift: { label: 'mcd', action: ins('\\operatorname{mcd}\\left(#0,#?\\right)') },
  },
  {
    label: ')',
    action: { command: 'moveAfterParent' },
    shift: { label: 'mcm', action: ins('\\operatorname{mcm}\\left(#0,#?\\right)') },
  },
  { label: ',', action: ins(',') },
  { label: '→', action: ins('\\to '), shift: { label: 'STO', action: ins('\\to ') } },
  { label: '$x!', action: ins('#@!'), shift: { label: '%', action: ins('\\%') } },

  { label: '7', action: ins('7'), cls: 'k-num' },
  { label: '8', action: ins('8'), cls: 'k-num' },
  { label: '9', action: ins('9'), cls: 'k-num' },
  { label: '×', action: ins('\\times '), cls: 'k-op' },
  { label: '÷', action: ins('\\div '), cls: 'k-op' },
  {
    label: 'nCr',
    action: ins(fn('nCr').replace('#0', '#0,#?')),
    shift: { label: 'nPr', action: ins(fn('nPr').replace('#0', '#0,#?')) },
  },

  { label: '4', action: ins('4'), cls: 'k-num' },
  { label: '5', action: ins('5'), cls: 'k-num' },
  { label: '6', action: ins('6'), cls: 'k-num' },
  { label: '+', action: ins('+'), cls: 'k-op' },
  { label: '−', action: ins('-'), cls: 'k-op' },
  { label: 'Ans', action: ins('\\mathrm{Ans}') },

  { label: '1', action: ins('1'), cls: 'k-num' },
  { label: '2', action: ins('2'), cls: 'k-num' },
  { label: '3', action: ins('3'), cls: 'k-num' },
  { label: '0', action: ins('0'), cls: 'k-num' },
  { label: '.', action: ins('.'), cls: 'k-num' },
  { label: '×10ˣ', action: ins('\\times10^{#?}') },

  FRAC_DEC,
  { label: 'EXE', action: sp('exe'), cls: 'k-exe', span: 5 },
]

const FUNC_KEYS: KeyDef[] = [
  { label: 'SHIFT', action: sp('shift'), cls: 'k-shift' },
  { label: 'ALPHA', action: sp('alpha'), cls: 'k-alpha' },
  { label: '◀', action: sp('left'), cls: 'k-nav' },
  { label: '▶', action: sp('right'), cls: 'k-nav' },
  { label: 'DEL', action: sp('del'), cls: 'k-del' },
  { label: 'AC', action: sp('ac'), cls: 'k-del' },

  { label: '$\\int_a^b', action: ins('\\int_{#?}^{#?}#?\\,\\mathrm{d}x') },
  {
    label: '$\\frac{d}{dx}',
    action: ins('\\frac{\\mathrm{d}}{\\mathrm{d}x}\\left(#?\\right)\\Bigr|_{x=#?}'),
    shift: {
      label: '$\\frac{d^2}{dx^2}',
      action: ins('\\frac{\\mathrm{d}^2}{\\mathrm{d}x^2}\\left(#?\\right)\\Bigr|_{x=#?}'),
    },
  },
  {
    label: '$\\Sigma',
    action: ins('\\sum_{i=#?}^{#?}#?'),
    shift: { label: '$\\Pi', action: ins('\\prod_{i=#?}^{#?}#?') },
  },
  { label: '$x', action: ins('x') },
  { label: '$\\theta', action: ins('\\theta') },
  { label: '$t', action: ins('t') },

  {
    label: 'senh',
    action: ins(fn('senh')),
    shift: {
      label: '$\\text{senh}^{-1}',
      action: ins('\\operatorname{senh}^{-1}\\left(#0\\right)'),
    },
  },
  {
    label: 'cosh',
    action: ins('\\cosh\\left(#0\\right)'),
    shift: { label: '$\\cosh^{-1}', action: ins('\\cosh^{-1}\\left(#0\\right)') },
  },
  {
    label: 'tanh',
    action: ins('\\tanh\\left(#0\\right)'),
    shift: { label: '$\\tanh^{-1}', action: ins('\\tanh^{-1}\\left(#0\\right)') },
  },
  { label: '|□|', action: ins('\\left|#0\\right|') },
  { label: '⌊□⌋', action: ins('\\left\\lfloor#0\\right\\rfloor') },
  { label: '$i', action: ins('i') },

  { label: '$a', action: ins('a') },
  { label: '$b', action: ins('b') },
  { label: '$c', action: ins('c') },
  { label: '$n', action: ins('n') },
  { label: '$k', action: ins('k') },
  { label: '=', action: ins('=') },

  FRAC_DEC,
  { label: 'EXE', action: sp('exe'), cls: 'k-exe', span: 5 },
]

const NAV: KeyDef[] = [
  { label: 'SHIFT', action: sp('shift'), cls: 'k-shift' },
  { label: 'ALPHA', action: sp('alpha'), cls: 'k-alpha' },
  { label: '◀', action: sp('left'), cls: 'k-nav' },
  { label: '▶', action: sp('right'), cls: 'k-nav' },
  { label: 'DEL', action: sp('del'), cls: 'k-del' },
  { label: 'AC', action: sp('ac'), cls: 'k-del' },
]

const mat = (name: string): KeyDef => ({ label: name, action: ins(`\\mathrm{${name}}`) })

const MATRIX_KEYS: KeyDef[] = [
  ...NAV,
  { label: '2×2', action: ins('\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}') },
  { label: '3×3', action: ins('\\begin{pmatrix}#?&#?&#?\\\\#?&#?&#?\\\\#?&#?&#?\\end{pmatrix}') },
  { label: '+ fila', action: { command: 'addRowAfter' } },
  { label: '+ col', action: { command: 'addColumnAfter' } },
  { label: '$[a,b]', action: ins('\\left[#?,#?\\right]') },
  { label: '$[a,b,c]', action: ins('\\left[#?,#?,#?\\right]') },

  mat('MatA'),
  mat('MatB'),
  mat('MatC'),
  mat('MatD'),
  mat('MatE'),
  mat('MatF'),

  { label: 'det', action: ins('\\det\\left(#0\\right)') },
  { label: '$A^{-1}', action: ins('#@^{-1}') },
  { label: '$A^{T}', action: ins('#@^{T}') },
  { label: 'Escal.', action: ins('\\operatorname{escalonada}\\left(#0\\right)') },
  { label: '×', action: ins('\\times '), cls: 'k-op' },
  { label: ',', action: ins(',') },

  { label: 'u·v', action: ins('\\operatorname{dot}\\left(#0,#?\\right)') },
  { label: 'u×v', action: ins('\\operatorname{cruz}\\left(#0,#?\\right)') },
  { label: '|v|', action: ins('\\operatorname{norma}\\left(#0\\right)') },
  { label: 'ángulo', action: ins('\\operatorname{angulo}\\left(#0,#?\\right)') },
  { label: 'unit.', action: ins('\\operatorname{unitario}\\left(#0\\right)') },
  { label: '→', action: ins('\\to ') },

  FRAC_DEC,
  { label: 'EXE', action: sp('exe'), cls: 'k-exe', span: 5 },
]

const COMPLEX_KEYS: KeyDef[] = [
  ...NAV,
  { label: '$i', action: ins('i') },
  { label: '$\\angle', action: ins('\\angle ') },
  { label: 'r∠θ', action: sp('sd') }, // forma binómica ↔ polar
  { label: '|z|', action: ins('\\left|#0\\right|') },
  { label: 'arg', action: ins('\\arg\\left(#0\\right)') },
  { label: '$\\bar{z}', action: ins('\\operatorname{conj}\\left(#0\\right)') },

  { label: 'Re', action: ins('\\operatorname{Re}\\left(#0\\right)') },
  { label: 'Im', action: ins('\\operatorname{Im}\\left(#0\\right)') },
  { label: '$\\sqrt{\\square}', action: ins('\\sqrt{#0}') },
  { label: '$x^{\\square}', action: ins('#@^{#?}') },
  { label: '(', action: ins('\\left(#0\\right)') },
  { label: '→', action: ins('\\to ') },

  { label: '7', action: ins('7'), cls: 'k-num' },
  { label: '8', action: ins('8'), cls: 'k-num' },
  { label: '9', action: ins('9'), cls: 'k-num' },
  { label: '×', action: ins('\\times '), cls: 'k-op' },
  { label: '÷', action: ins('\\div '), cls: 'k-op' },
  { label: '°', action: ins('^{\\circ}') },

  { label: '4', action: ins('4'), cls: 'k-num' },
  { label: '5', action: ins('5'), cls: 'k-num' },
  { label: '6', action: ins('6'), cls: 'k-num' },
  { label: '+', action: ins('+'), cls: 'k-op' },
  { label: '−', action: ins('-'), cls: 'k-op' },
  { label: 'Ans', action: ins('\\mathrm{Ans}') },

  { label: '1', action: ins('1'), cls: 'k-num' },
  { label: '2', action: ins('2'), cls: 'k-num' },
  { label: '3', action: ins('3'), cls: 'k-num' },
  { label: '0', action: ins('0'), cls: 'k-num' },
  { label: '.', action: ins('.'), cls: 'k-num' },
  { label: '$\\pi', action: ins('\\pi') },

  FRAC_DEC,
  { label: 'EXE', action: sp('exe'), cls: 'k-exe', span: 5 },
]

const fn2 = (name: string, args: number) =>
  ins(
    `\\operatorname{${name}}\\left(${['#0', ...Array<string>(args - 1).fill('#?')].join(',')}\\right)`,
  )

const STATS_KEYS: KeyDef[] = [
  ...NAV,
  { label: 'media', action: fn2('media', 1) },
  { label: 'mediana', action: fn2('mediana', 1) },
  { label: 'desv', action: fn2('desv', 1) },
  { label: 'var', action: fn2('varianza', 1) },
  { label: 'Σ lista', action: fn2('suma', 1) },
  { label: '[a,b,…]', action: ins('\\left[#?\\right]') },

  { label: 'normcd', action: fn2('normcd', 4) },
  { label: 'normpdf', action: fn2('normpdf', 3) },
  { label: 'invnorm', action: fn2('invnorm', 3) },
  { label: 'binompdf', action: fn2('binompdf', 3) },
  { label: 'binomcd', action: fn2('binomcd', 3) },
  { label: 'nCr', action: ins('\\operatorname{nCr}\\left(#0,#?\\right)') },

  { label: 'poisspdf', action: fn2('poissonpdf', 2) },
  { label: 'poisscd', action: fn2('poissoncd', 2) },
  { label: 'tcd', action: fn2('tcd', 3) },
  { label: 'invt', action: fn2('invt', 2) },
  { label: 'χ²cd', action: fn2('chicd', 3) },
  { label: 'Fcd', action: fn2('fcd', 4) },

  { label: '7', action: ins('7'), cls: 'k-num' },
  { label: '8', action: ins('8'), cls: 'k-num' },
  { label: '9', action: ins('9'), cls: 'k-num' },
  { label: ',', action: ins(',') },
  { label: '.', action: ins('.'), cls: 'k-num' },
  { label: '(−)', action: ins('-') },

  { label: '4', action: ins('4'), cls: 'k-num' },
  { label: '5', action: ins('5'), cls: 'k-num' },
  { label: '6', action: ins('6'), cls: 'k-num' },
  { label: '1', action: ins('1'), cls: 'k-num' },
  { label: '2', action: ins('2'), cls: 'k-num' },
  { label: '3', action: ins('3'), cls: 'k-num' },

  { label: '0', action: ins('0'), cls: 'k-num' },
  FRAC_DEC,
  { label: 'EXE', action: sp('exe'), cls: 'k-exe', span: 4 },
]

/** Teclado de primaria: solo lo de una calculadora simple, en cuatro columnas. */
const BASIC_KEYS: KeyDef[] = [
  { label: 'AC', action: sp('ac'), cls: 'k-del' },
  { label: 'DEL', action: sp('del'), cls: 'k-del' },
  { label: '◀', action: sp('left'), cls: 'k-nav' },
  { label: '▶', action: sp('right'), cls: 'k-nav' },

  { label: FRACTION_KEY, action: ins('\\frac{#@}{#?}') },
  { label: '(', action: ins('\\left(#0\\right)') },
  { label: ')', action: { command: 'moveAfterParent' } },
  { label: '%', action: ins('\\%') },

  { label: '7', action: ins('7'), cls: 'k-num' },
  { label: '8', action: ins('8'), cls: 'k-num' },
  { label: '9', action: ins('9'), cls: 'k-num' },
  { label: '÷', action: ins('\\div '), cls: 'k-op' },

  { label: '4', action: ins('4'), cls: 'k-num' },
  { label: '5', action: ins('5'), cls: 'k-num' },
  { label: '6', action: ins('6'), cls: 'k-num' },
  { label: '×', action: ins('\\times '), cls: 'k-op' },

  { label: '1', action: ins('1'), cls: 'k-num' },
  { label: '2', action: ins('2'), cls: 'k-num' },
  { label: '3', action: ins('3'), cls: 'k-num' },
  { label: '−', action: ins('-'), cls: 'k-op' },

  { label: '0', action: ins('0'), cls: 'k-num' },
  { label: '.', action: ins('.'), cls: 'k-num' },
  { label: '½⇔0.5', action: sp('sd'), cls: 'k-sd' },
  { label: '+', action: ins('+'), cls: 'k-op' },

  { label: '=', action: sp('exe'), cls: 'k-exe', span: 4 },
]

type TabId = 'calc' | 'func' | 'mat' | 'cplx' | 'stat'
const TABS: Array<[TabId, string, KeyDef[]]> = [
  ['calc', 'Cálculo', CALC_KEYS],
  ['func', 'f(x)', FUNC_KEYS],
  ['mat', 'Matriz', MATRIX_KEYS],
  ['cplx', 'ℂ', COMPLEX_KEYS],
  ['stat', 'Estad.', STATS_KEYS],
]

/** Nombres legibles de las teclas cuya etiqueta es una fórmula (para las demostraciones). */
const KEY_NAMES: Record<string, string> = {
  [FRACTION_KEY]: 'fracción',
  '$\\text{sen}^{-1}': 'sen⁻¹',
}

/** Etiqueta de una tecla con coma decimal: «.» → «,» y el separador «,» → «;». */
function shownLabel(s: string): string {
  if (!state.comma) return s
  if (s === '.') return ','
  return s.startsWith('$') ? toCommaLatex(s) : s.replace(/,/g, ';').replace('0.5', '0,5')
}

export class Keypad {
  readonly el: HTMLElement
  private shift = false
  private alpha = false
  private tab: TabId = 'calc'
  /** Teclado de primaria a la vista (elegido y en la sección Cálculo). */
  private basic = false
  private active: MathfieldElement | null = null
  private grid!: HTMLElement
  private tabs!: HTMLElement
  /** Aviso de que SHIFT o ALPHA esperan la siguiente tecla; vacío si no están activas. */
  private readonly modeText = h('span', { class: 'mode-text', role: 'status' })
  /** Teclas pulsadas hasta ahora en una demostración. */
  private readonly demoText = h('span', { class: 'demo-text', role: 'status' })
  /** Cambia al empezar otra demostración o al pulsar una tecla: la anterior se detiene. */
  private demoRun = 0

  constructor(
    private readonly handlers: {
      exe: (mf: MathfieldElement) => void
      sd: () => void
      /** Muestra la calculadora y devuelve su entrada (para las demostraciones). */
      calculator: () => MathfieldElement
      /** Cambia entre el teclado científico y el de primaria. */
      setBasic: (on: boolean) => void
      /** Esta sección admite el teclado de primaria (solo Cálculo). */
      hasBasic: () => boolean
    },
  ) {
    this.el = h('aside', { class: 'keypad', 'aria-label': 'Teclado de la calculadora' })
    // Recordar el último editor con foco.
    document.addEventListener('focusin', (e) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'MATH-FIELD') this.active = t as MathfieldElement
    })
    this.render()
    tourViews.keypad = () => this.showTab('calc')
    // El ancho cambia con el tamaño elegido (pequeño, normal, grande) o al mostrar el teclado.
    let lastWidth = 0
    new ResizeObserver(([entry]) => {
      const w = Math.round(entry?.contentRect.width ?? 0)
      if (w && w !== lastWidth) {
        lastWidth = w
        this.fitLabels()
      }
    }).observe(this.el)
  }

  setBasic(on: boolean): void {
    if (on === this.basic) return
    this.basic = on
    this.demoRun++
    this.demoText.textContent = ''
    this.shift = this.alpha = false
    this.render()
  }

  private get keys(): KeyDef[] {
    return this.basic ? BASIC_KEYS : TABS.find(([id]) => id === this.tab)![2]
  }

  setActive(mf: MathfieldElement): void {
    this.active = mf
  }

  /** Vuelve a dibujar al cambiar de sección (el botón «Primaria» solo está en Cálculo). */
  refresh(): void {
    this.render()
  }

  private render(): void {
    this.tabs = h(
      'div',
      { class: 'keypad-tabs', role: 'tablist' },
      ...TABS.map(([id, label]) => this.tabButton(id, label)),
    )
    this.grid = h('div', { class: 'keypad-grid' })
    this.el.classList.toggle('basic', this.basic)
    const parts = [
      h(
        'div',
        { class: 'keypad-status' },
        this.handlers.hasBasic()
          ? h(
              'button',
              {
                class: 'chip kind-btn',
                title: this.basic
                  ? 'Volver al teclado con todas las funciones'
                  : 'Teclado simple para estudiantes de primaria',
                onclick: () => this.handlers.setBasic(!this.basic),
              },
              this.basic ? 'Científica' : 'Primaria',
            )
          : null,
        this.modeText,
        this.demoText,
        h('button', { class: 'chip', onclick: () => this.help() }, '¿Cómo se usa?'),
      ),
      this.basic ? null : this.tabs,
      this.grid,
    ]
    this.el.replaceChildren(...parts.filter((p) => p !== null))
    this.renderKeys()
  }

  /** Muestra si SHIFT o ALPHA están activas: en la propia tecla y con un aviso de qué sigue. */
  private showMode(): void {
    this.el.classList.toggle('shift-on', this.shift)
    this.el.classList.toggle('alpha-on', this.alpha)
    this.modeText.textContent = this.shift
      ? 'SHIFT: elige lo naranja'
      : this.alpha
        ? 'ALPHA: elige una letra roja'
        : ''
    for (const [cls, on] of [
      ['k-shift', this.shift],
      ['k-alpha', this.alpha],
    ] as const)
      this.grid.querySelector(`.${cls}`)?.setAttribute('aria-pressed', String(on))
  }

  private showTab(id: TabId): void {
    this.tab = id
    this.render()
  }

  help(): void {
    openGuide(
      this.basic ? 'basic' : 'keypad',
      (this.basic ? BASIC_EXAMPLES : KEYPAD_EXAMPLES).map((ex) => ({
        title: ex.title,
        hint: ex.hint,
        run: () => {
          // El ejemplo de ALPHA guarda un número en A.
          if (
            ex.keys.includes('ALPHA') &&
            state.calc.vars.has('A') &&
            !confirmLoss('¿Guardar 5 en la letra A?', 'el valor que tienes guardado en A')
          )
            return false
          void this.demo(ex.keys)
          return true
        },
      })),
    )
  }

  /** Pulsa las teclas una a una, marcándolas, para que se vea cómo se hace. */
  private async demo(labels: string[]): Promise<void> {
    const run = ++this.demoRun
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
    const mf = this.handlers.calculator()
    const draft = mf.value
    mf.value = ''
    this.active = mf
    this.shift = this.alpha = false
    this.showTab('calc')
    const done: string[] = []
    for (const label of labels) {
      await wait(350)
      if (run !== this.demoRun) break
      const key = this.keys.find((k) => k.label === label)!
      const btn = this.grid.querySelector(`[data-key="${CSS.escape(label)}"]`)
      btn?.classList.add('demo')
      // Nombre de lo que hace la tecla en este momento (con SHIFT o ALPHA cambia).
      const used = this.shift ? key.shift : this.alpha ? key.alpha : undefined
      const name = (used ?? key).label
      done.push(KEY_NAMES[name] ?? shownLabel(name))
      this.demoText.textContent = done.join('  ')
      this.press(key)
      await wait(650)
      btn?.classList.remove('demo')
    }
    if (run === this.demoRun && draft) mf.value = draft
    await wait(2500)
    if (run === this.demoRun) this.demoText.textContent = ''
  }

  private tabButton(id: TabId, label: string): HTMLButtonElement {
    return h(
      'button',
      {
        class: `keypad-tab ${this.tab === id ? 'active' : ''}`,
        title: {
          calc: 'Cálculo',
          func: 'Funciones y análisis',
          mat: 'Matrices y vectores',
          cplx: 'Números complejos',
          stat: 'Estadística y probabilidad',
        }[id],
        role: 'tab',
        'aria-selected': this.tab === id ? 'true' : 'false',
        onmousedown: (e: Event) => e.preventDefault(),
        onclick: () => this.showTab(id),
      },
      label,
    )
  }

  private label(def: string): HTMLElement {
    const s = shownLabel(def)
    return s.startsWith('$')
      ? h('span', { class: 'kl tex', html: tex(s.slice(1)) })
      : h('span', { class: s.length > 7 ? 'kl xlong' : s.length > 5 ? 'kl long' : 'kl' }, s)
  }

  private renderKeys(): void {
    this.grid.replaceChildren(
      ...this.keys.map((k) => {
        const btn = h(
          'button',
          {
            class: `key ${k.cls ?? ''}`,
            'data-key': k.label,
            style: k.span ? `grid-column: span ${k.span}` : undefined,
            title:
              k === FRAC_DEC
                ? 'Cambiar el resultado entre fracción y decimal'
                : k.shift
                  ? `SHIFT: ${k.shift.label.replace(/^\$/, '')}`
                  : undefined,
            onmousedown: (e: Event) => e.preventDefault(), // no robar el foco del editor
            onclick: () => {
              this.demoRun++
              this.demoText.textContent = ''
              this.press(k)
            },
          },
          h(
            'span',
            { class: 'key-aux' },
            k.shift ? h('span', { class: 'aux-shift' }, this.label(k.shift.label)) : h('span'),
            k.alpha ? h('span', { class: 'aux-alpha' }, k.alpha.label) : null,
          ),
          this.label(k.label),
        )
        return btn
      }),
    )
    this.showMode()
    this.fitLabels()
  }

  /**
   * Reduce la letra de las etiquetas que no caben en su tecla (p. ej. «binompdf» en el
   * teclado pequeño), para que nunca se corten. Se repite al cambiar el ancho del teclado.
   */
  private fitLabels(): void {
    requestAnimationFrame(() => {
      // En las etiquetas KaTeX se mide el ancho visible: la raíz usa un SVG muy ancho
      // recortado, que inflaría scrollWidth.
      const width = (l: HTMLElement) =>
        l.classList.contains('tex')
          ? (l.querySelector('.katex-html') ?? l).getBoundingClientRect().width
          : l.scrollWidth
      for (const l of this.grid.querySelectorAll<HTMLElement>('.key > .kl')) {
        l.style.fontSize = ''
        let size = parseFloat(getComputedStyle(l).fontSize)
        while (width(l) > l.clientWidth + 0.5 && size > 8) {
          size -= 0.5
          l.style.fontSize = `${size}px`
        }
      }
    })
  }

  private press(k: KeyDef): void {
    let action = k.action
    if (this.shift && k.shift) action = k.shift.action
    else if (this.alpha && k.alpha) action = k.alpha.action
    const isModifier =
      'special' in action && (action.special === 'shift' || action.special === 'alpha')
    if (!isModifier) {
      this.shift = false
      this.alpha = false
    }
    this.run(action)
    this.showMode()
  }

  private run(action: Action): void {
    if ('special' in action) {
      switch (action.special) {
        case 'shift':
          this.shift = !this.shift
          this.alpha = false
          return
        case 'alpha':
          this.alpha = !this.alpha
          this.shift = false
          return
        case 'sd':
          this.handlers.sd()
          return
      }
    }
    const mf = this.active
    if (!mf || !mf.isConnected) return
    mf.focus()
    if ('insert' in action) {
      mf.executeCommand([
        'insert',
        state.comma ? toCommaLatex(action.insert) : action.insert,
        { selectionMode: 'placeholder', format: 'latex' },
      ])
    } else if ('command' in action) {
      mf.executeCommand(action.command as never)
    } else {
      switch (action.special) {
        case 'exe':
          this.handlers.exe(mf)
          break
        case 'ac':
          mf.value = ''
          break
        case 'del':
          mf.executeCommand('deleteBackward')
          break
        case 'left':
          mf.executeCommand('moveToPreviousChar')
          break
        case 'right':
          mf.executeCommand('moveToNextChar')
          break
      }
    }
  }
}

/** Configura un editor de fórmulas: sin teclado propio de MathLive y con atajos en español. */
export function setupMathfield(mf: MathfieldElement): void {
  mf.setAttribute('math-virtual-keyboard-policy', 'manual')
  const apply = () => {
    mf.mathVirtualKeyboardPolicy = 'manual'
    mf.smartFence = true
    // Como en la calculadora: el exponente no se cierra solo tras un dígito (2^10 = 1024).
    mf.smartSuperscript = false
    mf.inlineShortcuts = {
      ...mf.inlineShortcuts,
      // «log» tecleado es logaritmo decimal sin base (la base va con SHIFT+log).
      log: '\\log',
      sen: '\\operatorname{sen}',
      senh: '\\operatorname{senh}',
      tg: '\\operatorname{tg}',
      mcd: '\\operatorname{mcd}',
      mcm: '\\operatorname{mcm}',
      Ans: '\\mathrm{Ans}',
      ans: '\\mathrm{Ans}',
    }
    // Cada constante física es una sola pieza con su símbolo (véase engine/tools/constants.ts).
    mf.macros = {
      ...mf.macros,
      ...Object.fromEntries(
        CONSTANTS.map((c) => [constCommand(c), { args: 0, def: c.latex, captureSelection: true }]),
      ),
    }
    mf.menuItems = []
  }
  // MathLive solo admite estas opciones con el editor ya montado en la página.
  if (mf.isConnected) apply()
  else mf.addEventListener('mount', apply, { once: true })
}
