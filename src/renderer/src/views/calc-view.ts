/**
 * Aplicación «Cálculo»: historial de operaciones y editor de entrada.
 */
import { MathfieldElement } from 'mathlive'
import {
  CalcError,
  expandConstants,
  fromCommaLatex,
  toCommaLatex,
  toCommaText,
  formatValue,
  type CalcResult,
  type Formatted,
} from '@engine/index'
import { newId, type CalcBlock } from '../../../notebook/model'
import { confirmLoss, h, tex, toast } from '../dom'
import { errorText } from '../error-text'
import { helpButton, openGuide } from '../guide-ui'
import { setupMathfield } from '../keypad'
import { state } from '../state'

interface Entry {
  result: CalcResult
  showAlternate: boolean
  /** Decimal de un resultado con letras, con los valores que tenían al convertirlo. */
  resolved: { value: unknown; formatted: Formatted } | null
  /** Letras de la nota «… sin valor» tal como está dibujada. */
  noted: string
}

export class CalcView {
  readonly el: HTMLElement
  readonly field: MathfieldElement
  /** Panel «Historial» del modo calculadora (las mismas operaciones, con sus acciones). */
  readonly historyPanel: HTMLElement
  private readonly list: HTMLElement
  private readonly panelList: HTMLElement
  private readonly panelCount: HTMLElement
  private readonly emptyMsg: HTMLElement
  private readonly error: HTMLElement
  private entries: Entry[] = []
  /** Operación anterior que se está recorriendo con ▲▼ (null = ninguna). */
  private recall: number | null = null
  /** Operación que dio error; su mensaje se mantiene hasta que se cambie. */
  private failed: string | null = null

  constructor() {
    this.field = new MathfieldElement()
    this.field.className = 'calc-input'
    this.field.setAttribute('aria-label', 'Expresión a calcular')
    setupMathfield(this.field)
    this.field.addEventListener('input', (e) => {
      if ((e as InputEvent).inputType === 'insertLineBreak') this.execute()
      else {
        // MathLive avisa con retraso: no se borra el error si la operación sigue siendo la misma.
        if (this.field.value !== this.failed) this.clearError()
        this.recall = null
      }
    })
    // Con coma decimal, el punto (también el del teclado numérico) escribe una coma.
    this.field.addEventListener(
      'keydown',
      (e) => {
        if (!state.comma || e.key !== '.' || e.metaKey || e.ctrlKey || e.altKey) return
        e.preventDefault()
        e.stopPropagation()
        this.field.executeCommand(['insert', '{,}', { format: 'latex' }])
      },
      { capture: true },
    )
    // ▲▼ recorren las operaciones anteriores cuando la entrada está vacía o es una recuperada.
    // En captura, para adelantarse a MathLive (que usa las flechas para moverse en fracciones).
    this.field.addEventListener(
      'keydown',
      (e) => {
        if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || e.shiftKey || e.metaKey) return
        if (this.recallStep(e.key === 'ArrowUp' ? -1 : 1)) {
          e.preventDefault()
          e.stopPropagation()
        }
      },
      { capture: true },
    )
    this.field.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.field.value = ''
        e.preventDefault()
      }
    })

    this.list = h('div', { class: 'history', role: 'log', 'aria-live': 'polite' })
    this.error = h('div', { class: 'calc-error', role: 'alert' })
    const empty = h(
      'div',
      { class: 'history-empty' },
      h('p', {}, 'Escribe una operación y pulsa EXE, = o Enter.'),
      h('p', { class: 'muted only-basic' }, 'Ejemplos: 25 + 17 · 7 ÷ 2 · 1/2 + 1/4 · 20 % × 50'),
      h(
        'p',
        { class: 'muted only-scientific' },
        'Ejemplos: 1/3 + 1/6 · √2 · sen(30) · 5 → A · ∫ de 0 a 3 de x² dx',
      ),
    )
    this.emptyMsg = empty
    this.list.append(empty)

    this.panelList = h('div', { class: 'hist-list' })
    this.panelCount = h('span', { class: 'badge' })
    this.historyPanel = h(
      'aside',
      { class: 'hist-panel', 'aria-label': 'Historial' },
      h(
        'header',
        { class: 'hist-head' },
        h('h2', {}, 'Historial'),
        this.panelCount,
        h('span', { class: 'spacer' }),
        h('button', { class: 'btn small', onclick: () => this.askClear() }, 'Borrar'),
      ),
      this.panelList,
      h('p', { class: 'hist-empty muted' }, 'No hay operaciones en el historial.'),
    )

    this.el = h(
      'section',
      { class: 'view calc-view' },
      this.list,
      h(
        'div',
        { class: 'calc-entry' },
        h('div', { class: 'calc-field-wrap' }, this.field, this.error),
        h(
          'button',
          { class: 'btn primary exe', onclick: () => this.execute() },
          ...this.byKind('EXE', '='),
        ),
        helpButton('calc', () => (state.basic ? state.basicHelp?.() : this.help())),
      ),
    )
    state.on('angle', () => this.field.focus())
    state.on('format', () => {
      this.entries.forEach((e, i) => {
        e.result = state.calc.reformat(e.result)
        if (e.resolved) e.resolved.formatted = formatValue(e.resolved.value)
        this.rerender(i)
      })
    })
    this.updateCount()
  }

  /** Texto para el teclado científico y para el de primaria (se muestra uno por CSS). */
  private byKind(scientific: string, basic: string): HTMLElement[] {
    return [
      h('span', { class: 'only-scientific' }, scientific),
      h('span', { class: 'only-basic' }, basic),
    ]
  }

  /** Lo escrito en la entrada, siempre con punto decimal. */
  private get input(): string {
    const v = this.field.value
    return state.comma ? fromCommaLatex(v) : v
  }

  private set input(latex: string) {
    this.field.value = this.latex(latex)
  }

  /** LaTeX tal como se muestra (con coma decimal si está activa). */
  private latex(s: string): string {
    return state.comma ? toCommaLatex(s) : s
  }

  /** Activa o quita la coma decimal, conservando lo que se estuviera escribiendo. */
  setComma(on: boolean): void {
    if (on === state.comma) return
    const draft = this.input
    state.comma = on
    MathfieldElement.decimalSeparator = on ? ',' : '.'
    this.input = draft
    this.clearError()
    this.entries.forEach((_, i) => this.rerender(i))
  }

  private clearError(): void {
    this.failed = null
    this.error.textContent = ''
  }

  focus(): void {
    requestAnimationFrame(() => this.field.focus())
  }

  private help(): void {
    const example = (title: string, hint: string, latex: string) => ({
      title,
      hint,
      run: () => {
        // Se conserva lo que se estuviera escribiendo.
        const draft = this.field.value
        this.field.value = latex
        this.execute()
        this.field.value = draft
        return true
      },
    })
    openGuide('calc', [
      example(
        'Suma de fracciones: 1/3 + 1/6',
        'El resultado sale como fracción; «S⇔D» lo pasa a decimal.',
        '\\frac{1}{3}+\\frac{1}{6}',
      ),
      example(
        'Sumar con π: 2π + 3π',
        'Da 5π. Pulsa «S⇔D» o haz clic en el resultado para verlo como decimal.',
        '2\\pi+3\\pi',
      ),
      example(
        'Seno de 30°',
        'Con el signo de grados da 1/2, tanto en DEG como en RAD.',
        '\\operatorname{sen}\\left(30^{\\circ}\\right)',
      ),
      example(
        'Integral de x² entre 0 y 3',
        'Es el área bajo la curva. La plantilla ∫ está en la pestaña f(x).',
        '\\int_{0}^{3}x^{2}\\,dx',
      ),
    ])
  }

  execute(): void {
    const latex = this.input.trim()
    if (!latex) return
    try {
      const result = state.calc.evaluate(latex, { symbolic: !state.basic })
      // En primaria, 7 ÷ 2 da 3.5; la fracción solo sale si se escribió con fracciones.
      const asDecimal =
        state.basic &&
        result.alternate !== null &&
        result.display.latex.includes('\\frac') &&
        !latex.includes('\\frac')
      // Una letra puede haber recibido valor: se actualizan las notas «k sin valor».
      this.entries.forEach((e, i) => {
        // Solo las que cambian: un lector de pantalla lee lo que se dibuja de nuevo.
        if (this.missingNote(e) !== e.noted) this.rerender(i)
      })
      this.entries.push({ result, showAlternate: asDecimal, resolved: null, noted: '' })
      this.renderEntry(this.entries[this.entries.length - 1]!)
      this.field.value = ''
      this.clearError()
      this.recall = null
    } catch (err) {
      this.failed = this.field.value
      this.error.textContent = errorText(err instanceof CalcError ? err.message : '', state.comma)
    }
  }

  /** S⇔D sobre el último resultado. */
  toggleLast(): void {
    const last = this.entries[this.entries.length - 1]
    if (!last) return toast('Primero calcula algo con EXE')
    this.toggle(last)
  }

  /** Cambia un resultado entre símbolo o fracción y decimal (tecla S⇔D o clic). */
  private toggle(entry: Entry): void {
    const r = entry.result
    if (r.unset.length) {
      if (!entry.showAlternate) {
        try {
          entry.resolved = state.calc.resolve(r)
        } catch (err) {
          return toast(err instanceof CalcError ? err.message : 'No se pudo calcular', 'error')
        }
      }
    } else if (!r.alternate) {
      return toast(
        Number.isInteger(r.value)
          ? 'El resultado es un número entero: no cambia'
          : 'Este resultado no se puede escribir como una fracción sencilla',
      )
    }
    entry.showAlternate = !entry.showAlternate
    this.rerender(this.entries.indexOf(entry))
  }

  /** Número de operaciones del historial. */
  get count(): number {
    return this.entries.length
  }

  /** Botón «Borrar» del panel. */
  private askClear(): void {
    if (this.entries.length && !confirmLoss('¿Borrar el historial?', 'la lista de operaciones'))
      return
    this.clear()
  }

  /** Vacía el historial. */
  clear(): void {
    this.entries = []
    this.recall = null
    this.list.replaceChildren(this.emptyMsg)
    this.panelList.replaceChildren()
    this.updateCount()
    this.focus()
  }

  /** Pone en la entrada la operación anterior (-1) o siguiente (+1); false si no aplica. */
  private recallStep(dir: -1 | 1): boolean {
    const n = this.entries.length
    if (!n) return false
    const value = this.input.trim()
    const recalled = this.recall !== null && value === this.entries[this.recall]!.result.input
    if (value && !recalled) return false
    if (this.recall === null || !recalled) {
      if (dir === 1) return false
      this.recall = n - 1
    } else {
      const next = this.recall + dir
      if (next >= n) {
        this.recall = null
        this.field.value = ''
        return true
      }
      this.recall = Math.max(0, next)
    }
    this.input = this.entries[this.recall]!.result.input
    this.field.executeCommand('moveToMathfieldEnd')
    return true
  }

  private renderEntry(entry: Entry): void {
    this.emptyMsg.remove()
    this.list.append(this.entryEl(entry))
    this.list.scrollTop = this.list.scrollHeight
    this.panelList.append(this.entryEl(entry))
    this.panelList.scrollTop = this.panelList.scrollHeight
    this.updateCount()
  }

  /** Vuelve a dibujar la operación i en la pantalla y en el panel (tras S⇔D). */
  private rerender(i: number): void {
    const entry = this.entries[i]!
    this.list.children[i]?.replaceWith(this.entryEl(entry))
    this.panelList.children[i]?.replaceWith(this.entryEl(entry))
  }

  private updateCount(): void {
    const n = this.entries.length
    this.panelCount.textContent = String(n)
    this.historyPanel.classList.toggle('is-empty', n === 0)
  }

  private shown(entry: Entry) {
    const other = entry.resolved?.formatted ?? entry.result.alternate
    return entry.showAlternate && other ? other : entry.result.display
  }

  private entryEl(entry: Entry): HTMLElement {
    const r = entry.result
    const shown = this.shown(entry)
    const missing = this.missingNote(entry)
    entry.noted = missing
    const el = h(
      'div',
      { class: 'entry' },
      h('div', {
        class: 'entry-input',
        title: 'Clic para reutilizar',
        html: tex(this.latex(r.input)),
        onclick: () => {
          this.input = r.input
          this.field.focus()
        },
      }),
      h(
        'div',
        { class: 'entry-result' },
        r.assigned ? h('span', { class: 'assigned' }, `${r.assigned} =`) : null,
        this.resultEl(entry, shown),
      ),
      missing ? h('div', { class: 'entry-unset' }, `${missing} sin valor`) : null,
      h(
        'div',
        { class: 'entry-actions' },
        h(
          'button',
          {
            class: 'chip',
            title: 'Copiar resultado',
            onclick: () => {
              void navigator.clipboard.writeText(state.comma ? toCommaText(shown.text) : shown.text)
              toast('Resultado copiado')
            },
          },
          'Copiar',
        ),
        h(
          'button',
          {
            class: 'chip',
            title: 'Añadir este cálculo al cuaderno',
            onclick: () => {
              state.addBlock(this.toBlock(entry))
              toast('Añadido al cuaderno')
            },
          },
          '+ Cuaderno',
        ),
      ),
    )
    return el
  }

  /** Letras que le faltan a lo que se muestra: «k», «n, s» o nada. */
  private missingNote(entry: Entry): string {
    return entry.showAlternate ? '' : state.calc.missing(entry.result).join(', ')
  }

  /** El resultado; si tiene otra forma, es un botón que lo convierte. */
  private resultEl(entry: Entry, shown: Formatted): HTMLElement {
    const html = tex(this.latex(shown.latex))
    if (!entry.result.alternate && !entry.result.unset.length) return h('span', { html })
    return h('button', {
      class: 'entry-toggle',
      type: 'button',
      // KaTeX oculta la fórmula a los lectores de pantalla: el nombre incluye el resultado.
      'aria-label': `${state.comma ? toCommaText(shown.text) : shown.text}. Cambiar entre símbolo o fracción y decimal`,
      title: 'Clic para cambiar entre símbolo o fracción y decimal',
      html,
      onclick: (e) => {
        const list = (e.currentTarget as HTMLElement).closest('.entry')!.parentElement!
        this.toggle(entry)
        // La operación se dibuja de nuevo: el foco vuelve al mismo resultado.
        const row = list.children[this.entries.indexOf(entry)]
        row?.querySelector<HTMLElement>('.entry-toggle')?.focus({ preventScroll: true })
      },
    })
  }

  private toBlock(entry: Entry): CalcBlock {
    const r = entry.result
    const shown = this.shown(entry)
    const value = entry.showAlternate && entry.resolved ? entry.resolved.value : r.value
    return {
      id: newId(),
      type: 'calc',
      latex: expandConstants(r.input),
      expr: r.expr,
      resultLatex: shown.latex,
      resultText: shown.text,
      resultValue: typeof value === 'number' ? value : null,
      angle: state.angle,
    }
  }
}
