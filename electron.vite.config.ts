import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'

export default defineConfig({
  main: {
    // Las librerías del proceso principal (docx, exceljs, mathjs) se empaquetan en el
    // código: así el .app no necesita node_modules (ver «Tamaño de la app» en PLAN.md).
    build: { externalizeDeps: false },
    resolve: {
      alias: {
        // Excluye unzipper/binary/buffers (solo los usa el lector por flujo de ExcelJS).
        unzipper: resolve('src/main/stubs/unzipper.cjs'),
      },
    },
  },
  preload: {
    // Sandboxed preloads must be CommonJS.
    build: {
      rollupOptions: {
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    resolve: {
      alias: {
        '@engine': resolve('src/engine'),
      },
    },
  },
})
