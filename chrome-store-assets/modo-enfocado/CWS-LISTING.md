# Ficha para Chrome Web Store — Modo Enfocado (`v1.0.0`)

## 1. Paquete y archivos gráficos listos
- **Paquete ZIP:** `modo-enfocado-v1.0.0.zip` (37 archivos, 4.26 MB, `manifest.json` en la raíz)
- **Capturas de pantalla (`1280×800`, RGB sin alfa):**
  - `chrome-store-assets/modo-enfocado/01-lectura-enfocada-1280x800.png`
  - `chrome-store-assets/modo-enfocado/02-voces-traduccion-sepia-1280x800.png`
  - `chrome-store-assets/modo-enfocado/03-tema-oscuro-ajustes-1280x800.png`
- **Promo pequeña (`440×280`, RGB sin alfa):**
  - `chrome-store-assets/modo-enfocado/promo-440x280.png`
- **Marquee (`1400×560`, RGB sin alfa):**
  - `chrome-store-assets/modo-enfocado/marquee-1400x560.png`

---

## 2. Información de la ficha (Store Listing)

- **Nombre:** `Modo Enfocado`
- **Resumen (119 / 132 caracteres):**
  > Lector sin distracciones con enfoque de líneas, lectura en voz alta con voces neuronales, traducción integrada y notas.
- **Categoría:** Productividad (o Accesibilidad)
- **Idioma principal:** Español

### Descripción detallada (copiar y pegar)
```text
Modo Enfocado transforma cualquier artículo o página web en un espacio de lectura limpio, sereno y libre de distracciones. Diseñado para mejorar la concentración, el estudio y la accesibilidad con un solo clic o usando el atajo Alt+R.

✨ FUNCIONES PRINCIPALES
• Enfoque de líneas: atenúa el resto del texto y resalta 1, 3 o 5 líneas para reducir la fatiga visual y mantener el ritmo de lectura.
• Lector automático y activación por dominio: configura sitios frecuentes para abrirlos automáticamente en Modo Enfocado y reproduce la lectura continua sin interrupciones.
• Lectura en voz alta (TTS): escucha tus artículos con voces neuronales de Microsoft y Google TTS, control de velocidad (0.5x – 2.5x) y resaltado sincronizado.
• Fuente para dislexia y 4 temas visuales: incluye tipografía OpenDyslexic, ajuste de espaciado e interlineado, y temas Claro, Sepia, Oscuro y Noche.
• Ideal para estudio LDS (SUD): soporte optimizado para churchofjesuschrist.org con extracción limpia de Escrituras, discursos y manuales, navegación continua entre capítulos, subrayados y notas de estudio.
• Traducción integrada: traduce párrafos o textos completos al instante con vista paralela/bilingüe.
• Subrayados, notas y biblioteca local: resalta fragmentos importantes, añade notas personales y exporta tus apuntes en Markdown o JSON.

🔒 PRIVACIDAD
Modo Enfocado no recopila, rastrea ni vende datos personales. Todas tus preferencias, notas y biblioteca se almacenan localmente en tu navegador mediante chrome.storage.
```

---

## 3. Justificación de permisos (Privacy Practices)

- **`activeTab`**: Permite activar Modo Enfocado y extraer el contenido principal de la pestaña actual únicamente cuando el usuario hace clic en el icono de la extensión o presiona `Alt+R`.
- **`scripting`**: Necesario para inyectar la interfaz aislada (Shadow DOM) del lector sin distracciones y sus estilos en la página activa solicitada por el usuario.
- **`storage`**: Guarda localmente las preferencias de lectura (tema, tipografía, velocidad de voz, reglas de enfoque), notas, subrayados y reglas por dominio.
- **`contextMenus`**: Agrega la opción en el menú contextual (clic derecho) para abrir la página o selección directamente en Modo Enfocado.
- **`downloads`**: Permite exportar artículos, subrayados y notas del usuario en formatos locales (Markdown/JSON) cuando el usuario lo solicita explícitamente.
- **`optional_host_permissions` (`https://*/*`, `http://*/*`)**: Se solicita de forma opcional únicamente si el usuario configura reglas de activación automática para dominios específicos.
- **`host_permissions` específicos**:
  - `*.tts.speech.microsoft.com` y `texttospeech.googleapis.com`: síntesis de lectura en voz alta con voces neuronales.
  - `translate.googleapis.com` y `api.mymemory.translated.net`: traducción de texto integrada bajo demanda del usuario.
  - `*.churchofjesuschrist.org`: extracción de capítulos contiguos/referencias cuando el usuario navega en dicho dominio.

---

## 4. Declaración de uso de datos
- **¿Recopila datos de usuario?** No.
- **Política de privacidad:** `https://apps.musicantesec.com/modo-enfocado/privacidad.html`
- **URL de asistencia:** `https://apps.musicantesec.com/modo-enfocado/asistencia.html`
