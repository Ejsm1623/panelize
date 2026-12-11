# Guía para construir sitios escaneables por Panelize

Esta guía es para quien construye un sitio de Digitize (personas o agentes). Si el HTML final la cumple, Panelize lo escanea y arma solo el panel del cliente: el cliente cambia **contenido y media**, nunca la estructura ni el diseño.

Panelize lee el **HTML ya construido** (por ejemplo `dist/` de Astro), no el código fuente. Da igual si el texto sale de un componente, de un archivo de datos o de un CMS: lo que cuenta es el HTML que llega al navegador.

## 1. Cómo lee Panelize un sitio

1. **Página → secciones.** Cada `<section>`, `<header>`, `<footer>` o `<aside>` de primer nivel con `id` es un grupo del panel.
2. **Sección → campos.** Dentro de cada grupo encuentra títulos, textos, botones, imágenes, precios, horarios y listas.
3. **Dos niveles.** Primero lee solo las secciones (rápido); los campos de una sección se leen cuando el cliente la abre.

Además lee el `<title>` y la `<meta name="description">` de cada página como campos SEO.

## 2. Reglas obligatorias

| Regla | Por qué |
|---|---|
| Cada sección editable es `<section>` (o `header`/`footer`/`aside`) **de primer nivel** con un `id` estable y legible: `inicio`, `servicios`, `contacto`. | El `id` es la llave con la que se guarda lo editado. Si cambia, se pierde el vínculo. |
| Cada sección lleva `data-pz-seccion="<estándar>"` (ver §4). | Da nombre, ayudas y límites de caracteres en el panel. |
| Cada sección tiene `aria-labelledby` apuntando a su título. | Es el nombre que ve el cliente. |
| Lo que el cliente **no** debe tocar lleva `data-pz="bloqueado"`: menú, barra de navegación, formularios, carruseles (controles), logos de clientes, chips de tecnología, animaciones. | Todo lo que está dentro se ignora. |
| Títulos con `h1`–`h6` en orden lógico; textos en `<p>`. No usar `<div>` ni `<span>` sueltos para texto editable. | Solo `h*`, `p`, `figcaption`, `dt`, `dd`, `a`, `img`, `data`, `time`, `video` y `li` se vuelven campos. |
| Botones y enlaces son `<a href>` reales. WhatsApp: `https://wa.me/<número con código de país>`; correo: `mailto:`. | El panel reconoce el destino y valida (número, correo, `https://`). Al aplicar, el núcleo solo escribe `https:`, `mailto:`, `tel:`, `#` o rutas internas en `href`, y `https:` o rutas internas en `src`. |
| Toda `<img>` editable tiene `alt`, `width` y `height` (tamaño de origen). | `width`/`height` fijan la proporción del recorte al subir otra foto. |
| Imágenes decorativas: dentro de un contenedor `aria-hidden="true"` y con `alt=""`. | No piden `alt` al cliente. |
| Íconos (`<svg>`) y adornos dentro de un texto llevan `aria-hidden="true"`. | Se conservan al editar y no forman parte del texto. |
| Precios con `<data value="45">$45</data>`; horarios o fechas con `<time>`. | El cliente escribe solo el número o la fecha. |
| Listas repetibles en `<ul>`/`<ol>` con ítems de la misma forma. Si el cliente puede agregar o quitar, `data-pz-repetible="min-max"`. | Si un ítem tiene partes opcionales (por ejemplo logo sí/no), `data-pz-repetible` declara la lista igual. Para cantidad fija: `"8-8"`. En el panel, el cliente agrega (copia del último), quita y ordena elementos dentro del rango; con cantidad fija solo ordena. |
| Nada de texto editable dentro de atributos (`aria-label`, `title`) o generado por JS en el navegador. | Panelize lee el HTML estático. |
| Sin `style` en línea para valores de diseño editables. Si el cliente puede elegir una variante, usar `data-pz-estilos` (§5). | El diseño sale de los tokens, no de valores libres. |

## 3. Esqueleto mínimo

```html
<section id="servicios" data-pz-seccion="servicios" aria-labelledby="servicios-titulo">
  <p>Nuestros servicios</p>
  <h2 id="servicios-titulo">Lo que hacemos por tu negocio</h2>
  <ul>
    <li>
      <svg aria-hidden="true">…</svg>
      <h3>Diseño web</h3>
      <p>Un sitio claro que convierte visitas en clientes.</p>
    </li>
    <li>…misma forma…</li>
  </ul>
  <a href="https://wa.me/50760000000">Escríbenos por WhatsApp</a>
</section>

<nav data-pz="bloqueado">…</nav>
```

## 4. Estándares de sección (`data-pz-seccion`)

Definidos en `prototipo/secciones.mjs`. Cada uno espera un mínimo de campos y trae límites de caracteres.

| Estándar | Para qué | Debe traer |
|---|---|---|
| `encabezado` | Cabecera con logo y menú. | 1 enlace |
| `portada` | Hero: título, frase y botón principal. | título, texto, enlace |
| `beneficios` | Ventajas cortas. | título, lista |
| `servicios` | Qué ofrece el negocio. | título, lista |
| `proceso` | Pasos. | título, lista |
| `galeria` | Fotos. | 1 imagen |
| `testimonios` | Citas de clientes (`blockquote` + `figcaption`). | 1 texto |
| `precios` | Planes con `<data>`. | título, 1 valor |
| `faq` | Preguntas (`dl`/`dt`/`dd` o `details`). | lista |
| `llamado` | Bloque de llamado a la acción. | título, enlace |
| `contacto` | Canales de contacto. | título, enlace |
| `pie` | Pie de página. | — |
| `proyectos` | Portafolio o casos. | título, lista |
| `nosotros` | Quiénes somos. | título, texto |

Si una sección no encaja, no inventes un nombre: déjala sin `data-pz-seccion` (se edita igual, sin ayudas) y propón un estándar nuevo en `secciones.mjs`.

## 5. Opciones de estilo cerradas

El cliente no mueve deslizadores de tamaño, peso ni tracking. La plantilla declara variantes cerradas que salen de los tokens:

```html
<section id="portada" data-pz-seccion="portada" data-pz-estilos="titulo:normal|grande; fondo:claro|oscuro">
```

El valor elegido se escribe como `data-pz-estilo-titulo="grande"` y el CSS de la plantilla lo resuelve. Nombres conocidos: `titulo`, `fondo`, `enfasis`, `imagen`.

## 6. Qué nunca debe ver el cliente

Ids, rutas, URLs internas, proporciones, nombres de clases ni de etiquetas. El panel traduce: "Lleva a: Nuestros servicios", "Abre WhatsApp: +507 …", "Foto horizontal".

## 7. Cómo verificar

Construye el sitio y pasa el HTML por el escáner del prototipo:

```bash
node escan-sitio.mjs dist/**/index.html
```

Debe salir **0 avisos** por página. Avisos típicos y su arreglo:

- `<section> sin id` → agrega `id` estable o `data-pz="bloqueado"`.
- `imagen sin width/height` → agrega el tamaño de origen.
- `imagen sin alt` → describe la imagen, o márcala decorativa (§2).
- `debería traer al menos 1 campo de tipo enlace` → la sección no cumple su estándar; revisa que el botón no quedó dentro de un bloque bloqueado.

Marcar un sitio para Panelize **no debe cambiar nada visual**: solo se agregan atributos. Compara capturas antes y después.

## Largo de los textos (estándar de Panelize)

El panel no deja guardar textos más largos que estos. Salen de dos reglas conocidas: una línea se lee cómoda con 50 a 75 caracteres (y no más de 80, WCAG 1.4.8), y Google muestra unos 60 caracteres del título y unos 155 a 160 de la descripción.

| Texto | Máximo | Por qué |
| --- | --- | --- |
| Título principal (`h1`) | 70 | Dos líneas en la portada de escritorio. |
| Título de sección (`h2`) | 60 | Una o dos líneas. |
| Subtítulo (`h3` a `h6`) | 50 | Una línea en una tarjeta. |
| Texto (`p`, `dd`) | 200 | De 2 a 4 líneas legibles. En la portada, 160 (lo mismo que una descripción de Google). |
| Pie de foto o autor (`figcaption`) | 120 | Una o dos líneas. |
| Etiqueta sobre el título (`p` corto justo antes de `h1`–`h3`) | 30 | Una o dos palabras, como "Proyectos". |
| Botón o enlace | 25 | De 2 a 4 palabras. |
| Horario | 60 | Una línea. |
| Título en Google | 60 | Lo que Google muestra. |
| Descripción en Google | 160 | Lo que Google muestra. |

Una sección estándar puede pedir otro largo en `limites` de `src/lib/escaner/secciones.mjs` (por ejemplo, tarjetas con `h3: 40` o respuestas de preguntas frecuentes con `p: 300`). Si un texto ya publicado es más largo, su largo actual pasa a ser el máximo: el cliente puede seguir guardando, pero no alargarlo más.
