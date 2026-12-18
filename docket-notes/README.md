# Docket Notes

Extensión minimalista para **Google Chrome** y **Microsoft Edge** (Manifest V3) para crear y organizar notitas pastel tanto en la **barra lateral** (*Side Panel*) como en **pantalla completa**.

## Características
- **Panel lateral y pantalla completa**: Accede rápidamente desde el icono de la barra de herramientas para abrir la barra lateral o expande el tablero a una pestaña completa (`app/notes.html`).
- **Notitas pastel**: Organización limpia con tarjetas en tonos pastel y diseño minimalista.
- **Almacenamiento local**: Tus notas se guardan de forma privada en el navegador mediante `chrome.storage`.
- **Sin compilación**: Código nativo listo para cargar directamente sin dependencias ni pasos de build.

## Instalación (Modo desarrollador / Cargar descomprimida)
1. Descarga o clona este repositorio en tu equipo.
2. Abre `chrome://extensions` en Google Chrome (o `edge://extensions` en Microsoft Edge).
3. Activa el **Modo de desarrollador** en la esquina superior derecha.
4. Haz clic en **Cargar descomprimida** (*Load unpacked*).
5. Selecciona la carpeta `docket-notes`.
6. Fija el icono de **Docket Notes** en la barra de herramientas y haz clic sobre él para abrir el panel lateral.

## Permisos utilizados
- `sidePanel`: Permite abrir Docket Notes en la barra lateral del navegador al hacer clic en el icono de la extensión.
- `storage`: Permite guardar y recuperar tus notas localmente en el navegador.
