// Sustituto de «unzipper» en el empaquetado del proceso principal.
// ExcelJS solo lo usa en su lector por flujo (WorkbookReader), que la app no utiliza:
// la lectura de .xlsx se hace con wb.xlsx.load() (JSZip). Así no se incluyen unzipper,
// binary ni buffers (este último sin licencia declarada; ver PLAN.md).
function unavailable() {
  throw new Error('La lectura de Excel por flujo no está disponible en esta app')
}
module.exports = { Parse: unavailable, Open: { buffer: unavailable, file: unavailable } }
