/**
 * Coma decimal del modo calculadora. El motor, el historial y el cuaderno trabajan siempre con
 * punto; estas funciones solo traducen lo que se escribe y lo que se ve.
 * Con coma decimal, los argumentos se separan con punto y coma: [1.5, 2] ↔ [1,5; 2].
 */

/** Trozos que no son separadores: \left. y \right. (delimitador vacío) y espacios \, \; \: */
const KEEP = String.raw`\\(?:left|right)\s*\.|\\[,;:]`

/** LaTeX con punto → LaTeX con coma. «{,}» evita el espacio que TeX pone tras una coma. */
export function toCommaLatex(latex: string): string {
  return latex.replace(new RegExp(String.raw`${KEEP}|\{,\}|[.,]`, 'g'), (m) =>
    m === '.' ? '{,}' : m === ',' ? ';' : m,
  )
}

/** LaTeX escrito con coma → LaTeX con punto. Un punto escrito también vale como decimal. */
export function fromCommaLatex(latex: string): string {
  return latex.replace(new RegExp(String.raw`${KEEP}|\{,\}|[,;]`, 'g'), (m) =>
    m === '{,}' || m === ',' ? '.' : m === ';' ? ',' : m,
  )
}

/** Texto plano de un resultado (copiar): «[1.5, 2]» → «[1,5; 2]». */
export function toCommaText(text: string): string {
  return text.replace(/\.(?=\d)|,/g, (m) => (m === '.' ? ',' : ';'))
}
