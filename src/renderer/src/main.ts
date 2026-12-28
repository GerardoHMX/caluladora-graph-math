import 'mathlive/fonts.css'
import 'katex/dist/katex.min.css'
import './styles.css'
import { MathfieldElement } from 'mathlive'
import { setDecimals } from '@engine/index'
import { h, toast } from './dom'
import { Keypad } from './keypad'
import { state } from './state'
import { AlgebraView } from './views/algebra-view'
import { CalcView } from './views/calc-view'
import { GeometryView } from './views/geometry-view'
import { GraphView } from './views/graph-view'
import { NotebookView } from './views/notebook-view'
import { SheetView } from './views/sheet-view'
import { closeGuide, offerTour } from './guide-ui'
import type { GuideId } from './guides'
import { openManual } from './help'
import { openSettings } from './settings-panel'
import { ICONS } from './icons'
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
/** Modo calculadora activo; la ventana ya se abre así si se cerró en ese modo. */
let compact = new URLSearchParams(location.search).get('mode') === 'compact'
let onTop = false
let historyOpen = false
document.body.classList.toggle('compact', compact)

const keypad = new Keypad({
  exe: (mf) => {
    if (mf === calcView.field) calcView.execute()
    else mf.blur()
  },
  sd: () => {
    if (current === 'calc') calcView.toggleLast()
    else toast('S⇔D cambia el último resultado de Cálculo')
  },
  calculator: () => {
    show('calc')
    return calcView.field
  },
  setBasic: (on) => setBasic(on),
  hasBasic: () => current === 'calc',
})

const VIEW_NAMES: Record<ViewId, string> = {
  calc: 'Cálculo',
  graph: 'Gráficas',
  algebra: 'Álgebra',
  stats: 'Estadística',
  geometry: 'Geometría',
  sheet: 'Hoja de cálculo',
  tools: 'Herramientas',
  notebook: 'Cuaderno',
}
const tabs = (Object.keys(views) as ViewId[]).map((id, i) =>
  h(
    'button',
    {
      class: 'tab',
      role: 'tab',
      'data-view': id,
      title: `${VIEW_NAMES[id]} (⌘${i + 1})`,
      onclick: () => show(id),
    },
    h('span', { class: 'tab-icon', html: ICONS[id] }),
    h('span', { class: 'tab-label' }, VIEW_NAMES[id]),
  ),
)
const nbCount = h('span', { class: 'badge' })
tabs[7]!.append(nbCount)

/** Control segmentado DEG | RAD. */
const angleBtns = (['deg', 'rad'] as const).map((a) =>
  h(
    'button',
    {
      class: 'seg',
      title: a === 'deg' ? 'Ángulos en grados' : 'Ángulos en radianes',
      onclick: () => {
        state.angle = a
        renderHeader()
      },
    },
    a.toUpperCase(),
  ),
)
const angleBtn = h(
  'div',
  { class: 'segmented angle-seg', role: 'radiogroup', 'aria-label': 'Modo angular' },
  ...angleBtns,
)
/** Aviso fijo, junto a DEG | RAD, de que se trabaja con coma decimal (se cambia en Ajustes). */
const commaTag = h(
  'span',
  {
    class: 'comma-tag',
    role: 'img',
    title: 'Coma decimal activa: se cambia en Ajustes (⌘,)',
    'aria-label': 'Coma decimal activa',
  },
  '0,0',
)
const THEME_LABELS: Record<ThemePref, string> = {
  system: 'Tema: automático (como el sistema)',
  light: 'Tema: claro',
  dark: 'Tema: oscuro',
}
const THEME_ICONS: Record<ThemePref, string> = {
  system: ICONS.auto,
  light: ICONS.sun,
  dark: ICONS.moon,
}
/** Tema elegido (se inicializa con las preferencias más abajo). */
let currentTheme: ThemePref = 'system'
const themeBtn = h('button', {
  class: 'tool-icon theme-btn',
  onclick: () => {
    const order: ThemePref[] = ['system', 'light', 'dark']
    setTheme(order[(order.indexOf(currentTheme) + 1) % order.length]!)
  },
})
const helpBtn = h('button', {
  class: 'tool-icon help-btn',
  title: 'Manual de usuario (⌘?)',
  'aria-label': 'Manual de usuario',
  html: ICONS.help,
  onclick: () => openManual(),
})
const keypadBtn = h('button', {
  class: 'tool-icon keypad-btn',
  html: ICONS.keypad,
  onclick: () => {
    document.body.classList.toggle('no-keypad')
    saveSettings()
    renderHeader()
  },
})
/** Modo calculadora: ventana compacta con pantalla alta y teclado. */
const compactBtn = h('button', {
  class: 'tool-icon compact-btn',
  onclick: () => void setCompact(!compact),
})
const historyBtn = h('button', {
  class: 'tool-icon compact-only',
  html: ICONS.history,
  onclick: () => toggleHistory(),
})
const pinBtn = h('button', {
  class: 'tool-icon compact-only',
  html: ICONS.pin,
  onclick: () => void toggleOnTop(),
})
const settingsBtn = h(
  'button',
  {
    class: 'tab side-settings',
    title: 'Ajustes (⌘,)',
    onclick: () => void openSettings(settingsController),
  },
  h('span', { class: 'tab-icon', html: ICONS.settings }),
  h('span', { class: 'tab-label' }, 'Ajustes'),
)
const quitBtn = h(
  'button',
  {
    class: 'tab side-quit',
    title: 'Salir de la app (⌘Q)',
    onclick: () => void window.calc.quit(),
  },
  h('span', { class: 'tab-icon', html: ICONS.power }),
  h('span', { class: 'tab-label' }, 'Salir'),
)
/** En el modo calculadora no hay barra lateral: el botón Salir va en la barra superior. */
const quitTopBtn = h('button', {
  class: 'tool-icon compact-only',
  title: 'Salir de la app (⌘Q)',
  'aria-label': 'Salir de la app',
  html: ICONS.power,
  onclick: () => void window.calc.quit(),
})
const sidebarBtn = h('button', {
  class: 'tool-icon side-toggle',
  html: ICONS.sidebar,
  onclick: () => toggleSidebar(),
})
/** Contrae la barra lateral (solo iconos) o la expande; se recuerda. */
function toggleSidebar(): void {
  document.body.classList.toggle('side-collapsed')
  saveSettings()
  renderHeader()
}
const viewTitle = h('h1', { class: 'view-title' })
const docTitle = h('span', { class: 'doc-title' })

function renderHeader(): void {
  for (const t of tabs) {
    const on = t.dataset['view'] === current
    t.classList.toggle('active', on)
    t.setAttribute('aria-selected', on ? 'true' : 'false')
  }
  angleBtns.forEach((b, i) => {
    const on = (i === 0 ? 'deg' : 'rad') === state.angle
    b.classList.toggle('active', on)
    b.setAttribute('aria-checked', on ? 'true' : 'false')
  })
  themeBtn.innerHTML = THEME_ICONS[currentTheme]
  themeBtn.title = `${THEME_LABELS[currentTheme]} — clic para cambiar`
  themeBtn.setAttribute('aria-label', THEME_LABELS[currentTheme])
  const hidden = document.body.classList.contains('no-keypad')
  keypadBtn.title = hidden ? 'Mostrar el teclado' : 'Ocultar el teclado'
  keypadBtn.setAttribute('aria-label', keypadBtn.title)
  keypadBtn.classList.toggle('on', !hidden)
  const collapsed = document.body.classList.contains('side-collapsed')
  sidebarBtn.title = collapsed
    ? 'Expandir la barra lateral (⌃⌘S)'
    : 'Contraer la barra lateral (⌃⌘S)'
  sidebarBtn.setAttribute('aria-label', sidebarBtn.title)
  sidebarBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true')
  compactBtn.innerHTML = compact ? ICONS.expand : ICONS.compact
  compactBtn.title = compact ? 'Volver a la vista completa (⇧⌘K)' : 'Modo calculadora (⇧⌘K)'
  compactBtn.setAttribute('aria-label', compactBtn.title)
  historyBtn.title = historyOpen ? 'Ocultar el historial' : 'Mostrar el historial'
  historyBtn.setAttribute('aria-label', historyBtn.title)
  historyBtn.classList.toggle('on', historyOpen)
  pinBtn.title = onTop
    ? 'Dejar de mantener encima (⌥⌘T)'
    : 'Mantener encima de otras ventanas (⌥⌘T)'
  pinBtn.setAttribute('aria-label', pinBtn.title)
  pinBtn.classList.toggle('on', onTop)
  const n = state.notebook.blocks.length
  nbCount.textContent = n ? String(n) : ''
  viewTitle.textContent = VIEW_NAMES[current]
  docTitle.textContent = `${state.notebook.meta.title}${state.dirty ? ' — editado' : ''}`
  document.title = `Calculadora Gráfica — ${state.notebook.meta.title}${state.dirty ? ' •' : ''}`
}

/** Las preferencias ya se cargaron (antes no se sabe qué recorridos se han visto). */
let started = false

/** El teclado de primaria solo se usa en Cálculo: las demás secciones necesitan x, etc. */
function syncBasic(): void {
  const on = state.basic && current === 'calc'
  document.body.classList.toggle('basic-calc', on)
  keypad.setBasic(on)
  keypad.refresh()
}

/** La coma decimal solo se usa en el modo calculadora; la vista completa vuelve al punto. */
function syncComma(): void {
  const on = compact && settings.decimalSeparator === 'comma'
  if (on === state.comma) return
  calcView.setComma(on)
  document.body.classList.toggle('comma', on)
  keypad.refresh()
}

function setBasic(on: boolean): void {
  state.basic = on
  settings.keypadKind = on ? 'basic' : 'scientific'
  saveSettings()
  syncBasic()
  calcView.focus()
}
state.basicHelp = () => keypad.help()

function show(id: ViewId): void {
  // El modo calculadora solo tiene Cálculo: otra vista vuelve a la ventana completa.
  if (compact && id !== 'calc') void setCompact(false)
  current = id
  for (const [k, el] of Object.entries(views)) el.classList.toggle('hidden', k !== id)
  document.body.dataset['view'] = id
  syncBasic()
  if (id === 'calc') {
    // El teclado escribe aquí aunque el foco aún no haya llegado (p. ej. al venir de otra sección).
    keypad.setActive(calcView.field)
    calcView.focus()
  }
  if (id === 'sheet') sheetView.focus()
  renderHeader()
  offerGuide()
}

/** La primera vez que se entra a una sección se ofrece su recorrido (no en modo calculadora). */
function offerGuide(): void {
  closeGuide()
  const id: GuideId =
    current === 'geometry'
      ? geometryView.is3D
        ? 'space3d'
        : 'plane'
      : current === 'calc' && state.basic
        ? 'basic'
        : current
  if (!started || compact || settings.guidesSeen.includes(id)) return
  offerTour(id, () => {
    settings.guidesSeen = [...settings.guidesSeen, id]
    saveSettings()
  })
}
geometryView.onSection = offerGuide

const app = document.querySelector<HTMLDivElement>('#app')!
app.append(
  h(
    'aside',
    { class: 'sidebar' },
    h('div', { class: 'side-drag' }),
    h('nav', { class: 'tabs', role: 'tablist', 'aria-orientation': 'vertical' }, ...tabs),
    h('span', { class: 'spacer' }),
    settingsBtn,
    quitBtn,
  ),
  h(
    'div',
    { class: 'shell' },
    h(
      'header',
      { class: 'topbar' },
      sidebarBtn,
      h('div', { class: 'titles' }, viewTitle, docTitle),
      h('span', { class: 'spacer' }),
      angleBtn,
      h('span', { class: 'tool-sep' }),
      commaTag,
      historyBtn,
      pinBtn,
      compactBtn,
      quitTopBtn,
      keypadBtn,
      themeBtn,
      helpBtn,
    ),
    h(
      'div',
      { class: 'workspace' },
      h('main', { class: 'views' }, ...Object.values(views)),
      keypad.el,
      calcView.historyPanel,
    ),
  ),
)
keypad.setActive(calcView.field)
state.insertIntoCalc = (latex, replace = false) => {
  show('calc')
  if (replace) calcView.field.value = ''
  calcView.field.executeCommand(['insert', latex, { format: 'latex' }])
  calcView.focus()
}
state.openSpace3D = () => {
  geometryView.show('3d')
  show('geometry')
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
  /** Teclado de Cálculo: con todas las funciones o simple, para primaria. */
  keypadKind: 'scientific' | 'basic'
  theme: 'system' | 'light' | 'dark'
  autoUpdates: boolean
  /** Barra lateral contraída (solo iconos). */
  sidebarCollapsed: boolean
  /** Decimales que se muestran (0 a 9); null = automático, hasta 10 cifras. */
  decimals: number | null
  /** Separador decimal del modo calculadora (el resto de la app usa siempre punto). */
  decimalSeparator: 'point' | 'comma'
  /** Última búsqueda automática de actualizaciones (ms). */
  lastUpdateCheck: number
  /** Recorridos ya vistos o descartados. */
  guidesSeen: GuideId[]
}
const SETTINGS_KEY = 'calculadora-grafica:preferencias'
function loadSettings(): Settings {
  const base: Settings = {
    angle: 'deg',
    keypad: true,
    keypadSize: 'normal',
    keypadKind: 'scientific',
    theme: 'system',
    autoUpdates: true,
    sidebarCollapsed: false,
    decimals: null,
    decimalSeparator: 'point',
    lastUpdateCheck: 0,
    guidesSeen: [],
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
  settings.sidebarCollapsed = document.body.classList.contains('side-collapsed')
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}
function applySettings(): void {
  state.angle = settings.angle
  document.body.classList.toggle('no-keypad', !settings.keypad)
  document.body.classList.toggle('side-collapsed', settings.sidebarCollapsed)
  document.body.dataset['keypad'] = settings.keypadSize
  setDecimals(settings.decimals)
  state.basic = settings.keypadKind === 'basic'
  syncBasic()
  syncComma()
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
started = true

const settingsController = {
  get: () => ({
    theme: currentTheme,
    angle: state.angle,
    keypad: !document.body.classList.contains('no-keypad'),
    keypadSize: settings.keypadSize,
    keypadKind: settings.keypadKind,
    autoUpdates: settings.autoUpdates,
    decimals: settings.decimals,
    decimalSeparator: settings.decimalSeparator,
  }),
  setDecimalSeparator: (s: Settings['decimalSeparator']) => {
    settings.decimalSeparator = s
    saveSettings()
    syncComma()
    if (s === 'comma' && !compact) toast('La coma se aplica en el modo calculadora (⇧⌘K)')
  },
  setDecimals: (d: number | null) => {
    settings.decimals = d
    saveSettings()
    setDecimals(d)
    state.emit('format')
  },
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
  setKeypadKind: (kind: Settings['keypadKind']) => setBasic(kind === 'basic'),
  setKeypadSize: (size: Settings['keypadSize']) => {
    settings.keypadSize = size
    document.body.dataset['keypad'] = size
    document.body.classList.remove('no-keypad')
    saveSettings()
    renderHeader()
    fitCompactWindow()
  },
  setAutoUpdates: (on: boolean) => {
    settings.autoUpdates = on
    saveSettings()
  },
}

// ---------------------------------------------------------------- modo calculadora

const HISTORY_WIDTH = 300
const KEYPAD_WIDTH: Record<Settings['keypadSize'], number> = { small: 330, normal: 380, large: 450 }
/** Ancho mínimo de la ventana compacta: el teclado y, si está abierto, el historial. */
const compactMinWidth = () => KEYPAD_WIDTH[settings.keypadSize] + (historyOpen ? HISTORY_WIDTH : 0)

async function setCompact(on: boolean): Promise<void> {
  if (on === compact) return
  compact = on
  historyOpen = false
  document.body.classList.remove('hist-open')
  document.body.classList.toggle('compact', on)
  syncComma()
  if (on) show('calc')
  renderHeader()
  const r = await window.calc.setWindowMode(on, compactMinWidth())
  onTop = r.onTop
  renderHeader()
  calcView.focus()
}

function toggleHistory(): void {
  if (!compact) return
  historyOpen = !historyOpen
  document.body.classList.toggle('hist-open', historyOpen)
  void window.calc.setWindowMode(
    true,
    compactMinWidth(),
    historyOpen ? HISTORY_WIDTH : -HISTORY_WIDTH,
  )
  renderHeader()
  calcView.focus()
}

async function toggleOnTop(): Promise<void> {
  const r = await window.calc.setOnTop(!onTop)
  onTop = r.onTop
  renderHeader()
  if (onTop && !compact) toast('«Mantener encima» se aplica en el modo calculadora (⇧⌘K)')
}

/** Ajusta el ancho mínimo de la ventana compacta al cambiar el tamaño del teclado. */
function fitCompactWindow(): void {
  if (compact) void window.calc.setWindowMode(true, compactMinWidth())
}

void window.calc.getWindowMode().then((r) => {
  onTop = r.onTop
  if (r.compact !== compact) {
    compact = r.compact
    document.body.classList.toggle('compact', compact)
    syncComma()
  }
  if (compact) {
    show('calc')
    fitCompactWindow()
  } else offerGuide()
  renderHeader()
})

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
    case 'sidebar:toggle':
      return toggleSidebar()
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
      renderHeader()
      return fitCompactWindow()
    case 'compact:toggle':
      return void setCompact(!compact)
    case 'ontop:toggle':
      return void toggleOnTop()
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
  setCompact,
  toggleHistory,
  settingsController,
}
