import { contextBridge, ipcRenderer } from 'electron'

const api = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
  /** Guarda el cuaderno; path null = «Guardar como». Devuelve la ruta o null si se canceló. */
  saveNotebook: (json: string, path: string | null, title: string): Promise<string | null> =>
    ipcRenderer.invoke('nb:save', json, path, title),
  openNotebook: (): Promise<{ path: string; json: string } | null> => ipcRenderer.invoke('nb:open'),
  exportNotebook: (kind: 'docx' | 'xlsx', json: string): Promise<string | null> =>
    ipcRenderer.invoke('nb:export', kind, json),
  exportPdf: (pageSize: 'Letter' | 'A4', title: string): Promise<string | null> =>
    ipcRenderer.invoke('nb:pdf', pageSize, title),
  print: (pageSize: 'Letter' | 'A4'): Promise<void> => ipcRenderer.invoke('nb:print', pageSize),
  /** Abre un CSV/Excel y devuelve sus filas como texto. */
  importTable: (
    smokePath?: string,
  ): Promise<{ name: string; headers: string[]; rows: string[][] } | null> =>
    ipcRenderer.invoke('file:importTable', smokePath),
  /** Acciones del menú nativo. Devuelve una función para dejar de escuchar. */
  onMenu: (cb: (action: string) => void): (() => void) => {
    const h = (_e: unknown, action: string) => cb(action)
    ipcRenderer.on('menu', h)
    return () => ipcRenderer.off('menu', h)
  },
  /** Cuaderno abierto desde Finder (doble clic en un .calcnb). */
  onOpenFile: (cb: (file: { path: string; json: string }) => void): void => {
    ipcRenderer.on('open-file', (_e, file: { path: string; json: string }) => cb(file))
  },
  appInfo: (): Promise<{ version: string; packaged: boolean; website: string }> =>
    ipcRenderer.invoke('app:info'),
  /** Busca actualizaciones; interactive = true muestra siempre el resultado. */
  checkUpdates: (interactive: boolean): Promise<{ status: string }> =>
    ipcRenderer.invoke('app:checkUpdates', interactive),
  getLoginItem: (): Promise<{ available: boolean; openAtLogin: boolean }> =>
    ipcRenderer.invoke('app:getLoginItem'),
  setLoginItem: (on: boolean): Promise<boolean> => ipcRenderer.invoke('app:setLoginItem', on),
  uninstall: (): Promise<string> => ipcRenderer.invoke('app:uninstall'),
  /** Sale de la app por completo (pregunta antes si hay cambios sin guardar). */
  quit: (): Promise<void> => ipcRenderer.invoke('app:quit'),
  /** Modo de la ventana: completo o «modo calculadora» (compacta), y «Mantener encima». */
  getWindowMode: (): Promise<{ compact: boolean; onTop: boolean }> =>
    ipcRenderer.invoke('win:getMode'),
  setWindowMode: (
    compact: boolean,
    minWidth: number,
    widthDelta?: number,
  ): Promise<{ compact: boolean; onTop: boolean }> =>
    ipcRenderer.invoke('win:setMode', compact, minWidth, widthDelta),
  setOnTop: (on: boolean): Promise<{ compact: boolean; onTop: boolean }> =>
    ipcRenderer.invoke('win:setOnTop', on),
  setTheme: (source: 'system' | 'light' | 'dark'): Promise<void> =>
    ipcRenderer.invoke('theme:set', source),
  pickImage: (): Promise<string | null> => ipcRenderer.invoke('file:pickImage'),
  copyImage: (pngDataUrl: string): Promise<void> => ipcRenderer.invoke('clip:image', pngDataUrl),
  copyRich: (html: string, text: string): Promise<void> =>
    ipcRenderer.invoke('clip:rich', html, text),
  saveImage: (kind: 'png' | 'svg', data: string, name: string): Promise<string | null> =>
    ipcRenderer.invoke('file:image', kind, data, name),
}

export type CalcApi = typeof api

contextBridge.exposeInMainWorld('calc', api)
