# Radar Cultural Ecuador — Musicantes

Extensión **Manifest V3** para Google Chrome y Microsoft Edge que reúne noticias culturales del Ecuador, agenda de eventos, servicios culturales y una barra dedicada de **becas, doctorados, residencias y fondos concursables** por disciplina artística.

## Modos de uso
- **Barra Lateral (`Side Panel`):** Haz clic en el icono de la extensión o presiona `Alt+C`.
- **Pantalla Completa:** Pulsa **Pantalla completa** en la barra superior para abrir la vista de dos columnas (izquierda: Noticias/Agenda/Servicios; derecha: Becas, Doctorados y Fondos Concursables).

## Instalación en Chrome (Modo Desarrollador)
1. Abre `chrome://extensions`.
2. Activa **Modo de desarrollador**.
3. Haz clic en **Cargar descomprimida** y selecciona la carpeta `radar-cultural-ec/`.

## Conexión con tu servidor en Musicantes
1. Crea la tabla en MySQL ejecutando `server-blueprint/schema.sql`.
2. Sube `server-blueprint/feed.php` a tu servidor (por ejemplo `https://musicantes.ec/api/cultural/v1/feed.php`).
3. En la extensión, haz clic en el icono `⚙` para configurar la URL de tu endpoint si deseas apuntar a otro dominio o a `http://localhost/...` en pruebas.
