import { Calculator, type AngleMode } from '@engine/index'
import { emptyNotebook, type Block, type Notebook } from '../../notebook/model'

type Listener = () => void

/** Estado global de la aplicación (una sola ventana). */
class AppState {
  readonly calc = new Calculator({ angle: 'deg' })
  notebook: Notebook = emptyNotebook()
  notebookPath: string | null = null
  dirty = false
  /** Inserta LaTeX en el editor de la calculadora y muestra esa vista (lo define main.ts). */
  insertIntoCalc: ((latex: string, replace?: boolean) => void) | null = null
  /** Teclado de primaria elegido (solo afecta a Cálculo). */
  basic = false
  /** Se escribe y se muestra con coma decimal: solo en el modo calculadora (lo fija main.ts). */
  comma = false
  /** Abre la ayuda del teclado de primaria (lo define main.ts). */
  basicHelp: (() => void) | null = null
  /** Abre Geometría → Espacio 3D (lo define main.ts). */
  openSpace3D: (() => void) | null = null
  private listeners = new Map<string, Set<Listener>>()

  on(event: 'format' | 'notebook' | 'angle' | 'view' | 'sheet' | 'loaded', fn: Listener): void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set())
    this.listeners.get(event)!.add(fn)
  }

  emit(event: 'format' | 'notebook' | 'angle' | 'view' | 'sheet' | 'loaded'): void {
    this.listeners.get(event)?.forEach((fn) => fn())
  }

  get angle(): AngleMode {
    return this.calc.angle
  }

  set angle(mode: AngleMode) {
    this.calc.angle = mode
    this.emit('angle')
  }

  addBlock(block: Block): void {
    this.notebook.blocks.push(block)
    this.markDirty()
  }

  /** Hay cambios sin guardar en el cuaderno, la hoja o la geometría (lo usa también main). */
  get unsavedWork(): boolean {
    const { blocks, sheet, geometry } = this.notebook
    return (
      this.dirty &&
      Boolean(blocks.length || Object.keys(sheet ?? {}).length || (geometry ?? []).length)
    )
  }

  markDirty(): void {
    this.dirty = true
    this.emit('notebook')
  }

  /** Variables numéricas de la calculadora (se guardan con el cuaderno). */
  numericVariables(): Record<string, number> {
    const out: Record<string, number> = {}
    for (const [k, v] of this.calc.vars) if (typeof v === 'number') out[k] = v
    return out
  }
}

export const state = new AppState()
