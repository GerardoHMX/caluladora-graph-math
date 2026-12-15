/**
 * Menú nativo de macOS en español (6.2). Las acciones que afectan a la interfaz se envían
 * al renderer por el canal «menu».
 */
import {
  app,
  Menu,
  nativeTheme,
  shell,
  type BrowserWindow,
  type MenuItemConstructorOptions,
} from 'electron'
import { reportUpdates } from './update-dialogs'
import { uninstall } from './uninstall'
import { RELEASES_PAGE, WEBSITE } from './updates'

export type MenuAction =
  | 'new'
  | 'open'
  | 'save'
  | 'saveAs'
  | 'export:docx'
  | 'export:xlsx'
  | 'export:pdf'
  | 'print'
  | 'angle'
  | 'keypad:toggle'
  | 'sidebar:toggle'
  | 'keypad:small'
  | 'keypad:normal'
  | 'keypad:large'
  | 'help:manual'
  | 'settings'
  | 'compact:toggle'
  | 'ontop:toggle'
  | `view:${string}`

const VIEWS: Array<[string, string]> = [
  ['calc', 'Cálculo'],
  ['graph', 'Gráficas'],
  ['algebra', 'Álgebra'],
  ['stats', 'Estadística'],
  ['geometry', 'Geometría'],
  ['sheet', 'Hoja'],
  ['tools', 'Herramientas'],
  ['notebook', 'Cuaderno'],
]

export function buildMenu(getWin: () => BrowserWindow | null, isDev: boolean): Menu {
  const send = (action: MenuAction) => () => getWin()?.webContents.send('menu', action)
  const theme = (source: 'system' | 'light' | 'dark') => () => {
    nativeTheme.themeSource = source
    getWin()?.webContents.send('menu', `theme:${source}`)
  }
  const template: MenuItemConstructorOptions[] = [
    {
      label: app.name,
      submenu: [
        { role: 'about', label: `Acerca de ${app.name}` },
        { label: 'Buscar actualizaciones…', click: () => void reportUpdates(getWin(), true) },
        { type: 'separator' },
        { label: 'Ajustes…', accelerator: 'CmdOrCtrl+,', click: send('settings') },
        { type: 'separator' },
        { role: 'services', label: 'Servicios' },
        { type: 'separator' },
        { role: 'hide', label: `Ocultar ${app.name}` },
        { role: 'hideOthers', label: 'Ocultar otros' },
        { role: 'unhide', label: 'Mostrar todo' },
        { type: 'separator' },
        { label: `Desinstalar ${app.name}…`, click: () => void uninstall(getWin()) },
        { role: 'quit', label: `Salir de ${app.name}` },
      ],
    },
    {
      label: 'Archivo',
      submenu: [
        { label: 'Nuevo cuaderno', accelerator: 'CmdOrCtrl+N', click: send('new') },
        { label: 'Abrir…', accelerator: 'CmdOrCtrl+O', click: send('open') },
        {
          role: 'recentDocuments',
          label: 'Abrir reciente',
          submenu: [{ role: 'clearRecentDocuments', label: 'Borrar menú' }],
        },
        { type: 'separator' },
        { label: 'Guardar', accelerator: 'CmdOrCtrl+S', click: send('save') },
        { label: 'Guardar como…', accelerator: 'Shift+CmdOrCtrl+S', click: send('saveAs') },
        { type: 'separator' },
        {
          label: 'Exportar cuaderno',
          submenu: [
            { label: 'Word (.docx)…', accelerator: 'CmdOrCtrl+E', click: send('export:docx') },
            {
              label: 'Excel (.xlsx)…',
              accelerator: 'Shift+CmdOrCtrl+E',
              click: send('export:xlsx'),
            },
            { label: 'PDF…', click: send('export:pdf') },
          ],
        },
        { label: 'Imprimir…', accelerator: 'CmdOrCtrl+P', click: send('print') },
        { type: 'separator' },
        { role: 'close', label: 'Cerrar ventana' },
      ],
    },
    {
      label: 'Edición',
      submenu: [
        { role: 'undo', label: 'Deshacer' },
        { role: 'redo', label: 'Rehacer' },
        { type: 'separator' },
        { role: 'cut', label: 'Cortar' },
        { role: 'copy', label: 'Copiar' },
        { role: 'paste', label: 'Pegar' },
        { role: 'selectAll', label: 'Seleccionar todo' },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        ...VIEWS.map(([id, label], i): MenuItemConstructorOptions => ({
          label,
          accelerator: `CmdOrCtrl+${i + 1}`,
          click: send(`view:${id}`),
        })),
        { type: 'separator' },
        {
          id: 'compact',
          label: 'Modo calculadora',
          type: 'checkbox',
          accelerator: 'Shift+CmdOrCtrl+K',
          click: send('compact:toggle'),
        },
        {
          label: 'Contraer o expandir barra lateral',
          accelerator: 'Ctrl+Cmd+S',
          click: send('sidebar:toggle'),
        },
        { label: 'Grados / radianes', accelerator: 'CmdOrCtrl+D', click: send('angle') },
        {
          label: 'Mostrar u ocultar teclado',
          accelerator: 'CmdOrCtrl+K',
          click: send('keypad:toggle'),
        },
        {
          label: 'Tamaño del teclado',
          submenu: [
            { label: 'Pequeño', click: send('keypad:small') },
            { label: 'Normal', click: send('keypad:normal') },
            { label: 'Grande', click: send('keypad:large') },
          ],
        },
        {
          label: 'Apariencia',
          submenu: [
            { label: 'Automática (como el sistema)', click: theme('system') },
            { label: 'Clara', click: theme('light') },
            { label: 'Oscura', click: theme('dark') },
          ],
        },
        { type: 'separator' },
        { role: 'resetZoom', label: 'Tamaño real' },
        { role: 'zoomIn', label: 'Acercar' },
        { role: 'zoomOut', label: 'Alejar' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Pantalla completa' },
        ...(isDev
          ? ([
              { type: 'separator' },
              { role: 'reload', label: 'Recargar' },
              { role: 'toggleDevTools', label: 'Herramientas de desarrollo' },
            ] as MenuItemConstructorOptions[])
          : []),
      ],
    },
    {
      label: 'Ventana',
      role: 'windowMenu',
      submenu: [
        { role: 'minimize', label: 'Minimizar' },
        { role: 'zoom', label: 'Zoom' },
        {
          id: 'ontop',
          label: 'Mantener encima (modo calculadora)',
          type: 'checkbox',
          accelerator: 'Alt+CmdOrCtrl+T',
          click: send('ontop:toggle'),
        },
        { type: 'separator' },
        { role: 'front', label: 'Traer todo al frente' },
      ],
    },
    {
      label: 'Ayuda',
      role: 'help',
      submenu: [
        { label: 'Manual de usuario', accelerator: 'CmdOrCtrl+?', click: send('help:manual') },
        { type: 'separator' },
        {
          label: `Página web de ${app.name}`,
          click: () => void shell.openExternal(WEBSITE),
        },
        { label: 'Novedades de cada versión', click: () => void shell.openExternal(RELEASES_PAGE) },
        { label: 'Buscar actualizaciones…', click: () => void reportUpdates(getWin(), true) },
      ],
    },
  ]
  return Menu.buildFromTemplate(template)
}
