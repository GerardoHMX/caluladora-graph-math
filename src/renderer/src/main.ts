import 'mathlive/fonts.css'
import 'katex/dist/katex.min.css'
import './styles.css'
import { MathfieldElement } from 'mathlive'
import { h } from './dom'
import { Keypad } from './keypad'
import { state } from './state'
import { AlgebraView } from './views/algebra-view'
import { CalcView } from './views/calc-view'
import { GeometryView } from './views/geometry-view'
import { GraphView } from './views/graph-view'
import { NotebookView } from './views/notebook-view'
import { SheetView } from './views/sheet-view'
import { StatsView } from './views/stats-view'
import { ToolsView } from './views/tools-view'

// Las fuentes se cargan por CSS (empaquetadas por Vite); sin sonidos.
MathfieldElement.fontsDirectory = null
MathfieldElement.soundsDirectory = null

type ViewId = 'calc' | 'graph' | 'algebra' | 'stats' | 'geometry' | 'sheet' | 'tools' | 'notebook'

const calcView = new CalcView()
const graphView = new GraphView()
const algebraView = new AlgebraView()
const statsView = new StatsView()
const geometryView = new GeometryView()
const sheetView = new SheetView()
const toolsView = new ToolsView()
const notebookView = new NotebookView()
const views: Record<ViewId, HTMLElement> = {
  calc: calcView.el,
  graph: graphView.el,
  algebra: algebraView.el,
  stats: statsView.el,
  geometry: geometryView.el,
  sheet: sheetView.el,
  tools: toolsView.el,
  notebook: notebookView.el,
}
let current: ViewId = 'calc'

const keypad = new Keypad({
  exe: (mf) => {
    if (mf === calcView.field) calcView.execute()
    else mf.blur()
  },
  sd: () => calcView.toggleLast(),
})

const tabs = (Object.keys(views) as ViewId[]).map((id) =>
  h(
    'button',
    { class: 'tab', role: 'tab', 'data-view': id, onclick: () => show(id) },
    {
      calc: 'Cálculo',
      graph: 'Gráficas',
      algebra: 'Álgebra',
      stats: 'Estadística',
      geometry: 'Geometría',
      sheet: 'Hoja',
      tools: 'Herramientas',
      notebook: 'Cuaderno',
    }[id],
  ),
)
const nbCount = h('span', { class: 'badge' })
tabs[7]!.append(nbCount)

const angleBtn = h('button', {
  class: 'mode',
  title: 'Modo angular (grados / radianes)',
  onclick: () => {
    state.angle = state.angle === 'deg' ? 'rad' : 'deg'
    renderHeader()
  },
})
const keypadBtn = h('button', {
  class: 'mode',
  title: 'Mostrar u ocultar el teclado',
  onclick: () => {
    document.body.classList.toggle('no-keypad')
    renderHeader()
  },
})
const docTitle = h('span', { class: 'doc-title' })

function renderHeader(): void {
  for (const t of tabs) t.classList.toggle('active', t.dataset['view'] === current)
  angleBtn.textContent = state.angle === 'deg' ? 'DEG' : 'RAD'
  keypadBtn.textContent = document.body.classList.contains('no-keypad')
    ? 'Mostrar teclado'
    : 'Ocultar teclado'
  const n = state.notebook.blocks.length
  nbCount.textContent = n ? String(n) : ''
  docTitle.textContent = `${state.notebook.meta.title}${state.dirty ? ' •' : ''}`
  document.title = `Calculadora Gráfica — ${state.notebook.meta.title}${state.dirty ? ' •' : ''}`
}

function show(id: ViewId): void {
  current = id
  for (const [k, el] of Object.entries(views)) el.classList.toggle('hidden', k !== id)
  document.body.dataset['view'] = id
  if (id === 'calc') calcView.focus()
  if (id === 'sheet') sheetView.focus()
  renderHeader()
}

const app = document.querySelector<HTMLDivElement>('#app')!
app.append(
  h(
    'header',
    { class: 'topbar' },
    h('nav', { class: 'tabs', role: 'tablist' }, ...tabs),
    docTitle,
    h('span', { class: 'spacer' }),
    angleBtn,
    keypadBtn,
  ),
  h(
    'div',
    { class: 'workspace' },
    h('main', { class: 'views' }, ...Object.values(views)),
    keypad.el,
  ),
)
keypad.setActive(calcView.field)
state.insertIntoCalc = (latex) => {
  show('calc')
  calcView.field.executeCommand(['insert', latex, { format: 'latex' }])
  calcView.focus()
}
state.on('notebook', renderHeader)
state.on('view', renderHeader)
show('calc')

// Atajos: ⌘1–8 cambian de vista, ⌘S guarda, ⇧⌘S guardar como, ⌘O abre.
document.addEventListener('keydown', (e) => {
  if (!e.metaKey) return
  if (['1', '2', '3', '4', '5', '6', '7'].includes(e.key)) {
    show(
      (['calc', 'graph', 'algebra', 'stats', 'sheet', 'tools', 'notebook'] as const)[
        Number(e.key) - 1
      ]!,
    )
    e.preventDefault()
  } else if (e.key.toLowerCase() === 's') {
    void notebookView.save(e.shiftKey)
    e.preventDefault()
  } else if (e.key.toLowerCase() === 'o') {
    void notebookView.open()
    e.preventDefault()
  }
})

// Para pruebas automáticas (CALC_SMOKE_SCRIPT).
;(window as unknown as { __app: unknown }).__app = {
  state,
  calcView,
  graphView,
  algebraView,
  statsView,
  geometryView,
  sheetView,
  toolsView,
  notebookView,
  show,
}
