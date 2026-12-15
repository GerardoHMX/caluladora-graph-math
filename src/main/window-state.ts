/**
 * Posición y tamaño de la ventana en cada modo (completo y «modo calculadora»), guardados
 * en userData para recuperarlos al volver a abrir la app.
 */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface WindowState {
  normal?: Rect
  compact?: Rect
}

/** Mínimo visible de una ventana para considerarla «en pantalla» (barra de título incluida). */
const MIN_VISIBLE = 80

function isRect(v: unknown): v is Rect {
  if (!v || typeof v !== 'object') return false
  const r = v as Record<string, unknown>
  return (['x', 'y', 'width', 'height'] as const).every(
    (k) => typeof r[k] === 'number' && Number.isFinite(r[k]),
  )
}

/** Lee el estado guardado; ignora lo que no tenga la forma esperada. */
export function parseWindowState(json: string): WindowState {
  try {
    const data = JSON.parse(json) as Record<string, unknown>
    const out: WindowState = {}
    if (isRect(data['normal'])) out.normal = data['normal']
    if (isRect(data['compact'])) out.compact = data['compact']
    return out
  } catch {
    return {}
  }
}

/**
 * Devuelve el rectángulo guardado si sigue cabiendo en alguna pantalla (pudo desconectarse
 * un monitor), recortado al área de trabajo de esa pantalla; si no, null.
 */
export function fitToScreens(
  rect: Rect | undefined,
  workAreas: Rect[],
  min: { width: number; height: number },
): Rect | null {
  if (!rect) return null
  for (const a of workAreas) {
    const ix = Math.min(rect.x + rect.width, a.x + a.width) - Math.max(rect.x, a.x)
    const iy = Math.min(rect.y + rect.height, a.y + a.height) - Math.max(rect.y, a.y)
    if (ix < MIN_VISIBLE || iy < MIN_VISIBLE) continue
    const width = Math.max(min.width, Math.min(rect.width, a.width))
    const height = Math.max(min.height, Math.min(rect.height, a.height))
    const x = Math.min(Math.max(rect.x, a.x), a.x + a.width - width)
    const y = Math.min(Math.max(rect.y, a.y), a.y + a.height - height)
    return { x, y, width, height }
  }
  return null
}
