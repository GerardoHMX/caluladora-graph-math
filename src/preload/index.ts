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
  copyImage: (pngDataUrl: string): Promise<void> => ipcRenderer.invoke('clip:image', pngDataUrl),
  copyRich: (html: string, text: string): Promise<void> =>
    ipcRenderer.invoke('clip:rich', html, text),
  saveImage: (kind: 'png' | 'svg', data: string, name: string): Promise<string | null> =>
    ipcRenderer.invoke('file:image', kind, data, name),
}

export type CalcApi = typeof api

contextBridge.exposeInMainWorld('calc', api)
