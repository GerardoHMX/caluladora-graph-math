/**
 * Aplicación «Herramientas»: matemáticas financieras, constantes físicas y conversión de
 * unidades (spec §21, §22).
 */
import {
  CONSTANTS,
  constCommand,
  convertUnit,
  exactNumber,
  finance,
  UNIT_CATEGORIES,
  MATH_CONSTANTS,
  type PhysConstant,
} from '@engine/index'
import { newId, type MathLine, type SolutionBlock, type TableBlock } from '../../../notebook/model'
import type { ToolsLoad } from '../cases'
import { h, tex, toast } from '../dom'
import { errorText } from '../error-text'
import { casesButton, helpButton, openGuide, tourViews } from '../guide-ui'
import { fmt, fmtExact } from '../pretty'
import { state } from '../state'

type Section = 'fin' | 'const' | 'units'
type FinSection = 'interest' | 'tvm' | 'amort' | 'flows' | 'rates'

const money = (v: number) =>
  v.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = (v: number, d = 4) => `${Number((v * 100).toPrecision(d + 2))}%`
/** Para LaTeX: «%» escapado (si no, inicia un comentario) y comas de miles sin espacio. */
const L = (t: string) => t.replace(/%/g, '\\%').replace(/,/g, '{,}')

export class ToolsView {
  readonly el: HTMLElement
  private readonly nav: HTMLElement
  private readonly body: HTMLElement
  private readonly panels: Record<Section, HTMLElement>
  /** Ejemplos de la ayuda (los definen los paneles). */
  private interestExample = () => {}
  private loanExample: (c: { n: string; rate: string; amount: string }) => void = () => {}
  private unitsExample: (c: { category: string; value: string; from: string; to: string }) => void =
    () => {}

  constructor() {
    this.nav = h('nav', { class: 'alg-nav', role: 'tablist' })
    this.body = h('div', { class: 'alg-body' })
    this.panels = {
      fin: this.financePanel(),
      const: this.constantsPanel(),
      units: this.unitsPanel(),
    }
    this.el = h('section', { class: 'view algebra-view tools-view' }, this.nav, this.body)
    this.show('const')
    tourViews.tools = (view) => this.show(view as Section)
  }

  private loadCase(c: ToolsLoad): boolean {
    if (c.kind === 'loan') {
      this.show('fin')
      this.loanExample(c)
    } else if (c.kind === 'units') {
      this.show('units')
      this.unitsExample(c)
    } else {
      const light = constCommand(CONSTANTS.find((k) => k.id === 'c')!)
      state.insertIntoCalc?.(`\\frac{${c.meters}}{\\${light}}`, true)
    }
    return true
  }

  private help(): void {
    openGuide('tools', [
      {
        title: 'Energía de un electrón: E = m·c²',
        hint: 'Con símbolos de constantes. Pulsa EXE para ver el resultado en joules.',
        run: () => {
          const cmd = (id: string) => `\\${constCommand(CONSTANTS.find((c) => c.id === id)!)}`
          state.insertIntoCalc?.(`${cmd('me')}\\cdot${cmd('c')}^{2}`, true)
          return true
        },
      },
      {
        title: 'Interés de un ahorro',
        hint: '$10,000 al 12% anual durante 2 años: compara interés simple y compuesto.',
        run: () => {
          this.show('fin')
          this.interestExample()
          return true
        },
      },
      {
        title: 'De 100 km/h a m/s',
        hint: 'La conversión más común en física.',
        run: () => {
          this.show('units')
          this.unitsExample({ category: 'speed', value: '100', from: 'kmh', to: 'ms' })
          return true
        },
      },
    ])
  }

  show(s: Section): void {
    const labels: Record<Section, string> = {
      const: 'Constantes',
      fin: 'Finanzas',
      units: 'Unidades',
    }
    this.nav.replaceChildren(
      ...(Object.keys(labels) as Section[]).map((id) =>
        h(
          'button',
          {
            class: `alg-tab ${id === s ? 'active' : ''}`,
            role: 'tab',
            onclick: () => this.show(id),
          },
          labels[id],
        ),
      ),
      h('span', { class: 'spacer' }),
      h(
        'span',
        { class: 'help-group' },
        casesButton('tools', (c) => this.loadCase(c)),
        helpButton('tools', () => this.help()),
      ),
    )
    this.body.replaceChildren(this.panels[s])
  }

  // ---------------------------------------------------------------- utilidades

  private num(label: string, value: string, cls = 'num'): HTMLInputElement {
    return h('input', { class: cls, type: 'text', value, 'aria-label': label, spellcheck: 'false' })
  }

  private val(inp: HTMLInputElement): number {
    // Solo se quitan las comas de miles (10,000). «2,5» da error en vez de calcularse como 25.
    const text = inp.value.replace(/(?<![\d.,])\d{1,3}(?:,\d{3})+(?![\d,])/g, (m) =>
      m.replace(/,/g, ''),
    )
    return state.calc.evaluateNumber(text || '0')
  }

  private resultCard(
    out: HTMLElement,
    block: Omit<SolutionBlock, 'id' | 'type' | 'angle'>,
    extra?: HTMLElement,
    table?: TableBlock,
  ): void {
    const sol: SolutionBlock = { ...block, id: newId(), type: 'solution', angle: state.angle }
    out.replaceChildren(
      h(
        'div',
        { class: 'alg-result' },
        h('div', { class: 'res-title' }, sol.title),
        ...sol.problem.map((l) => h('div', { class: 'res-problem' }, l.text)),
        ...sol.lines.map((l) => h('div', { class: 'res-line small', html: tex(l.latex, true) })),
        sol.note ? h('p', { class: 'muted' }, sol.note) : null,
        extra ?? null,
        h(
          'div',
          { class: 'row-buttons' },
          h(
            'button',
            {
              class: 'btn',
              onclick: () => {
                void navigator.clipboard.writeText(
                  [
                    sol.title,
                    ...sol.problem.map((l) => l.text),
                    ...sol.lines.map((l) => l.text),
                  ].join('\n'),
                )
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
                if (table) state.addBlock({ ...table, id: newId() })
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
    out.replaceChildren(
      h('p', { class: 'calc-error' }, errorText(err instanceof Error ? err.message : '')),
    )
  }

  // ---------------------------------------------------------------- finanzas

  private financePanel(): HTMLElement {
    const sub = h('div', { class: 'fin-nav' })
    const holder = h('div', {})
    const out = h('div', { class: 'alg-out' })
    const panels: Record<FinSection, HTMLElement> = {
      interest: this.interestPanel(out),
      tvm: this.tvmPanel(out),
      amort: this.amortPanel(out),
      flows: this.flowsPanel(out),
      rates: this.ratesPanel(out),
    }
    const labels: Record<FinSection, string> = {
      interest: 'Interés simple y compuesto',
      tvm: 'Valor del dinero (TVM)',
      amort: 'Préstamo y amortización',
      flows: 'VPN y TIR',
      rates: 'Conversión de tasas',
    }
    const show = (s: FinSection) => {
      sub.replaceChildren(
        ...(Object.keys(labels) as FinSection[]).map((id) =>
          h(
            'button',
            { class: `alg-tab ${id === s ? 'active' : ''}`, onclick: () => show(id) },
            labels[id],
          ),
        ),
      )
      holder.replaceChildren(panels[s])
      out.replaceChildren()
    }
    show('interest')
    const example = this.interestExample
    const loan = this.loanExample
    this.loanExample = (c) => {
      show('tvm')
      loan(c)
    }
    this.interestExample = () => {
      show('interest')
      example()
    }
    return h('div', { class: 'alg-panel wide' }, sub, holder, out)
  }

  private interestPanel(out: HTMLElement): HTMLElement {
    const P = this.num('Capital', '10000')
    const r = this.num('Tasa anual (%)', '12')
    const t = this.num('Tiempo (años)', '2')
    const m = h(
      'select',
      { 'aria-label': 'Capitalización' },
      ...[
        ['1', 'anual'],
        ['2', 'semestral'],
        ['4', 'trimestral'],
        ['12', 'mensual'],
        ['365', 'diaria'],
        ['inf', 'continua'],
      ].map(([v, l]) => h('option', { value: v!, selected: v === '12' }, l!)),
    )
    const run = () => {
      try {
        const p = this.val(P)
        const rate = this.val(r) / 100
        const years = this.val(t)
        const mm = m.value === 'inf' ? Infinity : Number(m.value)
        const s = finance.simpleInterest(p, rate, years)
        const c = finance.compoundInterest(p, rate, years, mm)
        const capLabel = m.selectedOptions[0]?.textContent ?? ''
        this.resultCard(out, {
          title: 'Interés simple y compuesto',
          problem: [
            {
              latex: '',
              text: `Capital ${money(p)}, tasa ${fmt(rate * 100)}% anual, ${fmtExact(years)} años, capitalización ${capLabel}`,
            },
          ],
          lines: [
            {
              latex: `\\text{Simple: } I=P\\cdot r\\cdot t=${L(money(s.interest))},\\quad F=${L(money(s.future))}`,
              text: `Interés simple: I = ${money(s.interest)}, monto F = ${money(s.future)}`,
            },
            {
              latex:
                mm === Infinity
                  ? `\\text{Compuesto continuo: } F=P\\,e^{rt}=${money(c.future)}`
                  : `\\text{Compuesto: } F=P\\left(1+\\tfrac{r}{${mm}}\\right)^{${mm}t}=${money(c.future)}`,
              text: `Interés compuesto (${capLabel}): F = ${money(c.future)}, interés = ${money(c.interest)}`,
            },
            {
              latex: `\\text{Interés compuesto ganado: }${L(money(c.interest))}`,
              text: `Diferencia compuesto − simple: ${money(c.interest - s.interest)}`,
            },
            {
              latex: `\\text{Tasa efectiva anual: }${L(pct(finance.effectiveRate(rate, mm)))}`,
              text: `Tasa efectiva anual: ${pct(finance.effectiveRate(rate, mm))}`,
            },
          ],
        })
      } catch (err) {
        this.fail(out, err)
      }
    }
    this.interestExample = () => {
      P.value = '10000'
      r.value = '12'
      t.value = '2'
      m.value = '12'
      run()
    }
    return h(
      'div',
      { class: 'alg-options' },
      h('label', {}, 'Capital ', P),
      h('label', {}, 'Tasa anual % ', r),
      h('label', {}, 'Años ', t),
      h('label', {}, 'Capitalización ', m),
      h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
    )
  }

  private tvmPanel(out: HTMLElement): HTMLElement {
    const fields: Array<[finance.TvmUnknown, string, string]> = [
      ['n', 'N (periodos)', '12'],
      ['i', 'I% por periodo', '1'],
      ['pv', 'VP (valor presente)', '100000'],
      ['pmt', 'PAGO por periodo', ''],
      ['fv', 'VF (valor futuro)', '0'],
    ]
    const inputs = new Map<finance.TvmUnknown, HTMLInputElement>()
    let unknown: finance.TvmUnknown = 'pmt'
    const due = h(
      'select',
      { 'aria-label': 'Momento del pago' },
      h('option', { value: '0' }, 'Pago al final (vencida)'),
      h('option', { value: '1' }, 'Pago al inicio (anticipada)'),
    )
    const rows = h('div', { class: 'tvm-grid' })
    const render = () => {
      rows.replaceChildren(
        ...fields.map(([k, label, def]) => {
          const inp = inputs.get(k) ?? this.num(label, def)
          inputs.set(k, inp)
          inp.disabled = k === unknown
          if (k === unknown) inp.value = ''
          return h(
            'label',
            { class: `tvm-row ${k === unknown ? 'is-unknown' : ''}` },
            h('input', {
              type: 'radio',
              name: 'tvm-unknown',
              checked: k === unknown,
              'aria-label': `Calcular ${label}`,
              onchange: () => ((unknown = k), render()),
            }),
            h('span', {}, label),
            inp,
          )
        }),
      )
    }
    render()
    const run = () => {
      try {
        const input: finance.TvmInput = { due: Number(due.value) as 0 | 1 }
        for (const [k] of fields) {
          if (k === unknown) continue
          const v = this.val(inputs.get(k)!)
          input[k] = k === 'i' ? v / 100 : v
        }
        const res = finance.solveTvm(unknown, input)
        const shown = unknown === 'i' ? res * 100 : res
        inputs.get(unknown)!.value = String(Number(shown.toPrecision(10)))
        const label = fields.find(([k]) => k === unknown)![1]
        this.resultCard(out, {
          title: `Valor del dinero en el tiempo: ${label}`,
          problem: [
            {
              latex: '',
              text:
                fields
                  .filter(([k]) => k !== unknown)
                  .map(([k, l]) => `${l.split(' ')[0]} = ${inputs.get(k)!.value || '0'}`)
                  .join(', ') + `; ${due.selectedOptions[0]?.textContent}`,
            },
          ],
          lines: [
            {
              latex: `\\text{${label.split(' ')[0]}}=${unknown === 'i' ? `${fmt(shown)}\\%` : unknown === 'n' ? fmt(shown) : L(money(shown))}`,
              text: `${label} = ${unknown === 'i' ? `${fmt(shown)}%` : unknown === 'n' ? fmt(shown) : money(shown)}`,
            },
          ],
          note: 'Convención de signos: lo que recibes es positivo y lo que pagas, negativo (p. ej. un préstamo: VP > 0, PAGO < 0).',
        })
      } catch (err) {
        this.fail(out, err)
      }
    }
    this.loanExample = ({ n, rate, amount }) => {
      unknown = 'pmt'
      due.value = '0'
      render()
      inputs.get('n')!.value = n
      inputs.get('i')!.value = rate
      inputs.get('pv')!.value = amount
      inputs.get('fv')!.value = '0'
      run()
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'p',
        { class: 'muted' },
        'Marca la incógnita y llena las otras cuatro. Sirve para anualidades, ahorros, préstamos e inversiones.',
      ),
      rows,
      h(
        'div',
        { class: 'alg-options' },
        due,
        h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
      ),
    )
  }

  private amortPanel(out: HTMLElement): HTMLElement {
    const P = this.num('Monto', '100000')
    const rate = this.num('Tasa anual %', '12')
    const years = this.num('Plazo en años', '1')
    const freq = h(
      'select',
      { 'aria-label': 'Pagos por año' },
      ...[
        ['12', 'mensuales'],
        ['24', 'quincenales'],
        ['52', 'semanales'],
        ['4', 'trimestrales'],
        ['2', 'semestrales'],
        ['1', 'anuales'],
      ].map(([v, l]) => h('option', { value: v! }, l!)),
    )
    const method = h(
      'select',
      { 'aria-label': 'Sistema' },
      h('option', { value: 'frances' }, 'Francés (cuota fija)'),
      h('option', { value: 'aleman' }, 'Alemán (amortización fija)'),
    )
    const run = () => {
      try {
        const p = this.val(P)
        const perYear = Number(freq.value)
        const n = Math.round(this.val(years) * perYear)
        const i = this.val(rate) / 100 / perYear
        const a = finance.amortization(p, i, n, method.value as 'frances' | 'aleman')
        const table: TableBlock = {
          id: newId(),
          type: 'table',
          title: `Tabla de amortización (${method.selectedOptions[0]?.textContent}, ${n} pagos ${freq.selectedOptions[0]?.textContent})`,
          columns: ['Periodo', 'Pago', 'Interés', 'Capital', 'Saldo'].map((header) => ({
            header,
            expr: null,
          })),
          rows: a.rows.map((r) => [
            r.period,
            round2(r.payment),
            round2(r.interest),
            round2(r.principal),
            round2(r.balance),
          ]),
          angle: state.angle,
        }
        const htmlTable = h(
          'div',
          { class: 'amort-wrap' },
          h(
            'table',
            { class: 'values' },
            h('thead', {}, h('tr', {}, ...table.columns.map((c) => h('th', {}, c.header)))),
            h(
              'tbody',
              {},
              ...a.rows.map((r) =>
                h(
                  'tr',
                  {},
                  h('td', {}, String(r.period)),
                  ...[r.payment, r.interest, r.principal, r.balance].map((v) =>
                    h('td', {}, money(v)),
                  ),
                ),
              ),
            ),
          ),
        )
        this.resultCard(
          out,
          {
            title: 'Préstamo y amortización',
            problem: [
              {
                latex: '',
                text: `Monto ${money(p)}, tasa ${fmtExact(this.val(rate))}% anual, ${n} pagos ${freq.selectedOptions[0]?.textContent} (tasa por periodo ${pct(i)})`,
              },
            ],
            lines: [
              {
                latex: `\\text{${method.value === 'frances' ? 'Pago fijo' : 'Primer pago'}: }${L(money(a.firstPayment))}`,
                text: `${method.value === 'frances' ? 'Pago fijo' : 'Primer pago'}: ${money(a.firstPayment)}`,
              },
              {
                latex: `\\text{Total pagado: }${L(money(a.totalPaid))}`,
                text: `Total pagado: ${money(a.totalPaid)}`,
              },
              {
                latex: `\\text{Intereses totales: }${L(money(a.totalInterest))}`,
                text: `Intereses totales: ${money(a.totalInterest)}`,
              },
            ],
          },
          htmlTable,
          table,
        )
      } catch (err) {
        this.fail(out, err)
      }
    }
    return h(
      'div',
      { class: 'alg-options' },
      h('label', {}, 'Monto ', P),
      h('label', {}, 'Tasa anual % ', rate),
      h('label', {}, 'Años ', years),
      h('label', {}, 'Pagos ', freq),
      method,
      h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
    )
  }

  private flowsPanel(out: HTMLElement): HTMLElement {
    const flows = h('textarea', {
      class: 'flows',
      rows: 6,
      'aria-label': 'Flujos de caja',
      spellcheck: 'false',
    })
    flows.value = '-1000\n300\n400\n500'
    const rate = this.num('Tasa de descuento %', '10')
    const run = () => {
      try {
        const cf = flows.value
          .split(/[\n;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
          .map((s) => state.calc.evaluateNumber(s.replace(/,/g, '')))
        const r = this.val(rate) / 100
        const v = finance.npv(r, cf)
        let tir: number | null = null
        try {
          tir = finance.irr(cf)
        } catch {
          tir = null
        }
        const pb = finance.payback(cf)
        const lines: MathLine[] = [
          {
            latex: `\\text{VPN al }${fmt(r * 100)}\\%=${L(money(v))}`,
            text: `VPN al ${fmt(r * 100)}% = ${money(v)}`,
          },
          tir !== null
            ? { latex: `\\text{TIR}=${L(pct(tir))}`, text: `TIR = ${pct(tir)}` }
            : { latex: '\\text{TIR: no existe}', text: 'TIR: no existe para estos flujos' },
          pb !== null
            ? {
                latex: `\\text{Recuperación: }${fmt(pb, 4)}\\text{ periodos}`,
                text: `Periodo de recuperación: ${fmt(pb, 4)} periodos`,
              }
            : { latex: '\\text{No se recupera la inversión}', text: 'No se recupera la inversión' },
        ]
        this.resultCard(out, {
          title: 'Evaluación de flujos de caja',
          problem: [
            {
              latex: '',
              text: `Flujos CF₀…CF${cf.length - 1}: ${cf.map((x) => money(x)).join('; ')}`,
            },
          ],
          lines,
          note:
            v >= 0
              ? 'VPN ≥ 0: el proyecto es rentable a esa tasa.'
              : 'VPN < 0: el proyecto no alcanza la tasa exigida.',
        })
      } catch (err) {
        this.fail(out, err)
      }
    }
    return h(
      'div',
      { class: 'alg-options top' },
      h('label', { class: 'col' }, 'Flujos (CF₀ primero, uno por línea)', flows),
      h(
        'div',
        { class: 'col' },
        h('label', {}, 'Tasa de descuento % ', rate),
        h('button', { class: 'btn primary', onclick: run }, 'Calcular'),
      ),
    )
  }

  private ratesPanel(out: HTMLElement): HTMLElement {
    const nominal = this.num('Tasa nominal %', '12')
    const m = this.num('Capitalizaciones por año', '12')
    const effective = this.num('Tasa efectiva %', '')
    const run = () => {
      try {
        const mm = this.val(m)
        if (effective.value.trim()) {
          const e = this.val(effective) / 100
          const n = finance.nominalRate(e, mm)
          nominal.value = String(Number((n * 100).toPrecision(10)))
        }
        const n = this.val(nominal) / 100
        const e = finance.effectiveRate(n, mm)
        effective.value = String(Number((e * 100).toPrecision(10)))
        this.resultCard(out, {
          title: 'Conversión de tasas',
          problem: [],
          lines: [
            {
              latex: `\\text{Nominal }${fmt(n * 100)}\\%\\text{ capitalizable }${fmtExact(mm)}\\text{ veces}`,
              text: `Tasa nominal ${fmt(n * 100)}% capitalizable ${fmtExact(mm)} veces al año`,
            },
            {
              latex: `\\text{Efectiva anual}=\\left(1+\\tfrac{${fmt(n)}}{${fmtExact(mm)}}\\right)^{${fmtExact(mm)}}-1=${L(pct(e))}`,
              text: `Tasa efectiva anual = ${pct(e)}`,
            },
            {
              latex: `\\text{Tasa por periodo}=${L(pct(n / mm))}`,
              text: `Tasa por periodo = ${pct(n / mm)}`,
            },
          ],
        })
        effective.value = ''
      } catch (err) {
        this.fail(out, err)
      }
    }
    return h(
      'div',
      { class: 'alg-options' },
      h('label', {}, 'Nominal % ', nominal),
      h('label', {}, 'Capitalizaciones/año ', m),
      h('label', {}, 'o efectiva % ', effective),
      h('button', { class: 'btn primary', onclick: run }, 'Convertir'),
    )
  }

  // ---------------------------------------------------------------- constantes

  private constantsPanel(): HTMLElement {
    interface Row {
      name: string
      latex: string
      symbol: string
      /** null: sin valor real (i). */
      value: number | null
      unit: string
      note: string
      /** LaTeX que inserta «Símbolo». */
      insert: string
    }
    const known = (c: PhysConstant): Row => ({
      ...c,
      note: c.exact ? 'exacta' : '',
      insert: `\\${constCommand(c)}`,
    })
    const math = MATH_CONSTANTS.map((c): Row => ({ ...c, unit: '', note: '', insert: c.latex }))
    const groups = new Map<string, Row[]>([['matemáticas', math]])
    for (const c of CONSTANTS) {
      const g = c.group === 'matemática' ? 'matemáticas' : c.group
      groups.set(g, [...(groups.get(g) ?? []), known(c)])
    }
    const first = math[0]
    const chip = (c: Row, label: string, aria: string, onclick: () => void) =>
      h(
        'button',
        {
          class: 'chip',
          'data-tour': c === first && label !== 'Copiar' ? 'const-insert' : null,
          'aria-label': `${aria}: ${c.name}`,
          onclick,
        },
        label,
      )
    const row = (c: Row) =>
      h(
        'tr',
        {},
        h('td', { class: 'sym', html: tex(c.latex) }),
        h('td', { class: 'name' }, c.name),
        h('td', { html: tex(c.value === null ? '\\sqrt{-1}' : exactNumber(c.value, 11).latex) }),
        h('td', { class: 'unit' }, c.unit),
        h('td', { class: 'muted' }, c.note),
        h(
          'td',
          {},
          c.value === null
            ? null
            : chip(c, 'Valor', 'Insertar el valor', () => {
                // Con 15 cifras, para que dé lo mismo que el símbolo.
                state.insertIntoCalc?.(`\\left(${exactNumber(c.value!, 15).latex}\\right)`)
                toast(`Valor de ${c.symbol} insertado en la calculadora`)
              }),
          chip(c, 'Símbolo', 'Insertar el símbolo', () => {
            state.insertIntoCalc?.(c.insert)
            toast(`Símbolo ${c.symbol} insertado en la calculadora`)
          }),
        ),
        h(
          'td',
          {},
          chip(c, 'Copiar', 'Copiar', () => {
            void navigator.clipboard.writeText(c.value === null ? c.symbol : String(c.value))
            toast('Valor copiado')
          }),
        ),
      )
    return h(
      'div',
      { class: 'alg-panel wide' },
      h(
        'p',
        { class: 'muted' },
        'Inserta cada constante en la calculadora como «Valor» (el número) o como «Símbolo» (la letra): el resultado es el mismo. Para π, e y φ es mejor el símbolo, porque tienen infinitas cifras. Las físicas y químicas son valores CODATA 2018; «exacta» indica que el SI define su valor.',
      ),
      ...[...groups].map(([g, rows]) =>
        h(
          'div',
          {},
          h('h3', { class: 'alg-sub' }, g),
          h(
            'table',
            { class: 'values const-table' },
            h(
              'thead',
              {},
              h('tr', {}, h('th', { colspan: 5 }), h('th', {}, 'Insertar como'), h('th', {})),
            ),
            h('tbody', {}, ...rows.map(row)),
          ),
        ),
      ),
    )
  }

  // ---------------------------------------------------------------- unidades

  private unitsPanel(): HTMLElement {
    const cat = h(
      'select',
      { 'aria-label': 'Magnitud' },
      ...UNIT_CATEGORIES.map((c) => h('option', { value: c.id }, c.name)),
    )
    const value = this.num('Valor', '1', 'num wide-num')
    const from = h('select', { 'aria-label': 'De' })
    const to = h('select', { 'aria-label': 'A' })
    const result = h('div', { class: 'unit-result' })
    const all = h('div', { class: 'unit-all' })
    const out = h('div', { class: 'alg-out' })
    const fill = () => {
      const c = UNIT_CATEGORIES.find((x) => x.id === cat.value)!
      const opts = () => c.units.map((u) => h('option', { value: u.id }, `${u.name} (${u.symbol})`))
      from.replaceChildren(...opts())
      to.replaceChildren(...opts())
      to.selectedIndex = Math.min(1, c.units.length - 1)
      if (c.id === 'temp') {
        from.value = 'C'
        to.value = 'F'
      }
      run()
    }
    const run = () => {
      const c = UNIT_CATEGORIES.find((x) => x.id === cat.value)!
      try {
        const v = this.val(value)
        const r = convertUnit(v, c.id, from.value, to.value)
        const uf = c.units.find((u) => u.id === from.value)!
        const ut = c.units.find((u) => u.id === to.value)!
        result.replaceChildren(
          h(
            'span',
            { class: 'res-value big' },
            `${fmtExact(v)} ${uf.symbol} = ${fmt(r)} ${ut.symbol}`,
          ),
        )
        all.replaceChildren(
          h(
            'table',
            { class: 'values' },
            h(
              'tbody',
              {},
              ...c.units.map((u) =>
                h(
                  'tr',
                  {},
                  h('td', {}, u.name),
                  h('td', {}, fmt(convertUnit(v, c.id, from.value, u.id))),
                  h('td', { class: 'unit' }, u.symbol),
                ),
              ),
            ),
          ),
        )
        out.dataset['line'] = `${fmtExact(v)} ${uf.symbol} = ${fmt(r)} ${ut.symbol}`
      } catch (err) {
        result.replaceChildren(
          h('span', { class: 'calc-error' }, errorText(err instanceof Error ? err.message : '')),
        )
        all.replaceChildren()
      }
    }
    for (const el of [value, from, to]) el.addEventListener('input', run)
    cat.addEventListener('change', fill)
    const swap = () => {
      const a = from.value
      from.value = to.value
      to.value = a
      run()
    }
    const add = () => {
      const line = out.dataset['line']
      if (!line) return
      const c = UNIT_CATEGORIES.find((x) => x.id === cat.value)!
      state.addBlock({
        id: newId(),
        type: 'solution',
        title: `Conversión de unidades (${c.name.toLowerCase()})`,
        problem: [],
        lines: [{ latex: `\\text{${line}}`, text: line }],
        angle: state.angle,
      })
      toast('Añadido al cuaderno')
    }
    fill()
    this.unitsExample = (c) => {
      cat.value = c.category
      fill()
      value.value = c.value
      from.value = c.from
      to.value = c.to
      run()
    }
    return h(
      'div',
      { class: 'alg-panel' },
      h(
        'div',
        { class: 'alg-options', 'data-tour': 'units' },
        cat,
        value,
        from,
        h('button', { class: 'btn', title: 'Intercambiar', onclick: swap }, '⇄'),
        to,
      ),
      result,
      h(
        'div',
        { class: 'row-buttons' },
        h('button', { class: 'btn primary', onclick: add }, '+ Cuaderno'),
      ),
      h('h3', { class: 'alg-sub' }, 'En todas las unidades'),
      all,
      out,
    )
  }
}

function round2(v: number): number {
  return Math.round(v * 100) / 100
}
