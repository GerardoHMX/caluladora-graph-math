import { describe, expect, it } from 'vitest'
import { fitToScreens, parseWindowState } from '../src/main/window-state'

const screen = { x: 0, y: 25, width: 1440, height: 875 }
const min = { width: 330, height: 560 }

describe('estado de la ventana', () => {
  it('lee solo rectángulos válidos', () => {
    expect(parseWindowState('no es json')).toEqual({})
    expect(
      parseWindowState(
        JSON.stringify({
          normal: { x: 1, y: 2, width: 3, height: 4 },
          compact: { x: 'a', y: 2, width: 3, height: 4 },
        }),
      ),
    ).toEqual({ normal: { x: 1, y: 2, width: 3, height: 4 } })
  })

  it('conserva un rectángulo que cabe en la pantalla', () => {
    const r = { x: 100, y: 100, width: 400, height: 800 }
    expect(fitToScreens(r, [screen], min)).toEqual(r)
  })

  it('descarta una ventana que quedó en un monitor desconectado', () => {
    const r = { x: 2000, y: 100, width: 400, height: 800 }
    expect(fitToScreens(r, [screen], min)).toBeNull()
    expect(fitToScreens(undefined, [screen], min)).toBeNull()
  })

  it('la encuentra en un segundo monitor', () => {
    const second = { x: 1440, y: 0, width: 1920, height: 1080 }
    const r = { x: 2000, y: 100, width: 400, height: 800 }
    expect(fitToScreens(r, [screen, second], min)).toEqual(r)
  })

  it('recorta lo que sobresale y respeta el tamaño mínimo', () => {
    expect(fitToScreens({ x: 1300, y: 0, width: 400, height: 2000 }, [screen], min)).toEqual({
      x: 1040,
      y: 25,
      width: 400,
      height: 875,
    })
    expect(fitToScreens({ x: 10, y: 30, width: 100, height: 100 }, [screen], min)).toEqual({
      x: 10,
      y: 30,
      width: 330,
      height: 560,
    })
  })
})
