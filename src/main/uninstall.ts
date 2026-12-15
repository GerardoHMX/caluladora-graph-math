/**
 * Desinstalar: mueve la app a la Papelera (recuperable) y, si el usuario lo pide, también sus
 * datos internos (preferencias, caché). Nunca toca los cuadernos .calcnb ni lo exportado.
 */
import { app, dialog, session, shell, type BrowserWindow } from 'electron'
import { basename, resolve } from 'node:path'

/** Ruta del paquete .app en ejecución (…/Calculadora Grafica.app). */
export function appBundlePath(exe = app.getPath('exe')): string {
  return resolve(exe, '../../..')
}

/** ¿Es una ruta segura de mover a la Papelera? (debe ser nuestro paquete .app) */
export function isSafeBundle(path: string): boolean {
  return (
    /\.app$/i.test(path) &&
    /^Calculadora Gr[aá]fica\.app$/i.test(basename(path)) &&
    path.split('/').length > 2
  )
}

export type UninstallResult = 'cancelled' | 'development' | 'done' | 'error'

export async function uninstall(win: BrowserWindow | null): Promise<UninstallResult> {
  const show = (opts: Electron.MessageBoxOptions) =>
    win ? dialog.showMessageBox(win, opts) : dialog.showMessageBox(opts)
  if (!app.isPackaged) {
    await show({
      type: 'info',
      message: 'La desinstalación solo está disponible en la app instalada.',
      detail: 'Estás usando la versión de desarrollo (npm run dev).',
    })
    return 'development'
  }
  const bundle = appBundlePath()
  if (!isSafeBundle(bundle)) {
    await show({
      type: 'error',
      message: 'No se pudo localizar la app para desinstalarla.',
      detail: bundle,
    })
    return 'error'
  }
  // Pruebas automáticas: confirma sin preguntar y nunca borra los datos.
  const auto = process.env['CALC_SMOKE_UNINSTALL'] === '1'
  const answer = auto
    ? { response: 1, checkboxChecked: false }
    : await show({
        type: 'warning',
        buttons: ['Cancelar', 'Desinstalar'],
        defaultId: 0,
        cancelId: 0,
        message: '¿Desinstalar Calculadora Gráfica?',
        detail:
          'La app se moverá a la Papelera (puedes recuperarla mientras no la vacíes).\n\n' +
          'Tus cuadernos (.calcnb) y los archivos que exportaste NO se borran.',
        checkboxLabel: 'Borrar también mis preferencias y los datos internos de la app',
        checkboxChecked: false,
      })
  if (answer.response !== 1) return 'cancelled'
  try {
    if (answer.checkboxChecked) {
      await session.defaultSession.clearStorageData()
      await shell.trashItem(app.getPath('userData'))
    }
    app.clearRecentDocuments()
    await shell.trashItem(bundle)
  } catch (err) {
    await show({
      type: 'error',
      message: 'No se pudo completar la desinstalación.',
      detail: String(err),
    })
    return 'error'
  }
  if (!auto) {
    await show({
      type: 'info',
      message: 'Calculadora Gráfica se movió a la Papelera.',
      detail:
        'Para terminar, vacía la Papelera. Si cambias de opinión, arrástrala de vuelta a Aplicaciones.',
    })
  }
  setTimeout(() => app.exit(0), 50)
  return 'done'
}
