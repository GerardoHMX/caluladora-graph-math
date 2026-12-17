/**
 * Modo de la ventana: completo (barra lateral, cuaderno…) o «modo calculadora» (ventana
 * compacta con pantalla y teclado). Recuerda la posición y el tamaño de cada modo y la opción
 * «Mantener encima», que solo se aplica en el modo calculadora.
 */
import { app, Menu, screen, type BrowserWindow, type Rectangle } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fitToScreens, parseWindowState, type Rect, type WindowState } from './window-state'

export const NORMAL_MIN = { width: 1000, height: 640 }
/** Altura con la que caben la pantalla y todas las teclas, hasta EXE, en cualquier tamaño. */
const COMPACT_MIN_HEIGHT = 690

interface Saved extends WindowState {
  mode?: 'normal' | 'compact'
  onTop?: boolean
}

export interface ModeInfo {
  compact: boolean
  onTop: boolean
}

/** En las pruebas de humo no se lee ni se escribe nada en disco. */
const persist = !process.env['CALC_SMOKE_SCREENSHOT']
const file = () => join(app.getPath('userData'), 'ventana.json')

const saved: Saved = load()

function load(): Saved {
  if (!persist) return {}
  try {
    const text = readFileSync(file(), 'utf8')
    const raw = JSON.parse(text) as Record<string, unknown>
    return {
      ...parseWindowState(text),
      mode: raw['mode'] === 'compact' ? 'compact' : 'normal',
      onTop: raw['onTop'] === true,
    }
  } catch {
    return {}
  }
}

function store(): void {
  if (!persist) return
  try {
    writeFileSync(file(), JSON.stringify(saved))
  } catch {
    // Sin permiso de escritura: se pierde la posición, nada más.
  }
}

const isCompact = () => saved.mode === 'compact'
const workAreas = (): Rect[] => screen.getAllDisplays().map((d) => d.workArea)

/** Tamaño por omisión del modo completo: amplio si la pantalla lo permite. */
function defaultNormal(): Rect {
  const a = screen.getPrimaryDisplay().workArea
  const width = Math.min(1520, a.width)
  const height = Math.min(920, a.height)
  return {
    x: a.x + Math.round((a.width - width) / 2),
    y: a.y + Math.round((a.height - height) / 2),
    width,
    height,
  }
}

/** Modo calculadora por omisión: alto, en el borde derecho de la pantalla de la ventana. */
function defaultCompact(near: Rectangle, width: number): Rect {
  const a = screen.getDisplayMatching(near).workArea
  const height = Math.min(980, a.height)
  return {
    x: a.x + a.width - width - 40,
    y: a.y + Math.round((a.height - height) / 2),
    width,
    height,
  }
}

/** Opciones de tamaño y posición para crear la ventana en el modo con que se cerró. */
export function initialBounds(): Rect & { minWidth: number; minHeight: number } {
  if (isCompact()) {
    const r = fitToScreens(saved.compact, workAreas(), { width: 330, height: COMPACT_MIN_HEIGHT })
    if (r) return { ...r, minWidth: 330, minHeight: COMPACT_MIN_HEIGHT }
    saved.mode = 'normal'
  }
  const r = fitToScreens(saved.normal, workAreas(), NORMAL_MIN) ?? defaultNormal()
  return { ...r, minWidth: NORMAL_MIN.width, minHeight: NORMAL_MIN.height }
}

export function modeInfo(): ModeInfo {
  return { compact: isCompact(), onTop: saved.onTop === true }
}

function syncMenu(): void {
  const menu = Menu.getApplicationMenu()
  const compact = menu?.getMenuItemById('compact')
  const onTop = menu?.getMenuItemById('ontop')
  if (compact) compact.checked = isCompact()
  if (onTop) onTop.checked = saved.onTop === true
}

function applyOnTop(win: BrowserWindow): void {
  win.setAlwaysOnTop(isCompact() && saved.onTop === true, 'floating')
}

/** Vigila la ventana para guardar su posición y tamaño en el modo actual. */
export function trackWindow(win: BrowserWindow): void {
  let timer: NodeJS.Timeout | null = null
  const remember = () => {
    if (win.isDestroyed() || win.isFullScreen() || win.isMinimized()) return
    saved[isCompact() ? 'compact' : 'normal'] = win.getBounds()
    store()
  }
  const later = () => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(remember, 400)
  }
  win.on('resize', later)
  win.on('move', later)
  win.on('close', remember)
  applyOnTop(win)
  syncMenu()
}

/**
 * Cambia de modo. En el modo calculadora, minWidth es el ancho que necesitan el teclado (y el
 * historial si está visible); widthDelta agranda o reduce la ventana al mostrar u ocultar el
 * historial.
 */
export function setMode(
  win: BrowserWindow,
  compact: boolean,
  minWidth: number,
  widthDelta = 0,
): ModeInfo {
  if (win.isFullScreen()) win.setFullScreen(false)
  const current = win.getBounds()
  if (compact && isCompact()) {
    win.setMinimumSize(minWidth, COMPACT_MIN_HEIGHT)
    const a = screen.getDisplayMatching(current).workArea
    const width = Math.min(a.width, Math.max(minWidth, current.width + widthDelta))
    const x = Math.max(a.x, Math.min(current.x, a.x + a.width - width))
    if (width !== current.width || x !== current.x) win.setBounds({ ...current, x, width }, true)
  } else if (compact) {
    saved.normal = current
    saved.mode = 'compact'
    win.setMinimumSize(minWidth, COMPACT_MIN_HEIGHT)
    const r =
      fitToScreens(saved.compact, workAreas(), { width: minWidth, height: COMPACT_MIN_HEIGHT }) ??
      defaultCompact(current, minWidth)
    win.setBounds(r, true)
  } else if (isCompact()) {
    saved.compact = current
    saved.mode = 'normal'
    win.setMinimumSize(NORMAL_MIN.width, NORMAL_MIN.height)
    win.setBounds(fitToScreens(saved.normal, workAreas(), NORMAL_MIN) ?? defaultNormal(), true)
  }
  applyOnTop(win)
  store()
  syncMenu()
  return modeInfo()
}

export function setOnTop(win: BrowserWindow, on: boolean): ModeInfo {
  saved.onTop = on
  applyOnTop(win)
  store()
  syncMenu()
  return modeInfo()
}
