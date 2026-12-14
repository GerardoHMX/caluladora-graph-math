/**
 * Aplicación «Cálculo»: historial de operaciones y editor de entrada.
 */
import { MathfieldElement } from 'mathlive'
import { CalcError, type CalcResult } from '@engine/index'
import { newId, type CalcBlock } from '../../../notebook/model'
import { h, tex, toast } from '../dom'
import { setupMathfield } from '../keypad'
import { state } from '../state'

interface Entry {
  result: CalcResult
  showAlternate: boolean
}

export class CalcView {
  readonly el: HTMLElement
  readonly field: MathfieldElement
  private readonly list: HTMLElement
  private readonly error: HTMLElement
  private entries: Entry[] = []

  constructor() {
    this.field = new MathfieldElement()
    this.field.className = 'calc-input'
    this.field.setAttribute('aria-label', 'Expresión a calcular')
    setupMathfield(this.field)
    this.field.addEventListener('input', (e) => {
      if ((e as InputEvent).inputType === 'insertLineBreak') this.execute()
      else this.error.textContent = ''
    })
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
      h('p', {}, 'Escribe una operación y pulsa EXE (o Enter).'),
      h(
        'p',
        { class: 'muted' },
        'Ejemplos: 1/3 + 1/6 · √2 · sen(30) · 5 → A · ∫ de 0 a 3 de x² dx',
      ),
    )
    this.list.append(empty)

    this.el = h(
      'section',
      { class: 'view calc-view' },
      this.list,
      h(
        'div',
        { class: 'calc-entry' },
        h('div', { class: 'calc-field-wrap' }, this.field, this.error),
        h('button', { class: 'btn primary exe', onclick: () => this.execute() }, 'EXE'),
      ),
    )
    state.on('angle', () => this.field.focus())
  }

  focus(): void {
    requestAnimationFrame(() => this.field.focus())
  }

  execute(): void {
    const latex = this.field.value.trim()
    if (!latex) return
    try {
      const result = state.calc.evaluate(latex)
      this.entries.push({ result, showAlternate: false })
      this.renderEntry(this.entries[this.entries.length - 1]!)
      this.field.value = ''
      this.error.textContent = ''
    } catch (err) {
      this.error.textContent = err instanceof CalcError ? err.message : 'Error inesperado'
    }
  }

  /** S⇔D sobre el último resultado. */
  toggleLast(): void {
    const last = this.entries[this.entries.length - 1]
    if (!last?.result.alternate) return
    last.showAlternate = !last.showAlternate
    this.list.lastElementChild?.replaceWith(this.entryEl(last))
  }

  private renderEntry(entry: Entry): void {
    this.list.querySelector('.history-empty')?.remove()
    this.list.append(this.entryEl(entry))
    this.list.scrollTop = this.list.scrollHeight
  }

  private shown(entry: Entry) {
    return entry.showAlternate && entry.result.alternate
      ? entry.result.alternate
      : entry.result.display
  }

  private entryEl(entry: Entry): HTMLElement {
    const r = entry.result
    const shown = this.shown(entry)
    const el = h(
      'div',
      { class: 'entry' },
      h('div', {
        class: 'entry-input',
        title: 'Clic para reutilizar',
        html: tex(r.input),
        onclick: () => {
          this.field.value = r.input
          this.field.focus()
        },
      }),
      h(
        'div',
        { class: 'entry-result' },
        r.assigned ? h('span', { class: 'assigned' }, `${r.assigned} =`) : null,
        h('span', { html: tex(shown.latex) }),
      ),
      h(
        'div',
        { class: 'entry-actions' },
        r.alternate
          ? h(
              'button',
              {
                class: 'chip',
                title: 'Cambiar entre fracción y decimal',
                onclick: () => {
                  entry.showAlternate = !entry.showAlternate
                  el.replaceWith(this.entryEl(entry))
                },
              },
              'S⇔D',
            )
          : null,
        h(
          'button',
          {
            class: 'chip',
            title: 'Copiar resultado',
            onclick: () => {
              void navigator.clipboard.writeText(shown.text)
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

  private toBlock(entry: Entry): CalcBlock {
    const r = entry.result
    const shown = this.shown(entry)
    return {
      id: newId(),
      type: 'calc',
      latex: r.input,
      expr: r.expr,
      resultLatex: shown.latex,
      resultText: shown.text,
      resultValue: typeof r.value === 'number' ? r.value : null,
      angle: state.angle,
    }
  }
}
