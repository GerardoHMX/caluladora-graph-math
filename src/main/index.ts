import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, shell } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { buildDocx } from '../export/docx-export'
import { buildXlsx } from '../export/xlsx-export'
import { importCsv, importXlsx } from '../export/import-table'
import { parseNotebook } from '../notebook/model'

app.setName('Calculadora Gráfica')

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

  ipcMain.handle('nb:export', async (e, kind: 'docx' | 'xlsx', json: string) => {
    const nb = parseNotebook(json)
    const label = kind === 'docx' ? 'Documento de Word' : 'Libro de Excel'
    const target = await askSavePath(winOf(e), nb.meta.title, kind, label)
    if (!target) return null
    const data = kind === 'docx' ? await buildDocx(nb) : await buildXlsx(nb)
    await writeFile(target, data)
    if (!SMOKE_OUT) void shell.openPath(target)
    return target
  })

  ipcMain.handle('nb:pdf', async (e, pageSize: 'Letter' | 'A4', title: string) => {
    const win = winOf(e)
    const target = await askSavePath(win, title, 'pdf', 'PDF')
    if (!target) return null
    const data = await win.webContents.printToPDF({
      pageSize,
      printBackground: true,
      margins: { top: 0.6, bottom: 0.6, left: 0.7, right: 0.7 }, // pulgadas
    })
    await writeFile(target, data)
    if (!SMOKE_OUT) void shell.openPath(target)
    return target
  })

  ipcMain.handle(
    'nb:print',
    (e, pageSize: 'Letter' | 'A4') =>
      new Promise<void>((resolve) => {
        winOf(e).webContents.print({ pageSize, printBackground: true }, () => resolve())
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
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    title: 'Calculadora Gráfica',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  win.once('ready-to-show', () => win.show())

  // Avisar si el cuaderno tiene cambios sin guardar.
  let confirmedClose = false
  win.on('close', (e) => {
    if (confirmedClose) return
    e.preventDefault()
    win.webContents
      .executeJavaScript(
        'Boolean(window.__app && window.__app.state.dirty && window.__app.state.notebook.blocks.length)',
      )
      .catch(() => false)
      .then((dirty: boolean) => {
        if (dirty) {
          const choice = dialog.showMessageBoxSync(win, {
            type: 'warning',
            buttons: ['Cancelar', 'Cerrar sin guardar'],
            defaultId: 0,
            cancelId: 0,
            message: 'El cuaderno tiene cambios sin guardar.',
            detail: 'Si cierras ahora, se perderán.',
          })
          if (choice === 0) return
        }
        confirmedClose = true
        win.close()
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
  if (!app.isPackaged && devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(import.meta.dirname, '../renderer/index.html'))
  }
}

void app.whenReady().then(() => {
  registerIpc()
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
