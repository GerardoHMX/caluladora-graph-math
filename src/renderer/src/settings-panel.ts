/**
 * Ventana de Ajustes (⌘,): tema, modo angular, teclado, actualizaciones y desinstalar.
 */
import { h, toast } from './dom'
import type { ThemePref } from './theme'

export interface SettingsValues {
  theme: ThemePref
  angle: 'deg' | 'rad'
  keypad: boolean
  keypadSize: 'small' | 'normal' | 'large'
  keypadKind: 'scientific' | 'basic'
  autoUpdates: boolean
  decimals: number | null
  decimalSeparator: 'point' | 'comma'
}

export interface SettingsController {
  get(): SettingsValues
  setTheme(t: ThemePref): void
  setAngle(a: 'deg' | 'rad'): void
  setKeypad(visible: boolean): void
  setKeypadSize(s: SettingsValues['keypadSize']): void
  setKeypadKind(k: SettingsValues['keypadKind']): void
  setAutoUpdates(on: boolean): void
  setDecimals(d: number | null): void
  setDecimalSeparator(s: SettingsValues['decimalSeparator']): void
}

/** Grupo de botones excluyentes (como un control segmentado de macOS). */
function segmented<T extends string>(
  label: string,
  options: Array<[T, string]>,
  value: T,
  onChange: (v: T) => void,
): HTMLElement {
  const group = h('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label })
  const render = (current: T) => {
    group.replaceChildren(
      ...options.map(([v, text]) =>
        h(
          'button',
          {
            class: `seg ${v === current ? 'active' : ''}`,
            role: 'radio',
            'aria-checked': v === current ? 'true' : 'false',
            onclick: () => {
              onChange(v)
              render(v)
            },
          },
          text,
        ),
      ),
    )
  }
  render(value)
  return group
}

export async function openSettings(ctrl: SettingsController): Promise<void> {
  document.querySelector('.settings-backdrop')?.remove()
  const v = ctrl.get()
  const info = await window.calc.appInfo()
  const login = await window.calc.getLoginItem()
  const decimalsSel = h(
    'select',
    {
      'aria-label': 'Número de decimales',
      onchange: () => ctrl.setDecimals(decimalsSel.value ? Number(decimalsSel.value) : null),
    },
    h('option', { value: '' }, 'Automático'),
    ...Array.from({ length: 10 }, (_, d) =>
      h(
        'option',
        { value: String(d) },
        `${d} ${d === 1 ? 'decimal' : 'decimales'} (${(2 / 3).toFixed(d)})`,
      ),
    ),
  )
  decimalsSel.value = v.decimals === null ? '' : String(v.decimals)
  const close = () => {
    backdrop.remove()
    document.removeEventListener('keydown', onKey)
  }
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
  document.addEventListener('keydown', onKey)

  const row = (title: string, control: HTMLElement, hint?: string) =>
    h(
      'div',
      { class: 'set-row' },
      h(
        'div',
        { class: 'set-label' },
        title,
        hint ? h('div', { class: 'muted small' }, hint) : null,
      ),
      control,
    )

  const keypadVisible = h('input', {
    type: 'checkbox',
    checked: v.keypad,
    'aria-label': 'Mostrar el teclado en pantalla',
    onchange: (e: Event) => ctrl.setKeypad((e.target as HTMLInputElement).checked),
  })
  const loginBox = h('input', {
    type: 'checkbox',
    checked: login.openAtLogin,
    disabled: !login.available,
    'aria-label': 'Abrir al iniciar sesión',
    onchange: async (e: Event) => {
      const box = e.target as HTMLInputElement
      box.checked = await window.calc.setLoginItem(box.checked)
    },
  })
  const autoUpd = h('input', {
    type: 'checkbox',
    checked: v.autoUpdates,
    'aria-label': 'Buscar actualizaciones al abrir',
    onchange: (e: Event) => ctrl.setAutoUpdates((e.target as HTMLInputElement).checked),
  })
  const checkNow = h(
    'button',
    {
      class: 'btn',
      onclick: async () => {
        checkNow.setAttribute('disabled', '')
        checkNow.textContent = 'Buscando…'
        try {
          await window.calc.checkUpdates(true)
        } catch {
          toast('No se pudo buscar actualizaciones', 'error')
        } finally {
          checkNow.removeAttribute('disabled')
          checkNow.textContent = 'Buscar ahora'
        }
      },
    },
    'Buscar ahora',
  )

  const backdrop = h(
    'div',
    {
      class: 'modal-backdrop settings-backdrop',
      onclick: (e: Event) => e.target === backdrop && close(),
    },
    h(
      'div',
      { class: 'modal settings', role: 'dialog', 'aria-label': 'Ajustes' },
      h('button', { class: 'icon-btn manual-close', title: 'Cerrar (Esc)', onclick: close }, '✕'),
      h('h2', {}, 'Ajustes'),

      h('h3', {}, 'General'),
      row(
        'Abrir al iniciar sesión',
        loginBox,
        login.available
          ? 'La calculadora se abre sola al encender la Mac o iniciar sesión.'
          : 'Disponible en la app instalada (no en la versión de desarrollo).',
      ),

      h('h3', {}, 'Apariencia'),
      row(
        'Tema',
        segmented<ThemePref>(
          'Tema',
          [
            ['light', '☀︎ Claro'],
            ['dark', '☾ Oscuro'],
            ['system', '◐ Automático'],
          ],
          v.theme,
          (t) => ctrl.setTheme(t),
        ),
        'Automático sigue el tema de tu Mac. Lo que exportas sale siempre en claro.',
      ),

      h('h3', {}, 'Cálculo'),
      row(
        'Ángulos',
        segmented<'deg' | 'rad'>(
          'Ángulos',
          [
            ['deg', 'Grados (DEG)'],
            ['rad', 'Radianes (RAD)'],
          ],
          v.angle,
          (a) => ctrl.setAngle(a),
        ),
      ),
      row(
        'Decimales',
        decimalsSel,
        'Solo cambia cómo se ven los resultados: los cálculos siguen con toda la precisión. Automático muestra hasta 10 cifras, como las calculadoras científicas.',
      ),
      row(
        'Separador decimal',
        segmented<SettingsValues['decimalSeparator']>(
          'Separador decimal',
          [
            ['point', 'Punto'],
            ['comma', 'Coma'],
          ],
          v.decimalSeparator,
          (s) => ctrl.setDecimalSeparator(s),
        ),
        'La coma se usa solo en el modo calculadora (⇧⌘K); ahí los argumentos se separan con punto y coma: mcd(12; 18). La vista completa y el cuaderno usan siempre punto.',
      ),

      h('h3', {}, 'Teclado en pantalla'),
      row('Mostrar el teclado', keypadVisible),
      row(
        'Tipo',
        segmented<SettingsValues['keypadKind']>(
          'Tipo de teclado',
          [
            ['scientific', 'Científico'],
            ['basic', 'Primaria'],
          ],
          v.keypadKind,
          (k) => ctrl.setKeypadKind(k),
        ),
        'Primaria es una calculadora simple, con teclas grandes. Solo cambia la sección Cálculo.',
      ),
      row(
        'Tamaño',
        segmented<SettingsValues['keypadSize']>(
          'Tamaño del teclado',
          [
            ['small', 'Pequeño'],
            ['normal', 'Normal'],
            ['large', 'Grande'],
          ],
          v.keypadSize,
          (s) => {
            ctrl.setKeypadSize(s)
            keypadVisible.checked = true
          },
        ),
      ),

      h('h3', {}, 'Actualizaciones'),
      row(
        'Versión instalada',
        h('span', { class: 'set-value' }, `${info.version}${info.packaged ? '' : ' (desarrollo)'}`),
      ),
      row(
        'Buscar al abrir la app',
        autoUpd,
        'Como máximo una vez al día; solo avisa si hay una versión nueva.',
      ),
      row('Buscar ahora', checkNow),
      row(
        'Página web',
        h(
          'button',
          { class: 'btn', onclick: () => window.open(info.website, '_blank') },
          'Abrir la página',
        ),
        'Descarga, instrucciones de instalación y novedades de cada versión.',
      ),

      h('h3', {}, 'Desinstalar'),
      row(
        'Quitar la app de esta Mac',
        h(
          'button',
          { class: 'btn danger', onclick: () => void window.calc.uninstall() },
          'Desinstalar…',
        ),
        'La app va a la Papelera. Tus cuadernos (.calcnb) y lo que exportaste no se borran.',
      ),
    ),
  )
  document.body.append(backdrop)
}
