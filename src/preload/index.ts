import { contextBridge } from 'electron'

const api = {
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
  },
}

export type CalcApi = typeof api

contextBridge.exposeInMainWorld('calc', api)
