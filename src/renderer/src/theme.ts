/**
 * Tema claro / oscuro. La preferencia («system», «light», «dark») se aplica con nativeTheme
 * en el proceso principal; así cambia prefers-color-scheme para todo el CSS y aquí se avisa
 * a las gráficas para que se redibujen con su paleta.
 *
 * Las exportaciones (Word, Excel, PDF, imágenes copiadas) usan siempre la paleta clara.
 */

export type ThemePref = 'system' | 'light' | 'dark'

export interface PlotPalette {
  bg: string
  gridMinor: string
  grid: string
  axis: string
  label: string
  text: string
  /** Contorno de los textos y puntos (color del fondo). */
  halo: string
  border: string
  legendBg: string
  /** Variantes de los colores de datos (curvas, barras) para que se lean sobre el fondo. */
  dataColors?: Record<string, string>
}

export const LIGHT_PALETTE: PlotPalette = {
  bg: '#ffffff',
  gridMinor: '#f0f1f3',
  grid: '#dfe2e6',
  axis: '#57606a',
  label: '#57606a',
  text: '#24292f',
  halo: '#ffffff',
  border: '#d0d7de',
  legendBg: '#ffffff',
}

export const DARK_PALETTE: PlotPalette = {
  bg: '#1f1f21',
  gridMinor: '#262628',
  grid: '#36363a',
  axis: '#8b949e',
  label: '#9da5ae',
  text: '#e6edf3',
  halo: '#1f1f21',
  border: '#3a3a3e',
  legendBg: '#1f1f21',
  dataColors: {
    '#0969da': '#4493f8',
    '#cf222e': '#ff6b6b',
    '#1a7f37': '#3fb950',
    '#bc4c00': '#f0883e',
    '#8250df': '#a371f7',
    '#0a7d8c': '#39c5cf',
  },
}

const media =
  typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

export function isDark(): boolean {
  return media?.matches ?? false
}

/** Paleta para dibujar en pantalla según el tema actual. */
export function screenPalette(): PlotPalette {
  return isDark() ? DARK_PALETTE : LIGHT_PALETTE
}

/** Llama a `cb` cada vez que cambia el tema efectivo (también si cambia el del sistema). */
export function onThemeChange(cb: () => void): void {
  media?.addEventListener('change', cb)
}

/** Aplica una preferencia de tema (la recuerda el llamador). */
export async function applyTheme(pref: ThemePref): Promise<void> {
  document.documentElement.dataset['theme'] = pref
  await window.calc.setTheme(pref)
}
