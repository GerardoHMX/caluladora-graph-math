# Manual de usuario — Calculadora Gráfica

Calculadora científica y graficadora para macOS. Calcula, grafica, resuelve, analiza datos y arma un **cuaderno de trabajo** que puedes entregar en **Word**, **Excel** o **PDF**.

## Primeros pasos

- La barra lateral de la izquierda tiene las secciones: **Cálculo, Gráficas, Álgebra, Estadística, Geometría, Hoja de cálculo, Herramientas y Cuaderno** (⌘1 a ⌘8). Abajo están **Ajustes** y **Salir**, que cierra la app por completo (igual que ⌘Q o cerrar la ventana; si el cuaderno tiene cambios sin guardar, pregunta antes). El botón de barra lateral, arriba a la izquierda, la contrae para que solo se vean los iconos (⌃⌘S o **Ver → Contraer o expandir barra lateral**); la app lo recuerda.
- A la derecha está el **teclado en pantalla**. Puedes ocultarlo (⌘K) o cambiar su tamaño en **Ver → Tamaño del teclado**.
- Arriba a la derecha, **DEG | RAD** cambia entre grados y radianes (⌘D). La app recuerda tu elección.
- Junto a él, el icono de teclado lo muestra u oculta, y el icono de sol, luna o círculo cambia el tema entre claro, oscuro y automático (también en **Ajustes** y en **Ver → Apariencia**). Lo que exportas a Word, Excel o PDF sale siempre en claro, listo para imprimir.
- **En la vida real** (en todas las secciones menos Cálculo y Cuaderno) muestra cómo la usan distintas profesiones: carga el caso y explica qué significa el resultado.
- Todo lo que vacía, reemplaza o reinicia tu trabajo **avisa antes** de borrarlo. Guarda con ⌘S el cuaderno, la hoja y la geometría; los datos de Estadística y las funciones de Gráficas se conservan si los añades al cuaderno.
- En cualquier resultado, **+ Cuaderno** lo añade a tu reporte.
- ¿Primera vez? En cada sección, el botón **?** explica cómo usarla, trae ejemplos listos para **Probar** y muestra un recorrido que señala cada botón.

## Escribir fórmulas

Puedes usar el teclado en pantalla o el de la Mac:

| Escribes                        | Obtienes                                |
| ------------------------------- | --------------------------------------- |
| `/`                             | fracción (con → sales del denominador)  |
| `^`                             | exponente (con → sales del exponente)   |
| `sqrt`                          | raíz cuadrada                           |
| `pi`                            | π                                       |
| `sen`, `cos`, `tg`, `log`, `ln` | funciones (log = decimal, ln = natural) |
| `5 → A` (tecla →)               | guarda 5 en la variable A               |
| Enter                           | EXE (calcular)                          |
| Esc                             | AC (borrar)                             |

En el teclado en pantalla, **SHIFT** da la segunda función de cada tecla (en naranja) y **ALPHA** escribe las variables A–F, M, X, Y (en rojo). La tecla se enciende y arriba aparece un aviso mientras espera la siguiente; púlsala otra vez para cancelar. Las pestañas **f(x)**, **Matriz**, **ℂ** y **Estad.** tienen más funciones.

**Teclado de primaria**: el botón **Primaria**, arriba del teclado en Cálculo (o **Ajustes → Teclado en pantalla → Tipo**), lo cambia por una calculadora simple con teclas grandes: números, las cuatro operaciones, fracciones, paréntesis y porcentaje. **Científica** regresa al teclado completo. Las demás secciones usan siempre el científico.

**¿Primera calculadora científica?** Pulsa **¿Cómo se usa?**, arriba del teclado (también en el modo calculadora): explica SHIFT, ALPHA, ◀ ▶, DEL y AC, y hace demostraciones pulsando las teclas una a una.

## Cálculo

- **Resultados exactos**: las fracciones, las raíces y las constantes se conservan como símbolos: `2π + 3π` da `5π`, `√8 + √2` da `3√2` y `sen(60°)` da `√3/2`. **Ans** y las variables también los guardan, así que puedes encadenar operaciones y pasar a decimal solo al final.
- **S⇔D**, junto a EXE, cambia el último resultado entre símbolo o fracción y decimal. Para cambiar cualquier otro, haz clic en él.
- **Letras sin valor**: puedes operar con ellas (`2k + 3k` da `5k`) y debajo se avisa «k sin valor». Cuando la guardes (`4 → k`), haz clic en `5k` y verás `20`. Dentro de funciones como `sen(k)` o `ln(k)`, la letra sí necesita un valor.
- **Polinomios**: los cocientes se simplifican, `(k² − 1)/(k − 1)` da `k + 1`, suponiendo que lo que se cancela no es cero. **FACT** (SHIFT + °) los factoriza: `factorizar(k² − 1)` da `(k − 1)(k + 1)`. Como una letra puede ser negativa, `√(k²)` da `|k|`.
- **Decimales** (en **Ajustes**): de 0 a 9, o **Automático**, que muestra hasta 10 cifras como las calculadoras científicas. Solo redondea lo que se ve; los cálculos, Ans y el Excel exportado conservan toda la precisión. Los enteros no llevan decimales y el dinero siempre lleva dos.
- **Separador decimal** (en **Ajustes**): punto (por defecto) o coma. La coma se usa solo en el **modo calculadora**, donde aparece el aviso **0,0** junto a DEG/RAD y los argumentos se separan con punto y coma: `mcd(12; 18)`, `[1,5; 2]`. La vista completa y el cuaderno usan siempre punto, también con los cálculos que añadas desde el modo calculadora.
- Variables (`5 → A`), **Ans** (último resultado), factorial, nCr, nPr, MCD, MCM, factorización de enteros (FACT).
- Integrales definidas, derivadas en un punto y sumatorios desde la pestaña **f(x)** del teclado.
- Matrices (`MatA`…`MatF`), vectores `[1,2,3]`, números complejos (`3+4i`, forma polar `5∠30`).
- Probabilidad: `normcd(a, b, μ, σ)`, `invnorm(p)`, `binompdf(k, n, p)`…
- **▲ / ▼** con la entrada vacía recuperan las operaciones anteriores para corregirlas o repetirlas.
- **Modo calculadora** (⇧⌘K, botón con forma de calculadora arriba a la derecha o **Ver → Modo calculadora**): la ventana se vuelve compacta, como una calculadora de mano, con una pantalla alta que muestra varias operaciones y el teclado debajo. El botón de historial abre a la derecha la lista de operaciones con **Copiar** y **+ Cuaderno**; **Borrar** la vacía. El botón de chincheta (⌥⌘T) la **mantiene encima** de las demás ventanas, útil junto a Word o Excel. La flecha diagonal (o ⇧⌘K) vuelve a la vista completa; elegir otra sección también. La app recuerda el modo, la posición y el tamaño de cada vista.

## Gráficas

- Hasta 6 funciones: **y = f(x)**, **paramétricas** x(t), y(t) y **polares** r(θ).
- Si escribes letras sin valor (por ejemplo `ax² + bx + c`) aparecen **deslizadores** para cambiarlas.
- Arrastra para mover, rueda para acercar. **Estándar**, **Trig**, **Ajustar Y** y **1:1** ajustan la ventana.
- **Análisis**: raíces, máximos y mínimos, corte con el eje Y, intersecciones, derivada y tangente en x₀, límite, integral con área sombreada y máximo/mínimo absolutos en [a, b].
- **3D** abre las gráficas en tres dimensiones (están en Geometría → Espacio 3D).
- **Tabla** muestra valores; puedes copiarla o añadirla al cuaderno.

## Álgebra

- **Ecuación**: polinomios de cualquier grado (todas las raíces, también complejas) o ecuaciones exponenciales, logarítmicas y trigonométricas por búsqueda numérica en un intervalo.
- **Sistema**: de 2 a 6 incógnitas con fracciones exactas y **pasos** de la reducción por filas.
- **Inecuación**: polinómicas, con el resultado en intervalos.
- **Solver**: escribe una fórmula (por ejemplo `Ec = ½mv²`), elige la incógnita y llena los datos.
- **Matrices**: MatA…MatF con determinante, inversa, transpuesta y forma escalonada con pasos.
- **Sucesiones** (aritméticas, geométricas, recurrentes) y **Cónicas** (elementos y gráfica, también giradas con término xy).
- **Simbólico**: derivar, integrar (por partes: x·sen x, x²·eˣ, x·ln x, eˣ·sen x; por sustitución: x·e^(x²), sen x·cos x, 2x/(x²+1)), simplificar, desarrollar y despejar.
- **Base N**: decimal, hexadecimal, binario y octal con operaciones lógicas.

## Estadística

- Escribe los datos en las columnas **X**, **Y** y **Frec.**, pégalos desde Excel o usa **Importar CSV/Excel…**.
- **Descriptiva** de una y dos variables, **Regresión** (lineal, polinómica, exponencial, logarítmica, potencial), **Gráficos** (histograma, caja, dispersión), **Distribuciones**, **Inferencia** (intervalos y contrastes) y **Simulación**.

## Geometría

- **Espacio 3D**: superficies z = f(x, y), planos, esferas, cilindros, conos y rectas. Arrastra para girar y usa la rueda para acercar. **?** trae ejemplos. Si usas `sen` o `cos`, el rango depende de DEG/RAD: de −360 a 360 en grados, de −6 a 6 en radianes.
- **Geometría en el plano**: elige una herramienta y haz clic en la cuadrícula. Si mueves un punto (herramienta **Mover**), la construcción se actualiza. **Relación** dice si dos rectas son paralelas o perpendiculares. La construcción se guarda con el cuaderno (⌘S) y reaparece al abrirlo.

## Hoja

Hoja de cálculo con fórmulas como en Excel: `=SUMA(A2:A6)`, `=PROMEDIO(…)`, `=SI(A1>0;"sí";"no")`, `=A2*$B$1`. Enter baja, Tab avanza. **Rellenar ↓** copia una fórmula ajustando las referencias. **Excel** (con el icono de descarga) exporta la hoja con sus fórmulas. **?** explica los pasos y trae dos ejemplos: promedio de calificaciones y energía cinética.

## Herramientas

- **Constantes** matemáticas (π, e, i, √2, φ, γ), físicas y químicas: insértalas en la calculadora como **Valor** (el número) o como **Símbolo** (`c`, `G`, `h`…). El resultado es el mismo. El símbolo insertado siempre es la constante, aunque tengas una variable con la misma letra; si escribes la letra a mano, es una variable (y `e` es el número 2.718…).
- **Finanzas**: interés simple y compuesto, valor del dinero en el tiempo (N, I%, VP, PAGO, VF), tabla de amortización, VPN y TIR, conversión de tasas. Lo que recibes va positivo y lo que pagas, negativo.
- **Unidades**: conversión en 12 magnitudes.

## Cuaderno y entrega

- El cuaderno reúne títulos, notas, cálculos, gráficas, tablas y resultados. Reordénalos con ↑ ↓.
- **Ver un ejemplo** (con el cuaderno vacío, o desde **?**) carga un reporte corto ya armado para modificarlo y exportarlo. Si el cuaderno tiene contenido, pregunta antes de reemplazarlo.
- En el encabezado escribe el **título**, el **autor**, la **organización** y añade un **logo**.
- **Word**: ecuaciones editables, gráficas en alta resolución y tablas. **Excel**: fórmulas reales. **PDF** e **Imprimir** en tamaño A4.
- **Guardar** (⌘S) crea un archivo `.calcnb` que puedes volver a abrir (también con doble clic en Finder).

## Ajustes, actualizaciones y desinstalar

- **Ajustes** (⌘, o menú Calculadora Gráfica → Ajustes…): abrir la app al iniciar sesión; tema claro, oscuro o automático; grados o radianes; mostrar el teclado y su tamaño; actualizaciones; desinstalar.
- **Buscar actualizaciones**: la app consulta una vez al día si hay una versión nueva y solo avisa si la hay. También puedes buscar a mano (menú Calculadora Gráfica → Buscar actualizaciones…). Para actualizar, descarga el nuevo .dmg y arrastra la app a Aplicaciones; tus cuadernos no cambian.
- **Página web** (menú Ayuda → Página web de Calculadora Gráfica, o en Ajustes → Abrir la página): descarga, instrucciones de instalación y novedades. **Ayuda → Novedades de cada versión** muestra qué cambió en cada versión.
- **Desinstalar** (menú Calculadora Gráfica → Desinstalar…, o en Ajustes): mueve la app a la Papelera y, si marcas la casilla, también sus preferencias. Tus cuadernos y lo que exportaste no se borran.

## Atajos de teclado

| Atajo    | Acción                               |
| -------- | ------------------------------------ |
| ⌘1 … ⌘8  | Cambiar de pestaña                   |
| ⌘N / ⌘O  | Nuevo cuaderno / Abrir               |
| ⌘S / ⇧⌘S | Guardar / Guardar como               |
| ⌘E / ⇧⌘E | Exportar a Word / a Excel            |
| ⌘P       | Imprimir                             |
| ⌘D       | Grados / radianes                    |
| ⌘K       | Mostrar u ocultar el teclado         |
| ⌘?       | Este manual                          |
| ⌘,       | Ajustes                              |
| ⌃⌘S      | Contraer o expandir la barra lateral |
| ⇧⌘K      | Modo calculadora / vista completa    |
| ⌥⌘T      | Mantener encima (modo calculadora)   |

## Límites conocidos

- La búsqueda numérica de raíces puede no encontrar todas las soluciones fuera del intervalo elegido.
- La integración simbólica cubre casos habituales, productos por partes y cambios de variable u = g(x) cuando aparece g′(x); las integrales sin primitiva elemental (como ∫e^(x²) dx) no se pueden expresar y la app lo avisa.
- En 3D, donde dos superficies se cruzan puede verse algún defecto de dibujo.
