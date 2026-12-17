/**
 * Aplicación «Álgebra»: ecuaciones, sistemas, inecuaciones, solver de fórmulas, matrices y base N.
 */
import { MathfieldElement } from 'mathlive'
import {
  analyzeConic,
  arithmetic,
  basen,
  CalcError,
  explicitSequence,
  geometric,
  recursiveSequence,
  type SequenceTerm,
  exactNumber,
  formatNumber,
  prettyExpr,
  rref,
  sampleParametric,
  splitRelation,
  symDerivative,
  symExpand,
  symIntegral,
  symSimplify,
  symSolveFor,
  solveEquation,
  solveFormula,
  solveInequality,
  solveLinearSystem,
  toFractionApprox,
  type Cx,
  type RrefStep,
} from '@engine/index'
import {
  newId,
  type GraphBlock,
  type MathLine,
  type SolutionBlock,
  type TableBlock,
} from '../../../notebook/model'
import { confirmLoss, h, svgToPng, tex, toast } from '../dom'
import { errorText } from '../error-text'
import { casesButton, helpButton, openGuide, tourViews } from '../guide-ui'
import { InteractivePlot, renderSvg, type Scene } from '../plot/plotter'
import { fmt } from '../pretty'
import { setupMathfield } from '../keypad'
import { state } from '../state'

type Section = 'eq' | 'sys' | 'ineq' | 'solver' | 'mat' | 'seq' | 'conic' | 'sym' | 'base'

const SECTIONS: Array<[Section, string]> = [
  ['eq', 'Ecuación'],
  ['sys', 'Sistema'],
  ['ineq', 'Inecuación'],
  ['solver', 'Solver'],
  ['mat', 'Matrices'],
  ['seq', 'Sucesiones'],
  ['conic', 'Cónicas'],
  ['sym', 'Simbólico'],
  ['base', 'Base N'],
]

const VARS = ['x', 'y', 'z', 'w', 'u', 'v']
const MATS = ['MatA', 'MatB', 'MatC', 'MatD', 'MatE', 'MatF']

/** Número en LaTeX/texto: fracción si es exacta y sencilla. */
function num(v: number, show = formatNumber): MathLine {
  if (!Number.isInteger(v)) {
    const f = toFractionApprox(v, 1000)
    if (f && f[1] === 1) return show(f[0])
    if (f) {
      const sign = f[0] < 0 ? '-' : ''
      return {
        latex: `${sign}\\frac{${Math.abs(f[0])}}{${f[1]}}`,
        text: `${sign}${Math.abs(f[0])}/${f[1]}`,
      }
    }
  }
  return show(v)
}

function cx(z: Cx): MathLine {
  if (z.im === 0) return num(z.re)
  const re = z.re === 0 ? null : num(z.re)
  const im = num(Math.abs(z.im))
  const imL = im.latex === '1' ? 'i' : `${im.latex}i`
  const imT = im.text === '1' ? 'i' : `${im.text}i`
  const sign = z.im < 0 ? '-' : '+'
  if (!re) return { latex: `${z.im < 0 ? '-' : ''}${imL}`, text: `${z.im < 0 ? '-' : ''}${imT}` }
  return { latex: `${re.latex}${sign}${imL}`, text: `${re.text} ${sign} ${imT}` }
}

/** Texto legible de un LaTeX del editor (para Excel y copiar): «x² − 5x + 6 = 0». */
function plain(latex: string): string {
  try {
    return prettyExpr(state.calc.translate(latex)).replace(/ <= /g, ' ≤ ').replace(/ >= /g, ' ≥ ')
  } catch {
    return latex
  }
}

function line(latex: string): MathLine {
  return { latex, text: plain(latex) }
}

function sub(v: string, k: number): MathLine {
  return { latex: `${v}_{${k}}`, text: `${v}${'₀₁₂₃₄₅₆₇₈₉'[k] ?? k}` }
}

function matrixLatex(cells: string[][]): string {
  return `\\begin{bmatrix}${cells.map((r) => r.join('&')).join('\\\\')}\\end{bmatrix}`
}

function augmentedLatex(cells: string[][], n: number): string {
  // Matriz ampliada con línea vertical antes de la última columna.
  const cols = `${'c'.repeat(n)}|c`
  return `\\left[\\begin{array}{${cols}}${cells.map((r) => r.join('&')).join('\\\\')}\\end{array}\\right]`
}

export class AlgebraView {
  readonly el: HTMLElement
  private section: Section = 'eq'
  private readonly body: HTMLElement
  private readonly nav: HTMLElement
  private readonly panels: Record<Section, HTMLElement>
  /** Ejemplos de la ayuda (los definen los paneles). Devuelven false si se cancela. */
  private loadEquation: (latex: string) => boolean = () => true
  private loadSystem: (rows: string[][]) => boolean = () => true
  private derivExample = () => true
  private lastSolution: Partial<Record<Section, SolutionBlock>> = {}

  constructor() {
    this.nav = h('nav', { class: 'alg-nav', role: 'tablist' })
    this.body = h('div', { class: 'alg-body' })
    this.panels = {
      eq: this.equationPanel(),
      sys: this.systemPanel(),
      ineq: this.inequalityPanel(),
      solver: this.solverPanel(),
      mat: this.matrixPanel(),
      seq: this.sequencePanel(),
      conic: this.conicPanel(),
      sym: this.symbolicPanel(),
      base: this.basePanel(),
    }
    this.el = h('section', { class: 'view algebra-view' }, this.nav, this.body)
    this.show('eq')
    tourViews.algebra = (view) => this.show(view as Section)
  }

  private help(): void {
    const example = (title: string, hint: string, section: Section, run: () => boolean) => ({
      title,
      hint,
      run: () => {
        this.show(section)
        return run()
      },
    })
    openGuide('algebra', [
      example('Ecuación de segundo grado', 'x² − 5x + 6 = 0 tiene dos soluciones.', 'eq', () =>
        this.loadEquation('x^{2}-5x+6=0'),
      ),
      example(
        'Sistema de dos ecuaciones',
        'x + y = 3, x − y = 1. Abre «Ver pasos» para ver el procedimiento.',
        'sys',
        () =>
          this.loadSystem([
            ['1', '1', '3'],
            ['1', '-1', '1'],
          ]),
      ),
      example(
        'Derivada de x³ − 4x',
        'En «Simbólico» el resultado sale con letras, no con números.',
        'sym',
        this.derivExample,
      ),
    ])
  }

  show(s: Section): void {
    this.section = s
    this.nav.replaceChildren(
      ...SECTIONS.map(([id, label]) =>
        h(
          'button',
          {
            class: `alg-tab ${id === s ? 'active' : ''}`,
            role: 'tab',
            onclick: () => this.show(id),
          },
          label,
        ),
      ),
      h('span', { class: 'spacer' }),
      h(
        'span',
        { class: 'help-group' },
        casesButton('algebra', (c) => {
          if ('system' in c) {
            this.show('sys')
            return this.loadSystem(c.system)
          }
          this.show('eq')
          return this.loadEquation(c.equation)
        }),
        helpButton('algebra', () => this.help()),
      ),
    )
    this.body.replaceChildren(this.panels[s])
    requestAnimationFrame(() =>
      this.panels[s].querySelector<HTMLElement>('math-field, input')?.focus(),
    )
  }

  // ---------------------------------------------------------------- utilidades

  private field(value: string, label: string, cls = 'alg-field'): MathfieldElement {
    const mf = new MathfieldElement()
    mf.className = cls
    mf.setAttribute('aria-label', label)
    setupMathfield(mf)
    mf.value = value
    return mf
  }

  private result(
    section: Section,
    out: HTMLElement,
    block: Omit<SolutionBlock, 'id' | 'type' | 'angle'>,
  ): void {
    const sol: SolutionBlock = { ...block, id: newId(), type: 'solution', angle: state.angle }
    this.lastSolution[section] = sol
    const steps = sol.steps?.length
      ? h(
          'details',
          { class: 'steps' },
          h('summary', {}, `Ver pasos (${sol.steps.length})`),
          h(
            'ol',
            {},
            ...sol.steps.map((st) =>
              h(
                'li',
                {},
                h('div', { class: 'step-op' }, st.op),
                h('div', { html: tex(st.latex, true) }),
              ),
            ),
          ),
        )
      : null
    out.replaceChildren(
      h(
        'div',
        { class: 'alg-result' },
        h('div', { class: 'res-title' }, sol.title),
        ...sol.lines.map((l) => h('div', { class: 'res-line', html: tex(l.latex, true) })),
        sol.note ? h('p', { class: 'muted' }, sol.note) : null,
        steps,
        h(
          'div',
          { class: 'row-buttons' },
          h(
            'button',
            {
              class: 'btn',
              onclick: () => {
                void navigator.clipboard.writeText(sol.lines.map((l) => l.text).join('\n'))
                toast('Resultado copiado')
              },
            },
            'Copiar',
          ),
          h(
            'button',
            {
              class: 'btn primary',
              onclick: () => {
                state.addBlock({ ...sol, id: newId() })
                toast('Añadido al cuaderno')
              },
            },
            '+ Cuaderno',
          ),
        ),
      ),
    )
  }

  private fail(out: HTMLElement, err: unknown): void {
    const msg = err instanceof Error ? err.message : 'No se pudo resolver'
    out.replaceChildren(h('p', { class: 'calc-error' }, errorText(msg)))
  }

  private numberInput(value: string, label: string, cls = 'num'): HTMLInputElement {
    return h('input', { class: cls, type: 'text', value, 'aria-label': label, spellcheck: 'false' })
  }

  /** Valor de una celda de texto: admite fracciones, π, raíces… Vacía = 0. */
  private cellValue(inp: HTMLInputElement): number {
    const t = inp.value.trim()
    if (!t) return 0
    try {
      return state.calc.evaluateNumber(t)
    } catch (err) {
      inp.classList.add('invalid')
      throw new CalcError(`Valor no válido: «${t}» (${err instanceof Error ? err.message : ''})`)
    }
  }

  // ---------------------------------------------------------------- ecuación

  private equationPanel(): HTMLElement {
    const mf = this.field('x^{2}-5x+6=0', 'Ecuación')
    const variable = this.numberInput('x', 'Incógnita', 'num short')
    const a = this.numberInput('-100', 'Desde')
    const b = this.numberInput('100', 'Hasta')
    const out = h('div', { class: 'alg-out' })
    const run = () => {
      try {
        const v = variable.value.trim() || 'x'
        const latex = mf.value
        const r = solveEquation(state.calc, latex, v, [
          state.calc.evaluateNumber(a.value),
          state.calc.evaluateNumber(b.value),
        ])
        const problem = [line(latex)]
        if (r.kind === 'identity') {
          this.result('eq', out, {
            title: 'Identidad',
            problem,
            lines: [
              { latex: `\\text{Se cumple para todo }${v}`, text: `Se cumple para todo ${v}` },
            ],
          })
        } else if (r.kind === 'none') {
          this.result('eq', out, {
            title: 'Sin solución',
            problem,
            lines: [{ latex: '\\text{La ecuación no tiene solución}', text: 'Sin solución' }],
          })
        } else if (r.kind === 'polynomial') {
          const lines = r.roots.map((z, k) => {
            const name = r.roots.length > 1 ? sub(v, k + 1) : { latex: v, text: v }
            const val = cx(z)
            return { latex: `${name.latex}=${val.latex}`, text: `${name.text} = ${val.text}` }
          })
          const complex = r.roots.filter((z) => z.im !== 0).length
          this.result('eq', out, {
            title: `Ecuación polinómica de grado ${r.degree}`,
            problem,
            lines,
            note: complex ? `${complex} de las ${r.roots.length} raíces son complejas.` : undefined,
          })
        } else {
          if (!r.roots.length)
            throw new CalcError(
              `No se encontraron soluciones entre ${a.value} y ${b.value}. Prueba otro intervalo.`,
            )
          const lines = r.roots.map((x, k) => {
            const name = r.roots.length > 1 ? sub(v, k + 1) : { latex: v, text: v }
            const val = formatNumber(x)
            return { latex: `${name.latex}=${val.latex}`, text: `${name.text} = ${val.text}` }
          })
          this.result('eq', out, {
            title: 'Solución numérica',
            problem,
            lines,
            note: `Búsqueda numérica entre ${a.value} y ${b.value}: puede haber otras soluciones fuera de ese intervalo.`,
          })
        }
      } catch (err) {
        this.fail(out, err)
      }
    }
    mf.addEventListener('input', (e) => {
      if ((e as InputEvent).inputType === 'insertLineBreak') run()
    })
    this.loadEquation = (latex) => {
      mf.value = latex
      variable.value = 'x'
      run()
      return true
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'p',
        { class: 'muted' },
        'Polinómicas de cualquier grado (todas las raíces, también complejas) o ecuaciones exponenciales, logarítmicas y trigonométricas por búsqueda numérica.',
      ),
      mf,
      h(
        'div',
        { class: 'alg-options' },
        h('label', {}, 'Incógnita ', variable),
        h('label', {}, 'Buscar entre ', a, ' y ', b),
        h('button', { class: 'btn primary', onclick: run }, 'Resolver'),
      ),
      out,
    )
  }

  // ---------------------------------------------------------------- sistema

  private systemPanel(): HTMLElement {
    let n = 3
    const sizeSel = h(
      'select',
      { 'aria-label': 'Incógnitas' },
      ...[2, 3, 4, 5, 6].map((k) =>
        h('option', { value: String(k), selected: k === n }, `${k} incógnitas`),
      ),
    )
    const grid = h('div', { class: 'sys-grid' })
    const out = h('div', { class: 'alg-out' })
    let cells: HTMLInputElement[][] = []
    const example: Record<number, number[][]> = {
      2: [
        [1, 1, 3],
        [1, -1, 1],
      ],
      3: [
        [1, -1, -1, 0],
        [10, 5, 0, 20],
        [0, -5, 20, 0],
      ],
    }
    const build = () => {
      const ex = example[n]
      cells = Array.from({ length: n }, (_, i) =>
        Array.from({ length: n + 1 }, (_, j) =>
          this.numberInput(
            ex ? String(ex[i]![j]) : '',
            `Fila ${i + 1}, columna ${j + 1}`,
            'num cell',
          ),
        ),
      )
      grid.style.setProperty('--n', String(n))
      grid.replaceChildren(
        ...cells.flatMap((row) => [
          ...row
            .slice(0, n)
            .flatMap((inp, j) => [
              inp,
              h('span', { class: 'sys-var', html: tex(`${VARS[j]}${j < n - 1 ? '+' : '='}`) }),
            ]),
          row[n]!,
        ]),
      )
    }
    /** Coeficientes escritos por la persona (se pregunta antes de reemplazarlos). */
    let edited = false
    grid.addEventListener('input', () => (edited = true))
    const confirmReset = (question: string) =>
      !edited || confirmLoss(question, 'los números que escribiste en el sistema')
    sizeSel.addEventListener('change', () => {
      if (!confirmReset('¿Cambiar el número de incógnitas?')) {
        sizeSel.value = String(n)
        return
      }
      n = Number(sizeSel.value)
      edited = false
      build()
    })
    build()
    this.loadSystem = (rows) => {
      if (!confirmReset('¿Reemplazar tu sistema con el del ejemplo?')) return false
      n = rows.length
      sizeSel.value = String(n)
      edited = false
      build()
      rows.forEach((r, i) => r.forEach((v, j) => (cells[i]![j]!.value = v)))
      run()
      return true
    }
    const run = () => {
      grid.querySelectorAll('.invalid').forEach((e) => e.classList.remove('invalid'))
      try {
        const A = cells.map((r) => r.slice(0, n).map((c) => this.cellValue(c)))
        const b = cells.map((r) => this.cellValue(r[n]!))
        const s = solveLinearSystem(A, b)
        const problem = A.map((row, i) => {
          const terms = row
            .map((a, j) => {
              if (a === 0) return ''
              const v = num(a, exactNumber)
              const coef = v.latex === '1' ? '' : v.latex === '-1' ? '-' : v.latex
              return `${coef}${VARS[j]}`
            })
            .filter(Boolean)
          const lhs = terms.join('+').replace(/\+-/g, '-') || '0'
          const rhs = num(b[i]!, exactNumber).latex
          return {
            latex: `${lhs}=${rhs}`,
            text: `${lhs.replace(/\\frac\{(\d+)\}\{(\d+)\}/g, '$1/$2')} = ${num(b[i]!, exactNumber).text}`,
          }
        })
        const steps = (s.steps as RrefStep[]).map((st) => ({
          op: st.op,
          latex: augmentedLatex(st.latex, n),
        }))
        if (s.kind === 'none') {
          this.result('sys', out, {
            title: 'Sistema incompatible: no tiene solución',
            problem,
            lines: [],
            steps,
            note: 'Al reducir aparece una fila 0 = c con c ≠ 0.',
          })
        } else if (s.kind === 'unique') {
          this.result('sys', out, {
            title: 'Sistema compatible determinado (solución única)',
            problem,
            lines: s.latex.map((l, j) => ({
              latex: `${VARS[j]}=${l}`,
              text: `${VARS[j]} = ${s.text[j]}`,
            })),
            steps,
          })
        } else {
          this.result('sys', out, {
            title: `Sistema compatible indeterminado (infinitas soluciones, ${s.free.length} parámetro${s.free.length > 1 ? 's' : ''})`,
            problem,
            lines: s.latex.map((l, j) => ({
              latex: `${VARS[j]}=${l}`,
              text: `${VARS[j]} = ${s.text[j]}`,
            })),
            steps,
            note: 't₁, t₂… pueden tomar cualquier valor real.',
          })
        }
      } catch (err) {
        this.fail(out, err)
      }
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'p',
        { class: 'muted' },
        'Escribe los coeficientes de cada ecuación. Admite fracciones (1/2), decimales y expresiones (sqrt(2), pi). Las celdas vacías valen 0.',
      ),
      h(
        'div',
        { class: 'alg-options' },
        sizeSel,
        h(
          'button',
          {
            class: 'btn ghost-inline',
            onclick: () => {
              if (
                cells.flat().some((c) => c.value.trim()) &&
                !confirmLoss('¿Vaciar el sistema?', 'todos los números del sistema')
              )
                return
              edited = false
              cells.flat().forEach((c) => (c.value = ''))
            },
          },
          'Vaciar',
        ),
        h('button', { class: 'btn primary', onclick: run }, 'Resolver'),
      ),
      grid,
      out,
    )
  }

  // ---------------------------------------------------------------- inecuación

  private inequalityPanel(): HTMLElement {
    const mf = this.field('x^{2}-5x+6>0', 'Inecuación')
    const out = h('div', { class: 'alg-out' })
    const run = () => {
      try {
        const r = solveInequality(state.calc, mf.value)
        this.result('ineq', out, {
          title: 'Solución de la inecuación',
          problem: [line(mf.value)],
          lines: [{ latex: r.latex, text: r.text }],
        })
      } catch (err) {
        this.fail(out, err)
      }
    }
    mf.addEventListener('input', (e) => {
      if ((e as InputEvent).inputType === 'insertLineBreak') run()
    })
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'p',
        { class: 'muted' },
        'Inecuaciones polinómicas con <, >, ≤ o ≥ (en el teclado de la Mac: <=, >=).',
      ),
      mf,
      h(
        'div',
        { class: 'alg-options' },
        h('button', { class: 'btn primary', onclick: run }, 'Resolver'),
      ),
      out,
    )
  }

  // ---------------------------------------------------------------- solver

  private solverPanel(): HTMLElement {
    const mf = this.field('E_{c}=\\frac{1}{2}mv^{2}', 'Fórmula')
    const varsBox = h('div', { class: 'solver-vars' })
    const guess = this.numberInput('', 'Valor inicial (opcional)')
    const out = h('div', { class: 'alg-out' })
    let unknown = ''
    const values = new Map<string, HTMLInputElement>()
    const defaults: Record<string, string> = { E_c: '100', m: '2' }

    const detect = () => {
      let names: string[]
      try {
        const expr = state.calc.translate(mf.value)
        names = state.calc.symbols(expr.replace(/[<>]?=/, '+'))
      } catch {
        names = []
      }
      if (!names.includes(unknown))
        unknown = names.includes('v') ? 'v' : (names[names.length - 1] ?? '')
      varsBox.replaceChildren(
        ...names.map((name) => {
          const inp = values.get(name) ?? this.numberInput(defaults[name] ?? '', `Valor de ${name}`)
          values.set(name, inp)
          inp.disabled = name === unknown
          const radio = h('input', {
            type: 'radio',
            name: 'solver-unknown',
            checked: name === unknown,
            'aria-label': `Despejar ${name}`,
            onchange: () => {
              unknown = name
              detect()
            },
          })
          return h(
            'label',
            { class: `solver-var ${name === unknown ? 'is-unknown' : ''}` },
            radio,
            h('span', { class: 'sv-name', html: tex(name.replace(/_(\w+)/, '_{$1}')) }),
            name === unknown ? h('span', { class: 'muted' }, 'incógnita') : inp,
          )
        }),
      )
    }
    let timer = 0
    mf.addEventListener('input', (e) => {
      if ((e as InputEvent).inputType === 'insertLineBreak') return run()
      clearTimeout(timer)
      timer = window.setTimeout(detect, 250)
    })
    const run = () => {
      try {
        if (!unknown) throw new CalcError('Elige la incógnita')
        const known: Record<string, number> = {}
        for (const [name, inp] of values) {
          if (name === unknown || !varsBox.contains(inp)) continue
          if (!inp.value.trim()) throw new CalcError(`Falta el valor de ${name}`)
          known[name] = state.calc.evaluateNumber(inp.value)
        }
        const g = guess.value.trim() ? state.calc.evaluateNumber(guess.value) : undefined
        const roots = solveFormula(state.calc, mf.value, unknown, known, g)
        const uL = unknown.replace(/_(\w+)/, '_{$1}')
        const data = Object.entries(known).map(
          ([k, v]) => `${k.replace(/_(\w+)/, '_{$1}')}=${exactNumber(v).latex}`,
        )
        this.result('solver', out, {
          title: `Solver: ${unknown}`,
          problem: [
            line(mf.value),
            ...(data.length
              ? [
                  {
                    latex: data.join(',\\ '),
                    text: Object.entries(known)
                      .map(([k, v]) => `${k} = ${exactNumber(v).text}`)
                      .join(', '),
                  },
                ]
              : []),
          ],
          lines: roots.map((r) => ({
            latex: `${uL}=${formatNumber(r).latex}`,
            text: `${unknown} = ${formatNumber(r).text}`,
          })),
          note:
            roots.length > 1
              ? 'Hay varias soluciones; elige la que tenga sentido físico.'
              : 'Búsqueda numérica: si esperabas otra solución, indica un valor inicial.',
        })
      } catch (err) {
        this.fail(out, err)
      }
    }
    requestAnimationFrame(detect)
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'p',
        { class: 'muted' },
        'Escribe una fórmula, elige la incógnita y llena los valores conocidos.',
      ),
      mf,
      varsBox,
      h(
        'div',
        { class: 'alg-options' },
        h('label', {}, 'Valor inicial ', guess),
        h('button', { class: 'btn primary', onclick: run }, 'Resolver'),
      ),
      out,
    )
  }

  // ---------------------------------------------------------------- matrices

  private matrixPanel(): HTMLElement {
    let current = 'MatA'
    let rows = 3
    let cols = 3
    const store = new Map<string, number[][]>()
    store.set('MatA', [
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ])
    store.set('MatB', [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ])
    for (const [k, v] of store) state.calc.vars.set(k, v)

    const sel = h(
      'select',
      { 'aria-label': 'Matriz' },
      ...MATS.map((m) => h('option', { value: m }, m)),
    )
    const rSel = h(
      'select',
      { 'aria-label': 'Filas' },
      ...[1, 2, 3, 4, 5, 6].map((k) => h('option', { value: String(k) }, String(k))),
    )
    const cSel = h(
      'select',
      { 'aria-label': 'Columnas' },
      ...[1, 2, 3, 4, 5, 6].map((k) => h('option', { value: String(k) }, String(k))),
    )
    const grid = h('div', { class: 'mat-grid' })
    const out = h('div', { class: 'alg-out' })
    let cells: HTMLInputElement[][] = []

    const build = () => {
      const data = store.get(current)
      cells = Array.from({ length: rows }, (_, i) =>
        Array.from({ length: cols }, (_, j) => {
          const v = data?.[i]?.[j]
          return this.numberInput(
            v === undefined ? '0' : num(v, exactNumber).text,
            `${current} fila ${i + 1} columna ${j + 1}`,
            'num cell',
          )
        }),
      )
      grid.style.setProperty('--c', String(cols))
      grid.replaceChildren(...cells.flat())
      sel.value = current
      rSel.value = String(rows)
      cSel.value = String(cols)
    }
    const read = (): number[][] => cells.map((r) => r.map((c) => this.cellValue(c)))
    const save = () => {
      grid.querySelectorAll('.invalid').forEach((e) => e.classList.remove('invalid'))
      const m = read()
      store.set(current, m)
      state.calc.vars.set(current, m)
      return m
    }
    sel.addEventListener('change', () => {
      try {
        save()
      } catch {
        /* se ignora al cambiar */
      }
      current = sel.value
      const d = store.get(current)
      rows = d?.length ?? 3
      cols = d?.[0]?.length ?? 3
      build()
    })
    rSel.addEventListener('change', () => {
      rows = Number(rSel.value)
      try {
        save()
      } catch {
        /* */
      }
      build()
    })
    cSel.addEventListener('change', () => {
      cols = Number(cSel.value)
      try {
        save()
      } catch {
        /* */
      }
      build()
    })
    build()

    const op = (kind: 'det' | 'inv' | 'trn' | 'rref' | 'sq') => {
      try {
        const m = save()
        const name = current
        const mL = matrixLatex(m.map((r) => r.map((v) => num(v).latex)))
        const problem = [
          { latex: `\\mathrm{${name}}=${mL}`, text: `${name} = ${JSON.stringify(m)}` },
        ]
        if (kind === 'rref') {
          const r = rref(m)
          this.result('mat', out, {
            title: `Forma escalonada reducida de ${name} (rango ${r.rank})`,
            problem,
            lines: [{ latex: matrixLatex(r.latex), text: JSON.stringify(r.text) }],
            steps: r.steps.map((st) => ({ op: st.op, latex: matrixLatex(st.latex) })),
          })
          return
        }
        const exprs = {
          det: `\\det\\left(\\mathrm{${name}}\\right)`,
          inv: `\\mathrm{${name}}^{-1}`,
          trn: `\\mathrm{${name}}^{T}`,
          sq: `\\mathrm{${name}}^{2}`,
        }
        const titles = { det: 'Determinante', inv: 'Inversa', trn: 'Transpuesta', sq: 'Cuadrado' }
        const lhs = {
          det: `\\det(\\mathrm{${name}})`,
          inv: `\\mathrm{${name}}^{-1}`,
          trn: `\\mathrm{${name}}^{T}`,
          sq: `\\mathrm{${name}}^{2}`,
        }
        if (kind === 'inv' && m.length !== m[0]!.length)
          throw new CalcError('Solo las matrices cuadradas tienen inversa')
        const res = state.calc.evaluateValue(exprs[kind])
        this.result('mat', out, {
          title: `${titles[kind]} de ${name}`,
          problem,
          lines: [
            { latex: `${lhs[kind]}=${res.latex}`, text: `${titles[kind]}(${name}) = ${res.text}` },
          ],
        })
      } catch (err) {
        const msg =
          err instanceof Error && /singular|invert/i.test(err.message)
            ? 'La matriz es singular (determinante 0): no tiene inversa'
            : undefined
        this.fail(out, msg ? new Error(msg) : err)
      }
    }

    const exprField = this.field('\\mathrm{MatA}\\times\\mathrm{MatB}', 'Operación con matrices')
    const exprOut = h('div', { class: 'alg-out' })
    const runExpr = () => {
      try {
        save()
        const r = state.calc.evaluate(exprField.value)
        this.result('mat', exprOut, {
          title: 'Operación con matrices',
          problem: [line(exprField.value)],
          lines: [{ latex: `${exprField.value}=${r.display.latex}`, text: r.display.text }],
        })
      } catch (err) {
        this.fail(exprOut, err)
      }
    }
    exprField.addEventListener('input', (e) => {
      if ((e as InputEvent).inputType === 'insertLineBreak') runExpr()
    })

    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'div',
        { class: 'alg-options' },
        sel,
        h('label', {}, 'Filas ', rSel),
        h('label', {}, 'Columnas ', cSel),
        h(
          'button',
          {
            class: 'btn',
            onclick: () => {
              try {
                save()
                toast(`${current} guardada`)
              } catch (e) {
                toast((e as Error).message, 'error')
              }
            },
          },
          'Guardar',
        ),
      ),
      grid,
      h(
        'div',
        { class: 'row-buttons' },
        h('button', { class: 'btn', onclick: () => op('det') }, 'Determinante'),
        h('button', { class: 'btn', onclick: () => op('inv') }, 'Inversa'),
        h('button', { class: 'btn', onclick: () => op('trn') }, 'Transpuesta'),
        h('button', { class: 'btn', onclick: () => op('sq') }, 'Cuadrado'),
        h('button', { class: 'btn', onclick: () => op('rref') }, 'Escalonada (con pasos)'),
      ),
      out,
      h('h3', { class: 'alg-sub' }, 'Operar con matrices'),
      h(
        'p',
        { class: 'muted' },
        'Usa MatA…MatF con +, −, ×, potencias, det, inversa (^−1) y transpuesta (^T). También están en la pestaña «Matrices» del teclado.',
      ),
      exprField,
      h(
        'div',
        { class: 'alg-options' },
        h('button', { class: 'btn primary', onclick: runExpr }, 'Calcular'),
      ),
      exprOut,
    )
  }

  // ---------------------------------------------------------------- gráfica auxiliar

  /** Gráfica compacta para sucesiones y cónicas, con botón «+ Cuaderno». */
  private miniPlot(): {
    plot: InteractivePlot
    el: HTMLElement
    scene: { current: Scene }
    addToNotebook: (title: string, results: GraphBlock['results']) => Promise<void>
  } {
    const scene = {
      current: {
        window: { xmin: -10, xmax: 10, ymin: -10, ymax: 10 },
        functions: [],
        markers: [],
        lines: [],
        shade: null,
      } as Scene,
    }
    const plot = new InteractivePlot(scene.current, (w) => {
      scene.current = { ...scene.current, window: w }
    })
    const el = h('div', { class: 'alg-plot' }, plot.el)
    const addToNotebook = async (title: string, results: GraphBlock['results']) => {
      const W = 960
      const H = 600
      const svg = renderSvg(scene.current, W, H, { legend: true })
      const png = await svgToPng(svg, W, H, 2.5)
      state.addBlock({
        id: newId(),
        type: 'graph',
        title,
        functions: [],
        window: { ...scene.current.window },
        svg,
        png,
        width: W,
        height: H,
        results,
        angle: state.angle,
      })
      toast('Gráfica añadida al cuaderno')
    }
    return { plot, el, scene, addToNotebook }
  }

  // ---------------------------------------------------------------- sucesiones

  private sequencePanel(): HTMLElement {
    const kind = h(
      'select',
      { 'aria-label': 'Tipo de sucesión' },
      h('option', { value: 'arith' }, 'Aritmética  aₙ = a₁ + (n − 1)·d'),
      h('option', { value: 'geom' }, 'Geométrica  aₙ = a₁·rⁿ⁻¹'),
      h('option', { value: 'explicit' }, 'Término general  aₙ = f(n)'),
      h('option', { value: 'rec' }, 'Recurrente  aₙ = f(aₙ₋₁, aₙ₋₂, n)'),
    )
    kind.value = 'rec'
    const a1 = this.numberInput('1', 'a₁')
    const a2 = this.numberInput('1', 'a₂ o razón')
    const count = this.numberInput('10', 'Número de términos')
    const formula = this.field('a+b', 'Fórmula')
    const hint = h('p', { class: 'muted' })
    const labelA2 = h('span', {})
    const labelA1 = h('label', {}, 'a₁ ', a1)
    const out = h('div', { class: 'alg-out' })
    const tableBox = h('div', { class: 'seq-table' })
    const mini = this.miniPlot()
    let lastTerms: SequenceTerm[] = []

    const sync = () => {
      const k = kind.value
      formula.style.display = k === 'explicit' || k === 'rec' ? '' : 'none'
      labelA2.textContent =
        k === 'arith'
          ? 'Diferencia d '
          : k === 'geom'
            ? 'Razón r '
            : k === 'rec'
              ? 'a₂ (opcional) '
              : ''
      a2.style.display = k === 'explicit' ? 'none' : ''
      labelA1.style.display = k === 'explicit' ? 'none' : ''
      hint.textContent =
        k === 'explicit'
          ? 'Escribe aₙ en función de n. Ej.: n², 1/n, (−1)ⁿ/n.'
          : k === 'rec'
            ? 'Escribe aₙ usando a = aₙ₋₁, b = aₙ₋₂ y n. Ej.: Fibonacci → a + b con a₁ = a₂ = 1.'
            : ''
      if (k === 'explicit' && !formula.value) formula.value = 'n^{2}'
    }
    kind.addEventListener('change', () => {
      if (kind.value === 'explicit') formula.value = 'n^{2}'
      if (kind.value === 'rec') formula.value = 'a+b'
      if (kind.value === 'arith') a2.value = '3'
      if (kind.value === 'geom') a2.value = '2'
      sync()
    })
    const run = () => {
      try {
        const n = Math.round(state.calc.evaluateNumber(count.value))
        const k = kind.value
        let terms: SequenceTerm[]
        let title: string
        let general: MathLine
        if (k === 'arith') {
          const A = state.calc.evaluateNumber(a1.value)
          const d = state.calc.evaluateNumber(a2.value)
          terms = arithmetic(A, d, n)
          title = 'Progresión aritmética'
          general = {
            latex: `a_{n}=${formatNumber(A).latex}+\\left(n-1\\right)\\cdot${formatNumber(d).latex}`,
            text: `aₙ = ${formatNumber(A).text} + (n − 1)·${formatNumber(d).text}`,
          }
        } else if (k === 'geom') {
          const A = state.calc.evaluateNumber(a1.value)
          const r = state.calc.evaluateNumber(a2.value)
          terms = geometric(A, r, n)
          title = 'Progresión geométrica'
          general = {
            latex: `a_{n}=${formatNumber(A).latex}\\cdot${formatNumber(r).latex}^{n-1}`,
            text: `aₙ = ${formatNumber(A).text}·${formatNumber(r).text}^(n−1)`,
          }
        } else if (k === 'explicit') {
          terms = explicitSequence(state.calc, formula.value, n)
          title = 'Sucesión (término general)'
          general = { latex: `a_{n}=${formula.value}`, text: `aₙ = ${plain(formula.value)}` }
        } else {
          const init = [state.calc.evaluateNumber(a1.value)]
          if (a2.value.trim()) init.push(state.calc.evaluateNumber(a2.value))
          terms = recursiveSequence(state.calc, formula.value, init, n)
          title = 'Sucesión recurrente'
          general = {
            latex: `a_{n}=${formula.value.replace(/\ba\b/g, 'a_{n-1}').replace(/\bb\b/g, 'a_{n-2}')}`,
            text: `aₙ = ${plain(formula.value)} (a = aₙ₋₁, b = aₙ₋₂)`,
          }
        }
        lastTerms = terms
        const last = terms[terms.length - 1]!
        this.result('seq', out, {
          title,
          problem: [general],
          lines: [
            {
              latex: `a_{${last.n}}=${num(last.value).latex}`,
              text: `a${last.n} = ${num(last.value).text}`,
            },
            {
              latex: `S_{${last.n}}=${num(last.sum).latex}`,
              text: `S${last.n} = ${num(last.sum).text}`,
            },
          ],
        })
        tableBox.replaceChildren(
          h(
            'table',
            { class: 'values' },
            h('thead', {}, h('tr', {}, h('th', {}, 'n'), h('th', {}, 'aₙ'), h('th', {}, 'Sₙ'))),
            h(
              'tbody',
              {},
              ...terms.map((t) =>
                h(
                  'tr',
                  {},
                  h('td', {}, String(t.n)),
                  h('td', {}, fmt(t.value)),
                  h('td', {}, fmt(t.sum)),
                ),
              ),
            ),
          ),
        )
        // Gráfica de puntos (n, aₙ)
        const ys = terms.map((t) => t.value).filter(Number.isFinite)
        let lo = Math.min(0, ...ys)
        let hi = Math.max(0, ...ys)
        if (hi - lo < 1e-9) hi = lo + 1
        const pad = (hi - lo) * 0.1
        lo -= pad
        hi += pad
        mini.scene.current = {
          window: { xmin: 0, xmax: terms.length + 1, ymin: lo, ymax: hi },
          functions: [],
          markers: [],
          lines: [],
          shade: null,
          dots: terms
            .filter((t) => Number.isFinite(t.value))
            .map((t) => ({ x: t.n, y: t.value, color: '#0969da' })),
        }
        mini.plot.update(mini.scene.current)
      } catch (err) {
        this.fail(out, err)
      }
    }
    const addTable = () => {
      if (!lastTerms.length) return toast('Calcula primero la sucesión', 'error')
      const block: TableBlock = {
        id: newId(),
        type: 'table',
        title: this.lastSolution.seq?.title ?? 'Sucesión',
        columns: [
          { header: 'n', expr: null },
          { header: 'aₙ', expr: null },
          { header: 'Sₙ', expr: null },
        ],
        rows: lastTerms.map((t) => [t.n, t.value, t.sum]),
        angle: state.angle,
      }
      state.addBlock(block)
      toast('Tabla añadida al cuaderno')
    }
    sync()
    requestAnimationFrame(run)
    return h(
      'div',
      { class: 'alg-panel' },
      h('div', { class: 'alg-options' }, kind),
      formula,
      hint,
      h(
        'div',
        { class: 'alg-options' },
        labelA1,
        h('label', {}, labelA2, a2),
        h('label', {}, 'Términos ', count),
        h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
      ),
      out,
      h('div', { class: 'seq-layout' }, tableBox, mini.el),
      h(
        'div',
        { class: 'row-buttons' },
        h('button', { class: 'btn', onclick: addTable }, '+ Tabla al cuaderno'),
        h(
          'button',
          {
            class: 'btn',
            onclick: () => void mini.addToNotebook(this.lastSolution.seq?.title ?? 'Sucesión', []),
          },
          '+ Gráfica al cuaderno',
        ),
      ),
    )
  }

  // ---------------------------------------------------------------- cónicas

  private conicPanel(): HTMLElement {
    const mf = this.field('\\frac{x^{2}}{9}+\\frac{y^{2}}{4}=1', 'Ecuación de la cónica')
    const out = h('div', { class: 'alg-out' })
    const mini = this.miniPlot()
    const examples: Array<[string, string]> = [
      ['Elipse', '\\frac{x^{2}}{9}+\\frac{y^{2}}{4}=1'],
      ['Circunferencia', 'x^{2}+y^{2}-4x+6y-12=0'],
      ['Hipérbola', '\\frac{x^{2}}{16}-\\frac{y^{2}}{9}=1'],
      ['Parábola', 'y^{2}=8x'],
      ['Hipérbola xy = 1', 'xy=1'],
      ['Elipse girada', '5x^{2}-6xy+5y^{2}=8'],
    ]
    const run = () => {
      try {
        const r = analyzeConic(state.calc, mf.value)
        this.result('conic', out, {
          title: r.name,
          problem: [line(mf.value)],
          lines: [
            { latex: r.canonical.latex, text: r.canonical.text },
            ...r.elements.map((e) => ({
              latex: `\\text{${e.label}: }${e.latex}`,
              text: `${e.label}: ${e.text}`,
            })),
          ],
        })
        // Ventana con la misma escala en ambos ejes, centrada en la cónica.
        const xs = r.points.map((p) => p.x)
        const ys = r.points.map((p) => p.y)
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2
        const cy = (Math.min(...ys) + Math.max(...ys)) / 2
        const span = Math.max(
          8,
          (Math.max(...xs) - Math.min(...xs)) * 2.2,
          (Math.max(...ys) - Math.min(...ys)) * 2.2,
        )
        const { width, height } = mini.plot.size
        const hw = span / 2
        const hh = (hw * height) / width
        const win = { xmin: cx - hw, xmax: cx + hw, ymin: cy - hh, ymax: cy + hh }
        mini.scene.current = {
          window: win,
          functions: [],
          markers: r.points.map((p) => ({ x: p.x, y: p.y, label: p.label, color: '#24292f' })),
          lines: r.lines.map((l) => ({
            slope: l.m,
            intercept: l.b,
            x0: l.x0,
            color: l.kind === 'asymptote' ? '#8250df' : l.kind === 'axis' ? '#8c959f' : '#bc4c00',
            dashed: true,
          })),
          shade: null,
          curves: [
            {
              segments: r.curves.flatMap((c) => sampleParametric(c.x, c.y, c.t0, c.t1, win, 1200)),
              color: '#0969da',
              label: `${r.name}: ${r.canonical.text}`,
            },
          ],
        }
        mini.plot.update(mini.scene.current)
      } catch (err) {
        this.fail(out, err)
      }
    }
    mf.addEventListener('input', (e) => {
      if ((e as InputEvent).inputType === 'insertLineBreak') run()
    })
    requestAnimationFrame(() => requestAnimationFrame(run))
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'p',
        { class: 'muted' },
        'Escribe la ecuación en cualquier forma (general o canónica). Si tiene término xy (cónica girada) se giran los ejes y los resultados se dan en las coordenadas originales.',
      ),
      mf,
      h(
        'div',
        { class: 'alg-options' },
        h('button', { class: 'btn primary', onclick: run }, 'Analizar'),
        h('span', { class: 'muted' }, 'Ejemplos:'),
        ...examples.map(([label, latex]) =>
          h(
            'button',
            {
              class: 'chip',
              onclick: () => {
                mf.value = latex
                run()
              },
            },
            label,
          ),
        ),
      ),
      h('div', { class: 'conic-layout' }, out, mini.el),
      h(
        'div',
        { class: 'row-buttons' },
        h(
          'button',
          {
            class: 'btn',
            onclick: () =>
              void mini.addToNotebook(
                this.lastSolution.conic?.title ?? 'Cónica',
                this.lastSolution.conic?.lines.map((l) => ({ label: '', text: l.text })) ?? [],
              ),
          },
          '+ Gráfica al cuaderno',
        ),
      ),
    )
  }

  // ---------------------------------------------------------------- simbólico

  private symbolicPanel(): HTMLElement {
    const mf = this.field('\\left(x+1\\right)^{2}\\cdot\\sin\\left(x\\right)', 'Expresión')
    const variable = this.numberInput('x', 'Variable', 'num short')
    const out = h('div', { class: 'alg-out' })
    const run = (op: 'deriv' | 'integ' | 'simp' | 'expand' | 'solve') => {
      try {
        const latex = mf.value
        const v = variable.value.trim() || 'x'
        const expr = state.calc.translate(latex)
        const vL = v.replace(/_(\w+)/, '_{$1}')
        if (op === 'solve') {
          const rel = splitRelation(expr)
          if (!rel || rel.op !== '=')
            throw new CalcError('Para despejar escribe una ecuación con «=»')
          const sols = symSolveFor(rel.lhs, rel.rhs, v)
          this.result('sym', out, {
            title: `Despejar ${v}`,
            problem: [line(latex)],
            lines: sols.map((r) => ({ latex: `${vL}=${r.latex}`, text: `${v} = ${r.text}` })),
          })
          return
        }
        if (splitRelation(expr))
          throw new CalcError('Escribe una expresión sin «=» (para ecuaciones usa Despejar)')
        const titles = {
          deriv: `Derivada respecto a ${v}`,
          integ: `Integral indefinida respecto a ${v}`,
          simp: 'Simplificación',
          expand: 'Desarrollo',
        }
        const r =
          op === 'deriv'
            ? symDerivative(expr, v)
            : op === 'integ'
              ? symIntegral(expr, v)
              : op === 'simp'
                ? symSimplify(expr)
                : symExpand(expr)
        const lhs = {
          deriv: `\\frac{\\mathrm{d}}{\\mathrm{d}${vL}}\\left(${latex}\\right)`,
          integ: `\\int ${latex}\\,\\mathrm{d}${vL}`,
          simp: latex,
          expand: latex,
        }[op]
        this.result('sym', out, {
          title: titles[op],
          problem: [line(latex)],
          lines: [
            {
              latex: `${lhs}=${r.latex}${op === 'integ' ? '+C' : ''}`,
              text: `${r.text}${op === 'integ' ? ' + C' : ''}`,
            },
          ],
          note:
            op === 'deriv' || op === 'integ'
              ? 'Las funciones trigonométricas se derivan e integran en radianes.'
              : undefined,
        })
      } catch (err) {
        this.fail(out, err)
      }
    }
    this.derivExample = () => {
      mf.value = 'x^{3}-4x'
      variable.value = 'x'
      run('deriv')
      return true
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'p',
        { class: 'muted' },
        'Cálculo simbólico básico: derivadas; integrales de polinomios, sen, cos, exp, 1/x y ln, por partes (x·sen x, x²·eˣ, x·ln x, eˣ·sen x) y por sustitución (x·e^(x²), sen x·cos x, 2x/(x²+1)); simplificar, desarrollar y despejar ecuaciones lineales o de la forma a·x² + b = 0.',
      ),
      mf,
      h(
        'div',
        { class: 'alg-options' },
        h('label', {}, 'Variable ', variable),
        h('button', { class: 'btn primary', onclick: () => run('deriv') }, 'Derivar'),
        h('button', { class: 'btn primary', onclick: () => run('integ') }, 'Integrar'),
        h('button', { class: 'btn', onclick: () => run('simp') }, 'Simplificar'),
        h('button', { class: 'btn', onclick: () => run('expand') }, 'Desarrollar'),
        h('button', { class: 'btn', onclick: () => run('solve') }, 'Despejar'),
      ),
      out,
    )
  }

  // ---------------------------------------------------------------- base N

  private basePanel(): HTMLElement {
    const value = this.numberInput('255', 'Número', 'num wide')
    const base = h(
      'select',
      { 'aria-label': 'Base del número' },
      ...([10, 16, 2, 8] as const).map((b) =>
        h('option', { value: String(b) }, basen.BASE_NAMES[b]),
      ),
    )
    const opSel = h(
      'select',
      { 'aria-label': 'Operación' },
      ...[
        ['', '— sin operación —'],
        ['and', 'AND'],
        ['or', 'OR'],
        ['xor', 'XOR'],
        ['xnor', 'XNOR'],
        ['not', 'NOT'],
        ['neg', 'Neg (−x)'],
        ['+', '+'],
        ['-', '−'],
        ['*', '×'],
        ['/', '÷ (entera)'],
      ].map(([v, l]) => h('option', { value: v! }, l!)),
    )
    const second = this.numberInput('', 'Segundo operando', 'num wide')
    const out = h('div', { class: 'alg-out' })
    const run = () => {
      try {
        const b = Number(base.value) as basen.Base
        const a = basen.parseInBase(value.value, b)
        const op = opSel.value as basen.LogicOp | ''
        let r = a
        let problem: MathLine[] = [
          {
            latex: `\\text{${value.value}}_{${b}}`,
            text: `${value.value} (${basen.BASE_NAMES[b]})`,
          },
        ]
        if (op) {
          const unary = op === 'not' || op === 'neg'
          const bv = unary ? 0 : basen.parseInBase(second.value, b)
          r = basen.baseOp(op, a, bv)
          const label = opSel.selectedOptions[0]?.textContent ?? op
          problem = [
            {
              latex: unary
                ? `\\text{${label} } \\text{${value.value}}_{${b}}`
                : `\\text{${value.value}}_{${b}}\\ \\text{${label}}\\ \\text{${second.value}}_{${b}}`,
              text: unary
                ? `${label} ${value.value}`
                : `${value.value} ${label} ${second.value} (${basen.BASE_NAMES[b]})`,
            },
          ]
        }
        const v = basen.allBases(r)
        this.result('base', out, {
          title: op ? 'Resultado' : 'Conversión',
          problem,
          lines: [
            { latex: `\\text{DEC: } ${v.dec}`, text: `DEC: ${v.dec}` },
            { latex: `\\text{HEX: } \\texttt{${v.hex}}`, text: `HEX: ${v.hex}` },
            {
              latex: `\\text{BIN: } \\texttt{${basen.groupBinary(v.bin).replace(/ /g, '\\ ')}}`,
              text: `BIN: ${basen.groupBinary(v.bin)}`,
            },
            { latex: `\\text{OCT: } \\texttt{${v.oct}}`, text: `OCT: ${v.oct}` },
          ],
          note: 'Enteros de 32 bits con signo: los negativos se muestran en complemento a dos.',
        })
      } catch (err) {
        this.fail(out, err)
      }
    }
    for (const el of [value, second])
      el.addEventListener('keydown', (e) => (e as KeyboardEvent).key === 'Enter' && run())
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'p',
        { class: 'muted' },
        'Conversión entre decimal, hexadecimal, binario y octal, y operaciones lógicas bit a bit.',
      ),
      h(
        'div',
        { class: 'alg-options' },
        h('label', {}, 'Número ', value),
        h('label', {}, 'en ', base),
      ),
      h(
        'div',
        { class: 'alg-options' },
        h('label', {}, 'Operación ', opSel),
        h('label', {}, 'con ', second),
        h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
      ),
      out,
    )
  }
}
