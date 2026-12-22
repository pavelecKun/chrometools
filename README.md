<div align="center">
  <img src="radar-cultural-ec/icons/musicantes-isotipo.png" alt="Musicantes" width="72" />
  <h1>Chrome Tools by Musicantes</h1>
  <p>
    Suite de extensiones <strong>Manifest V3</strong> para <strong>Google Chrome</strong> y <strong>Microsoft Edge</strong>,
    desarrolladas en Ecuador para la difusión cultural, lectura sin distracciones, extracción de subtítulos y notas rápidas.
  </p>
</div>

---

## Extensiones incluidas

<table>
  <tr>
    <td align="center" width="90">
      <img src="radar-cultural-ec/icons/icon128.png" width="56" alt="Radar Cultural Ecuador" />
    </td>
    <td>
      <strong>Radar Cultural Ecuador</strong> (<code>radar-cultural-ec/</code>) — <code>v1.0.0</code> · Atajo: <code>Alt+C</code><br />
      Agenda cultural nacional (calendario mensual, línea de tiempo interactiva y exportación <code>.ics</code> / Google Calendar), becas, maestrías, doctorados, fondos concursables, prensa cultural y directorio artístico/académico del Ecuador. Disponible en <strong>Español</strong>, <strong>English (Culture Spotlight EC)</strong> y <strong>Kichwa Unificado (Kawsay Rikuchik EC)</strong>.
    </td>
  </tr>
  <tr>
    <td align="center" width="90">
      <img src="focus-reader/icons/icon128.png" width="56" alt="Modo Enfocado" />
    </td>
    <td>
      <strong>Modo Enfocado</strong> (<code>focus-reader/</code>) — <code>v1.0.0</code> · Atajo: <code>Alt+R</code><br />
      Lector limpio y sin distracciones con enfoque de líneas, lector automático, fuente para dislexia (<em>OpenDyslexic</em>), lectura en voz alta con voces neuronales, traducción integrada, notas y soporte optimizado para estudio LDS (<code>churchofjesuschrist.org</code>).
    </td>
  </tr>
  <tr>
    <td align="center" width="90">
      <img src="subtitle-extractor/icons/icon128.png" width="56" alt="Extractor de Subtítulos" />
    </td>
    <td>
      <strong>Extractor de Subtítulos &amp; Transcripciones</strong> (<code>subtitle-extractor/</code>) — <code>v1.0.0</code><br />
      Extrae, visualiza, busca, traduce y exporta subtítulos de YouTube y videos HTML5 en formatos <code>SRT</code>, <code>VTT</code>, <code>TXT</code>, <code>Markdown</code>, <code>CSV</code> y <code>JSON</code>.
    </td>
  </tr>
  <tr>
    <td align="center" width="90">
      <img src="docket-notes/icons/icon128.png" width="56" alt="Docket Notes" />
    </td>
    <td>
      <strong>Docket Notes</strong> (<code>docket-notes/</code>) — <code>v1.0.0</code><br />
      Panel minimalista de notitas pastel en pantalla completa y barra lateral (<em>Side Panel</em>) con almacenamiento local en el navegador.
      (<a href="docket-notes/README.md">Ver documentación</a>)
    </td>
  </tr>
</table>

---

## Ilustraciones originales (Musicantes Ilustrado)

Colección de ilustraciones editoriales creadas para **Radar Cultural Ecuador** (`radar-cultural-ec/icons/ilustraciones/`):

<table>
  <tr>
    <td align="center">
      <img src="radar-cultural-ec/icons/ilustraciones/ecuador-identidad.png" width="240" alt="Ecuador y su identidad cultural" /><br />
      <sub><b>Ecuador y su identidad cultural</b></sub>
    </td>
    <td align="center">
      <img src="radar-cultural-ec/icons/ilustraciones/abdon-calderon.png" width="240" alt="Abdón Calderón y su relato" /><br />
      <sub><b>Abdón Calderón y su relato</b></sub>
    </td>
    <td align="center">
      <img src="radar-cultural-ec/icons/ilustraciones/pueblos-indigenas.png" width="240" alt="Pueblos y nacionalidades indígenas del Ecuador" /><br />
      <sub><b>Pueblos y nacionalidades indígenas</b></sub>
    </td>
  </tr>
</table>

---

## Actualización automática y privacidad

- **Catálogo cultural en vivo:** un flujo de **GitHub Actions** ejecuta el recolector cada **6 horas** y publica automáticamente `radar-cultural-ec/data/feed.json` y `radar-cultural-ec/data/agenda.ics` en GitHub Pages.
- **Privacidad:** las extensiones no recopilan ni venden datos personales; las preferencias y favoritos se guardan localmente en tu navegador ([Política de Privacidad](https://apps.musicantesec.com/radar-cultural/privacidad.html)).

---

## Instalación en modo desarrollador

1. Clona o descarga este repositorio.
2. Abre `chrome://extensions` (en Google Chrome) o `edge://extensions` (en Microsoft Edge).
3. Activa el **Modo de desarrollador** (*Developer mode*).
4. Haz clic en **Cargar descomprimida** (*Load unpacked*) y selecciona la carpeta de la extensión que deseas instalar (`radar-cultural-ec`, `focus-reader`, `subtitle-extractor` o `docket-notes`).

---

<div align="center">
  <sub>Hecho con amor en Guayaquil, Ecuador · <a href="https://www.musicantesec.com">musicantesec.com</a></sub>
</div>
