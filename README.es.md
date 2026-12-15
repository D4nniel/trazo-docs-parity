# Trazo Docs Parity

[English](README.md) · [Español](README.es.md) · [MIT](LICENSE) · [Security](SECURITY.md)

Detecta comandos de instalación desactualizados antes de que lleguen a los lectores de otro idioma. Compara un archivo Markdown de referencia con hasta 24 traducciones. Puedes hacer la misma revisión en tu equipo y en GitHub Actions. Solo necesitas Node.js 24. Funciona sin paquetes adicionales, claves de API ni solicitudes de red.

<!-- check: demo -->
## Pruébalo en un minuto

Ejecuta cada comando por separado desde esta carpeta. La primera comparación falla a propósito. Detecta un comando en la línea 8, una instrucción dentro del texto y un enlace en la línea 12. La segunda usa la guía corregida en español.

~~~sh
node cli.mjs examples/README.md examples/outdated.md
node cli.mjs examples/README.md examples/README.es.md
node --test
~~~

El [original](examples/README.md), la [traducción desactualizada](examples/outdated.md) y la [traducción corregida](examples/README.es.md) contienen comandos ficticios. Basta con ejecutar las comprobaciones anteriores.

<!-- check: use -->
## Revisa tu proyecto

Ejecuta la herramienta desde la raíz del repositorio con rutas relativas a esa carpeta. Ajusta la ruta de `cli.mjs` si guardaste la herramienta en otra ubicación. Usa los nombres de tus traducciones. El segundo ejemplo supone que también tienes una versión en portugués.

~~~sh
node cli.mjs README.md README.es.md
node cli.mjs README.md README.es.md README.pt-BR.md --links=all --json
~~~

El código de salida es `0` si hay coincidencia, `1` si hay diferencias y `2` si la comprobación quedó incompleta. Cuando falta un elemento, el aviso señala un lugar aproximado para insertarlo. El informe muestra la línea de origen cuando está disponible. El JSON incluye todas las ubicaciones y omite el contenido de los documentos.

<!-- check: ci -->
## Automatiza la revisión en GitHub

Para usar la acción local, copia `action.yml`, `action.mjs` y el directorio `lib` de una versión revisada en `.github/actions/trazo-docs-parity/`. Guarda este flujo en `.github/workflows/docs.yml`. Revisa cualquier cambio en la propia acción. Mantén este trabajo sin secretos. Para una acción remota, usa el identificador completo de una revisión publicada de confianza.

~~~yaml
name: Check translated guides
on: [push, pull_request]
permissions:
  contents: read
jobs:
  docs:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: ./.github/actions/trazo-docs-parity
        with:
          source: README.md
          translations: README.es.md
          blocks: shell
          inline: commands
          links: local
~~~

Indica un archivo por línea debajo de `translations: |` para comparar varios idiomas. La acción devuelve `checked` y `differences`, añade una tabla al resumen y señala hasta diez diferencias. Cualquier diferencia hace fallar el paso. La acción no publica incidencias ni comentarios.

<!-- check: controls -->
## Elige los elementos que deben coincidir

| Entrada | Opción inicial | Otros modos |
| --- | --- | --- |
| `blocks` | `shell` revisa bloques de terminal etiquetados. Omite comentarios sencillos sin comillas en intérpretes habituales de Unix. | `all` revisa líneas con contenido y etiquetas de todos los bloques, incluidos comentarios. `off` omite los bloques. |
| `inline` | `commands` reconoce herramientas habituales, opciones, scripts y comandos relativos en fragmentos de código de una línea. | `all` incluye otros fragmentos en línea. `off` los omite. |
| `links` | `local` compara destinos relativos, incluidas imágenes, y considera las subcarpetas y los enlaces recíprocos para cambiar de idioma. | `all` añade destinos externos y exige coincidencia en los enlaces de idioma. `off` omite los enlaces. |

En la terminal usa `--blocks`, `--inline` o `--links` con el signo igual y el modo elegido. Los marcadores opcionales como `<!-- check: setup -->` en su propia línea permiten cambiar de lugar una sección y revisarla por separado. Usa cada marcador una sola vez en cada archivo. Sin marcadores se compara el orden de cada tipo de elemento en todo el documento.

## Límites

Usa rutas relativas simples con letras de la A a la Z, números, puntos, guiones bajos, barras diagonales y guiones. Evita carpetas ocultas, nombres reservados, espacios, enlaces simbólicos y enlaces duros. Usa Markdown UTF-8 con extensión `.md`. Cada documento admite hasta 512 KiB, 16 000 líneas, 8192 caracteres por línea y 1200 elementos. Si el original no contiene elementos seleccionados, la revisión se detiene.

El lector reconoce enlaces directos de Markdown y bloques de código de primer nivel. Omite los fragmentos de encabezados locales, enlaces por referencia y enlaces HTML. No abre los destinos. Trata como texto los ejemplos de terminal, incluidas las salidas. Revisa manualmente los comandos multilínea, las salidas traducidas, los resúmenes y la redacción. Una diferencia indica qué conviene revisar. Si una traducción es un resumen deliberado, compara las secciones equivalentes en archivos separados.
