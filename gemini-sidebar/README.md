# Gemini Lateral – Asistente de Página

Extensión (Manifest V3) para **Microsoft Edge** y **Google Chrome** que abre Gemini en la barra lateral y entiende la pestaña activa.

## Funciones
- 📄 Lee el texto principal de la página activa (artículos, Wikipedia, blogs, documentación).
- 🎬 En YouTube, Gemini analiza **el video completo** (audio e imagen), no solo la descripción.
- ✂ Usa el texto que tengas seleccionado como foco de la pregunta.
- ⚡ Botones rápidos: Resumir, Puntos clave, Explicar simple, Traducir, Preguntas de repaso.
- 🖱 Menú contextual (clic derecho): *Preguntar a Gemini sobre "texto"* y *Resumir esta página con Gemini*.
- 🔄 Detecta cuando cambias de pestaña o de video y actualiza el contexto.
- ⌨ Atajo: **Alt+G**.

## Instalación
1. Abre `edge://extensions` (o `chrome://extensions`) y activa **Modo de desarrollador**.
2. Pulsa **Cargar descomprimida** y selecciona esta carpeta (`gemini-sidebar`).
3. Se abrirá la configuración: pega tu clave gratuita de [Google AI Studio](https://aistudio.google.com/apikey) y pulsa **Guardar**.
4. Fija el icono (🧩 → 👁) y pulsa el icono o **Alt+G** para abrir el panel.

## Privacidad
- La clave se guarda solo en `chrome.storage.local` de este navegador.
- El contenido de la página solo se envía a la API de Gemini cuando haces una pregunta con "Usar contexto de la página" activado.

## Limitaciones
- No puede leer páginas internas (`edge://`, `chrome://`), tiendas de extensiones ni PDF del visor nativo (selecciona y copia el texto).
- El análisis de video solo funciona con videos **públicos** de YouTube; si falla, usa automáticamente título y descripción.
