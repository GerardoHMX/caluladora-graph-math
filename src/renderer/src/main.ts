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
import { openManual } from './help'
import { openSettings } from './settings-panel'
import { applyTheme, type ThemePref } from './theme'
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
const THEME_LABELS: Record<ThemePref, string> = {
  system: '◐ Auto',
  light: '☀︎ Claro',
  dark: '☾ Oscuro',
}
/** Tema elegido (se inicializa con las preferencias más abajo). */
let currentTheme: ThemePref = 'system'
const themeBtn = h('button', {
  class: 'mode',
  title: 'Tema: automático (como el sistema), claro u oscuro',
  onclick: () => {
    const order: ThemePref[] = ['system', 'light', 'dark']
    setTheme(order[(order.indexOf(currentTheme) + 1) % order.length]!)
  },
})
const helpBtn = h(
  'button',
  { class: 'mode', title: 'Manual de usuario (⌘?)', onclick: () => openManual() },
  '?',
)
const keypadBtn = h('button', {
  class: 'mode',
  title: 'Mostrar u ocultar el teclado',
  onclick: () => {
    document.body.classList.toggle('no-keypad')
    saveSettings()
    renderHeader()
  },
})
const docTitle = h('span', { class: 'doc-title' })

function renderHeader(): void {
  for (const t of tabs) t.classList.toggle('active', t.dataset['view'] === current)
  angleBtn.textContent = state.angle === 'deg' ? 'DEG' : 'RAD'
  themeBtn.textContent = THEME_LABELS[currentTheme]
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
    themeBtn,
    helpBtn,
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
// ---------------------------------------------------------------- preferencias

interface Settings {
  angle: 'deg' | 'rad'
  keypad: boolean
  keypadSize: 'small' | 'normal' | 'large'
  theme: 'system' | 'light' | 'dark'
  autoUpdates: boolean
  /** Última búsqueda automática de actualizaciones (ms). */
  lastUpdateCheck: number
}
const SETTINGS_KEY = 'calculadora-grafica:preferencias'
function loadSettings(): Settings {
  const base: Settings = {
    angle: 'deg',
    keypad: true,
    keypadSize: 'normal',
    theme: 'system',
    autoUpdates: true,
    lastUpdateCheck: 0,
  }
  try {
    return {
      ...base,
      ...(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>),
    }
  } catch {
    return base
  }
}
const settings = loadSettings()
function saveSettings(): void {
  settings.angle = state.angle
  settings.keypad = !document.body.classList.contains('no-keypad')
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}
function applySettings(): void {
  state.angle = settings.angle
  document.body.classList.toggle('no-keypad', !settings.keypad)
  document.body.dataset['keypad'] = settings.keypadSize
  currentTheme = settings.theme
  void applyTheme(settings.theme)
  renderHeader()
}

function setTheme(pref: ThemePref): void {
  settings.theme = pref
  currentTheme = pref
  void applyTheme(pref)
  saveSettings()
  renderHeader()
}
applySettings()
state.on('angle', saveSettings)

const settingsController = {
  get: () => ({
    theme: currentTheme,
    angle: state.angle,
    keypad: !document.body.classList.contains('no-keypad'),
    keypadSize: settings.keypadSize,
    autoUpdates: settings.autoUpdates,
  }),
  setTheme,
  setAngle: (a: 'deg' | 'rad') => {
    state.angle = a
    renderHeader()
  },
  setKeypad: (visible: boolean) => {
    document.body.classList.toggle('no-keypad', !visible)
    saveSettings()
    renderHeader()
  },
  setKeypadSize: (size: Settings['keypadSize']) => {
    settings.keypadSize = size
    document.body.dataset['keypad'] = size
    document.body.classList.remove('no-keypad')
    saveSettings()
    renderHeader()
  },
  setAutoUpdates: (on: boolean) => {
    settings.autoUpdates = on
    saveSettings()
  },
}

// Búsqueda automática de actualizaciones: como máximo una vez al día (solo avisa si hay novedad).
if (settings.autoUpdates && Date.now() - settings.lastUpdateCheck > 24 * 3600 * 1000) {
  setTimeout(() => {
    void window.calc.checkUpdates(false).then((r) => {
      if (r.status !== 'skipped' && r.status !== 'error') {
        settings.lastUpdateCheck = Date.now()
        saveSettings()
      }
    })
  }, 4000)
}

// ---------------------------------------------------------------- menú nativo

window.calc.onMenu((action) => {
  if (action.startsWith('view:')) return show(action.slice(5) as ViewId)
  if (action.startsWith('theme:')) return setTheme(action.slice(6) as ThemePref)
  switch (action) {
    case 'new':
      return notebookView.newNotebook()
    case 'open':
      return void notebookView.open()
    case 'save':
      return void notebookView.save(false)
    case 'saveAs':
      return void notebookView.save(true)
    case 'export:docx':
    case 'export:xlsx':
    case 'export:pdf':
      show('notebook')
      return void notebookView.exportAs(action.slice(7) as 'docx' | 'xlsx' | 'pdf')
    case 'print':
      show('notebook')
      return void notebookView.print()
    case 'angle':
      state.angle = state.angle === 'deg' ? 'rad' : 'deg'
      return renderHeader()
    case 'keypad:toggle':
      document.body.classList.toggle('no-keypad')
      saveSettings()
      return renderHeader()
    case 'keypad:small':
    case 'keypad:normal':
    case 'keypad:large':
      settings.keypadSize = action.slice(7) as Settings['keypadSize']
      document.body.dataset['keypad'] = settings.keypadSize
      document.body.classList.remove('no-keypad')
      saveSettings()
      return renderHeader()
    case 'help:manual':
      return openManual()
    case 'settings':
      return void openSettings(settingsController)
  }
})

window.calc.onOpenFile(({ path, json }) => {
  show('notebook')
  notebookView.openFromFinder(json, path)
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
