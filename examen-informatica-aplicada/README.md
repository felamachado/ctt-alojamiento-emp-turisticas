# Examen de Informática Aplicada (web)

Examen para **CTT Gestión de Alojamiento** y **CTT Gestión de Empresas Turísticas** (DGETP-UTU). Las dos tecnicaturas hacen el mismo examen.
Funciona en el navegador, sin instalar nada. Al terminar, el examen se envía al docente mediante un script de Google en la cuenta del docente (no pasa por servicios de terceros).

- **Examen:** `index.html` (en el sitio: https://felamachado.github.io/ctt-alojamiento-emp-turisticas/examen-informatica-aplicada/)
- **Corrector del docente:** `docente/verificar.html` (recorrige los exámenes recibidos y arma una planilla de notas)

## Cómo es el examen

| Parte | Qué se sortea | Puntos | Tiempo estimado |
|---|---|---|---|
| Teórica | 10 preguntas de opción múltiple, de un banco de 12 | 30 | ~15 min |
| Práctica | 6 ejercicios en herramientas simuladas: 4 de planilla (banco de 9) y 2 de correo o Drive (banco de 3) | 70 (11,67 cada uno) | ~45 min |
| Instrucciones y margen | | | ~30 min |

Duración: **90 minutos** con reloj; al llegar a cero el examen se entrega solo.
Cada estudiante recibe una **variante** distinta: cambian las preguntas sorteadas, el orden de las opciones, los ejercicios y los **datos** de cada ejercicio.

### Banco de prácticas

Sólo incluye lo que se dio en 2026 en las dos tecnicaturas (según el Portafolio Docente y los parciales 1 y 2).

| Código | Herramienta simulada | Qué evalúa |
|---|---|---|
| P01 | Planilla | Multiplicar con referencias (total de cada reserva) |
| P02 | Planilla | SUMA y PROMEDIO |
| P03 | Planilla | CONTAR y CONTARA |
| P04 | Planilla | IVA con la tasa en una celda aparte |
| P05 | Planilla | Rango (`:`) o lista de celdas (`;`) |
| P06 | Planilla | Formato: negrita, alineación, relleno, moneda, porcentaje, bordes |
| P07 | Planilla | Encontrar y corregir cinco errores en fórmulas |
| P13 | Planilla | Consumo del bar (subtotales, total, promedio) |
| P14 | Planilla | Presupuesto de una excursión (+ − × ÷ con referencias) |
| P08 | Correo | Envío a varios huéspedes con CCO, CC, asunto y archivo pesado como enlace de Drive |
| P15 | Correo | Correo a un proveedor: Para, CC, asunto y adjunto |
| P10 | Drive | Crear carpetas, mover archivos y compartir con el permiso adecuado |

Quedan hechas pero **desactivadas** (`activa: false` en `js/banco.js`), porque no se dieron en las dos tecnicaturas: P09 filtros de correo (sólo Alojamiento), P11 estilos de título e índice en Docs (sólo Emp. Turísticas) y P12 medir en un mapa (no se dio en 2026). Se activan borrando esa marca.

La planilla corrige el **resultado** y además verifica que la fórmula **se actualice** si cambian los datos (se prueban otros datos por detrás). Así, escribir el número a mano no alcanza para el puntaje completo.

## Nota de 1 a 12

`nota = 1 + 11 × (puntos / 100)`, redondeada (,5 sube). Se cambia en `js/motor.js` (`CONFIG.escala`): también está la opción `exigencia60`, donde el 6 corresponde al 60 %.
La nota de aprobación la define el docente (`CONFIG.notaAprobacion`); mientras sea `null`, la pantalla muestra la nota sin decir "aprobado".

## Para el día del examen

1. Antes, una sola vez: activar el envío por correo (pasos en `fuente/LEEME_ENVIO.md`, sólo en la computadora del docente) y poner la URL del script en `js/motor.js` (`CONFIG.urlEnvio`).
2. Abrir `index.html` en cada computadora (desde GitHub Pages).
3. Cada estudiante completa nombre, grupo y tecnicatura, y toca **Comenzar**.
4. Al terminar toca **Enviar examen** (si se acaba el tiempo, se envía solo). Ve su nota y la confirmación de envío; si no hay internet, la página avisa y deja reintentar.
5. Al docente le llega un correo por estudiante, con la nota y el examen completo adjunto, y además queda una fila en su planilla de Google. Con `docente/verificar.html` se recorrigen los adjuntos y se baja la planilla de notas.
6. Para usar la misma computadora con otro estudiante: botón **Nuevo examen (docente)** con la clave de `CONFIG.claveDocente`.

**Límites conocidos:** es una página sin servidor. Un estudiante con conocimientos técnicos podría leer el código o borrar los datos del navegador para empezar de nuevo, así que el examen tiene que ser presencial y supervisado.

## Preguntas teóricas

Están codificadas en `js/teoria.js` para que la clave de respuestas no quede a la vista en el repositorio público. La versión legible está en la carpeta `fuente/` (sólo en la computadora del docente, no se publica). Para cambiar una pregunta: editar `fuente/teoria.json` (la primera opción es la correcta) y correr `python3 fuente/codificar.py`. Es una protección contra la lectura casual, no un cifrado.

## Pruebas

Están en la carpeta `pruebas/` de la computadora del docente (no se publican, porque incluyen soluciones).

- `node pruebas/auditoria.js`: corrige 300 variantes de cada práctica (vacía = 0, perfecta = 10, con números escritos a mano < 10) y 50 exámenes completos (vacío = 1, perfecto = 12).
- `node pruebas/e2e.js http://localhost:8000/ <variante>`: resuelve un examen con el mouse y el teclado en un navegador real (necesita Playwright).

## Licencia

Felipe Machado, 2026. [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es).
