import {
  app,
  BrowserWindow,
  clipboard,
  ClipboardItem,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  shell,
} from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { setDecimals } from '../engine/core/format'
import { buildDocx } from '../export/docx-export'
import { buildXlsx } from '../export/xlsx-export'
import { importCsv, importXlsx } from '../export/import-table'
import { parseNotebook } from '../notebook/model'
import { buildMenu } from './menu'
import { reportUpdates } from './update-dialogs'
import { WEBSITE } from './updates'
import { uninstall } from './uninstall'
import { initialBounds, modeInfo, setMode, setOnTop, trackWindow } from './window-mode'

app.setName('Calculadora Gráfica')
app.setAboutPanelOptions({
  applicationName: 'Calculadora Gráfica',
  applicationVersion: app.getVersion(),
  copyright: '© 2026 Tu web a precio de estudiante — Licencia MIT',
  credits: 'Calculadora científica y graficadora para macOS.',
})

let mainWindow: BrowserWindow | null = null
/** Se pidió salir de la app (⌘Q, menú o botón Salir), no solo cerrar la ventana. */
let quitting = false
app.on('before-quit', () => {
  quitting = true
})
/** Archivo .calcnb abierto desde Finder antes de que la ventana esté lista. */
let pendingOpen: string | null = null

async function sendOpenFile(path: string): Promise<void> {
  if (!mainWindow) {
    pendingOpen = path
    return
  }
  try {
    const json = await readFile(path, 'utf8')
    mainWindow.webContents.send('open-file', { path, json })
    app.addRecentDocument(path)
  } catch {
    dialog.showErrorBox('No se pudo abrir', path)
  }
}

app.on('open-file', (e, path) => {
  e.preventDefault()
  void sendOpenFile(path)
})

// Pruebas automáticas: los diálogos de guardar escriben en esta carpeta sin preguntar.
const SMOKE_OUT = process.env['CALC_SMOKE_OUT']

function safeName(title: string): string {
  return (
    title
      .replace(/[/\\?%*:|"<>]/g, '-')
      .trim()
      .slice(0, 80) || 'Cuaderno'
  )
}

async function askSavePath(
  win: BrowserWindow,
  name: string,
  ext: string,
  label: string,
): Promise<string | null> {
  if (SMOKE_OUT) return join(SMOKE_OUT, `${safeName(name)}.${ext}`)
  const res = await dialog.showSaveDialog(win, {
    defaultPath: join(app.getPath('documents'), `${safeName(name)}.${ext}`),
    filters: [{ name: label, extensions: [ext] }],
  })
  return res.canceled || !res.filePath ? null : res.filePath
}

function registerIpc(): void {
  const winOf = (e: Electron.IpcMainInvokeEvent) => BrowserWindow.fromWebContents(e.sender)!

  ipcMain.handle('nb:save', async (e, json: string, path: string | null, title: string) => {
    const target =
      path ?? (await askSavePath(winOf(e), title, 'calcnb', 'Cuaderno de la calculadora'))
    if (!target) return null
    await writeFile(target, json, 'utf8')
    app.addRecentDocument(target)
    return target
  })

  ipcMain.handle('nb:open', async (e) => {
    const res = await dialog.showOpenDialog(winOf(e), {
      properties: ['openFile'],
      filters: [{ name: 'Cuaderno de la calculadora', extensions: ['calcnb'] }],
    })
    const path = res.filePaths[0]
    if (res.canceled || !path) return null
    return { path, json: await readFile(path, 'utf8') }
  })

  ipcMain.handle('nb:export', async (e, kind: 'docx' | 'xlsx', json: string, decimals) => {
    // Las tablas de Word se escriben con los decimales elegidos en Ajustes.
    setDecimals(typeof decimals === 'number' ? decimals : null)
    const nb = parseNotebook(json)
    const label = kind === 'docx' ? 'Documento de Word' : 'Libro de Excel'
    const target = await askSavePath(winOf(e), nb.meta.title, kind, label)
    if (!target) return null
    const data = kind === 'docx' ? await buildDocx(nb) : await buildXlsx(nb)
    await writeFile(target, data)
    if (!SMOKE_OUT) void shell.openPath(target)
    return target
  })

  ipcMain.handle('nb:pdf', async (e, title: string) => {
    const win = winOf(e)
    const target = await askSavePath(win, title, 'pdf', 'PDF')
    if (!target) return null
    const data = await win.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0.6, bottom: 0.6, left: 0.7, right: 0.7 }, // pulgadas
    })
    await writeFile(target, data)
    if (!SMOKE_OUT) void shell.openPath(target)
    return target
  })

  ipcMain.handle(
    'nb:print',
    (e) =>
      new Promise<void>((resolve) => {
        winOf(e).webContents.print({ pageSize: 'A4', printBackground: true }, () => resolve())
      }),
  )

  ipcMain.handle('file:importTable', async (e, smokePath?: string) => {
    let path = SMOKE_OUT && smokePath ? smokePath : undefined
    if (!path) {
      const res = await dialog.showOpenDialog(winOf(e), {
        properties: ['openFile'],
        filters: [{ name: 'Datos (CSV, TXT, Excel)', extensions: ['csv', 'txt', 'tsv', 'xlsx'] }],
      })
      path = res.filePaths[0]
      if (res.canceled || !path) return null
    }
    const name = basename(path)
    if (/\.xlsx$/i.test(path)) return importXlsx(name, await readFile(path))
    return importCsv(name, await readFile(path, 'utf8'))
  })

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    packaged: app.isPackaged,
    website: WEBSITE,
  }))

  ipcMain.handle('app:checkUpdates', async (e, interactive: boolean) => {
    // Las pruebas automáticas no consultan internet en segundo plano.
    if (!interactive && (!app.isPackaged || process.env['CALC_SMOKE_SCREENSHOT']))
      return { status: 'skipped' }
    return reportUpdates(winOf(e), interactive)
  })

  // Abrir al iniciar sesión (solo en la app instalada).
  ipcMain.handle('app:getLoginItem', () => ({
    available: app.isPackaged,
    openAtLogin: app.isPackaged && app.getLoginItemSettings().openAtLogin,
  }))
  ipcMain.handle('app:setLoginItem', (_e, on: boolean) => {
    if (!app.isPackaged) return false
    app.setLoginItemSettings({ openAtLogin: Boolean(on) })
    return app.getLoginItemSettings().openAtLogin
  })

  ipcMain.handle('app:uninstall', (e) => uninstall(winOf(e)))
  ipcMain.handle('app:quit', () => app.quit())
  ipcMain.handle('win:getMode', () => modeInfo())
  ipcMain.handle('win:setMode', (e, compact: boolean, minWidth: number, widthDelta?: number) =>
    setMode(winOf(e), compact, minWidth, widthDelta),
  )
  ipcMain.handle('win:setOnTop', (e, on: boolean) => setOnTop(winOf(e), on))

  ipcMain.handle('theme:set', (_e, source: 'system' | 'light' | 'dark') => {
    nativeTheme.themeSource = source
  })

  ipcMain.handle('file:pickImage', async (e) => {
    const res = await dialog.showOpenDialog(winOf(e), {
      properties: ['openFile'],
      filters: [{ name: 'Imagen', extensions: ['png', 'jpg', 'jpeg'] }],
    })
    const path = res.filePaths[0]
    if (res.canceled || !path) return null
    // Se reduce a 400 px de alto como máximo para no inflar el cuaderno.
    let img = nativeImage.createFromPath(path)
    if (img.isEmpty()) throw new Error('No se pudo leer la imagen')
    const { height } = img.getSize()
    if (height > 400) img = img.resize({ height: 400, quality: 'best' })
    return img.toDataURL()
  })

  ipcMain.handle('clip:image', async (_e, dataUrl: string) => {
    const png = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64')
    await clipboard.write([
      new ClipboardItem({ 'image/png': new Blob([png], { type: 'image/png' }) }),
    ])
  })

  ipcMain.handle('clip:rich', async (_e, html: string, text: string) => {
    await clipboard.write([new ClipboardItem({ 'text/html': html, 'text/plain': text })])
  })

  ipcMain.handle('file:image', async (e, kind: 'png' | 'svg', data: string, name: string) => {
    const target = await askSavePath(
      winOf(e),
      name,
      kind,
      kind === 'png' ? 'Imagen PNG' : 'Imagen SVG',
    )
    if (!target) return null
    const buf =
      kind === 'png'
        ? Buffer.from(data.replace(/^data:image\/png;base64,/, ''), 'base64')
        : Buffer.from(data, 'utf8')
    await writeFile(target, buf)
    return target
  })
}

function createWindow(): void {
  // Tamaño y posición con que se cerró (en el modo completo o en el modo calculadora).
  const win = new BrowserWindow({
    ...initialBounds(),
    show: false,
    title: 'Calculadora Gráfica',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 18, y: 19 },
    // Barra lateral translúcida al estilo de macOS.
    vibrancy: 'sidebar',
    visualEffectState: 'followWindow',
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  mainWindow = win
  trackWindow(win)
  win.once('ready-to-show', () => win.show())
  win.on('closed', () => {
    if (mainWindow === win) mainWindow = null
  })
  win.webContents.once('did-finish-load', () => {
    if (pendingOpen) {
      const p = pendingOpen
      pendingOpen = null
      void sendOpenFile(p)
    }
  })

  // Avisar si el cuaderno tiene cambios sin guardar.
  let confirmedClose = false
  win.on('close', (e) => {
    if (confirmedClose) return
    e.preventDefault()
    win.webContents
      .executeJavaScript('Boolean(window.__app && window.__app.state.unsavedWork)')
      .catch(() => false)
      .then((dirty: boolean) => {
        if (dirty) {
          const choice = dialog.showMessageBoxSync(win, {
            type: 'warning',
            buttons: ['Cancelar', 'Cerrar sin guardar'],
            defaultId: 0,
            cancelId: 0,
            message: 'Hay cambios sin guardar.',
            detail:
              'Si cierras ahora, perderás lo que no hayas guardado del cuaderno, la hoja y la geometría.',
          })
          if (choice === 0) {
            quitting = false
            return
          }
        }
        confirmedClose = true
        win.close()
        // ⌘Q o el botón Salir: el cierre de la ventana se detuvo para preguntar; ahora sí sale.
        if (quitting) app.quit()
      })
  })

  // Los enlaces externos se abren en el navegador, nunca dentro de la app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })

  // Pruebas de humo:
  //   CALC_SMOKE_SCREENSHOT=/ruta.png  guarda una captura y cierra la app.
  //   CALC_SMOKE_SCRIPT=/ruta.js       ejecuta ese JS en la ventana antes de la captura.
  const smokePath = process.env['CALC_SMOKE_SCREENSHOT']
  if (smokePath) {
    win.webContents.on('console-message', (event) => {
      const { level, message } = event as unknown as { level: string; message: string }
      process.stdout.write(`[renderer:${level}] ${message}\n`)
    })
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        // CALC_SMOKE_TYPE='["1/3›+1/6", …]': teclea cada entrada con eventos reales y pulsa Enter.
        // «›» = flecha derecha (salir de una plantilla).
        const typed = process.env['CALC_SMOKE_TYPE']
        if (typed) {
          const SHIFTED: Record<string, string> = {
            '^': '6',
            '(': '9',
            ')': '0',
            '!': '1',
            '*': '8',
            '+': '=',
            '|': '\\',
            '%': '5',
          }
          const key = (
            keyCode: string,
            modifiers: Electron.InputEvent['modifiers'] = [],
            char?: string,
          ) => {
            win.webContents.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
            if (char) win.webContents.sendInputEvent({ type: 'char', keyCode: char, modifiers })
            win.webContents.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
          }
          for (const text of JSON.parse(typed) as string[]) {
            await win.webContents.executeJavaScript(
              'window.__app.calcView.field.value = ""; window.__app.calcView.field.focus()',
            )
            for (const ch of text) {
              if (ch === '›') key('Right')
              else if (ch in SHIFTED) key(SHIFTED[ch]!, ['shift'], ch)
              else key(ch, [], ch)
              await new Promise((r) => setTimeout(r, 30))
            }
            await new Promise((r) => setTimeout(r, 500)) // atajos de MathLive
            key('Enter')
            await new Promise((r) => setTimeout(r, 200))
          }
        }
        // CALC_SMOKE_MENU='["view:stats", …]': acciones del menú nativo, como si se eligieran.
        const menuActions = process.env['CALC_SMOKE_MENU']
        if (menuActions) {
          for (const a of JSON.parse(menuActions) as string[]) {
            win.webContents.send('menu', a)
            await new Promise((r) => setTimeout(r, 250))
          }
        }
        const scriptPath = process.env['CALC_SMOKE_SCRIPT']
        if (scriptPath) {
          try {
            const result: unknown = await win.webContents.executeJavaScript(
              readFileSync(scriptPath, 'utf8'),
            )
            process.stdout.write(`[smoke] ${basename(scriptPath)}: ${JSON.stringify(result)}\n`)
          } catch (err) {
            process.stdout.write(`[smoke] error: ${String(err)}\n`)
          }
        }
        const image = await win.webContents.capturePage()
        writeFileSync(smokePath, image.toPNG())
        app.exit(0)
      }, 1200)
    })
  }

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  // La página sabe desde el principio si la ventana se abre en modo calculadora (sin parpadeo).
  const mode = modeInfo().compact ? 'compact' : 'normal'
  if (!app.isPackaged && devUrl) {
    void win.loadURL(`${devUrl}?mode=${mode}`)
  } else {
    void win.loadFile(join(import.meta.dirname, '../renderer/index.html'), { query: { mode } })
  }
}

void app.whenReady().then(() => {
  Menu.setApplicationMenu(buildMenu(() => mainWindow, !app.isPackaged))
  if (!app.isPackaged && process.platform === 'darwin') {
    const icon = join(import.meta.dirname, '../../build/icon.png')
    const img = nativeImage.createFromPath(icon)
    if (!img.isEmpty()) app.dock?.setIcon(img)
  }
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Una sola ventana, como la Calculadora de macOS: al cerrarla, la app termina por completo.
app.on('window-all-closed', () => app.quit())
