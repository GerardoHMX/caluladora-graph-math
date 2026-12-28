/** Explicación, en palabras sencillas, de los mensajes de error del motor. */
const PLAIN: Record<string, string> = {
  'Error de sintaxis': 'la operación está incompleta o tiene un signo de más. Revisa qué falta.',
  'Error matemático': 'esta operación no tiene un resultado válido.',
  'Error matemático: división entre cero o desbordamiento':
    'se dividió entre cero o el resultado es demasiado grande.',
  'Error de dimensiones': 'los tamaños de las matrices o vectores no son compatibles.',
}

/** El mismo mensaje cuando se escribe con coma decimal. */
function withComma(message: string): string {
  if (message.startsWith('Número no válido')) return message.replace(/\./g, ',')
  return message
    .replace(/^Número de argumentos incorrecto$/, '$& (sepáralos con punto y coma)')
    .replace(/^Coma fuera (.*)\(usa punto decimal\)$/, 'Punto y coma fuera $1(usa coma decimal)')
    .replace(/^Punto decimal/, 'Coma decimal')
}

/** Mensaje que dice expresamente que hay un error y por qué: «Error: falta cerrar un paréntesis». */
export function errorText(message: string, comma = false): string {
  if (comma) message = withComma(message)
  const unset = /^Variable sin valor: (.+)$/.exec(message)
  if (unset) return `Error: «${unset[1]}» no tiene un valor. Guárdalo antes, por ejemplo 5 → A.`
  const why =
    PLAIN[message] ?? message.replace(/^Error( matemático| de sintaxis| de dimensiones)?:?\s*/, '')
  if (!why) return 'Error: no se pudo calcular.'
  // Minúscula tras los dos puntos, salvo siglas o nombres (X, MatA…).
  const start = /^[A-ZÁÉÍÓÚ][a-záéíóú]/.test(why) && !/^Mat[A-F]/.test(why)
  return `Error: ${start ? why[0]!.toLowerCase() + why.slice(1) : why}`
}
