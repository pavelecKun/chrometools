# Docket Notes — Diseño de Extensión Chrome (Manifest V3)

**Fecha:** 2026-12-18  
**Ubicación en el repositorio:** `docket-notes/`  
**Stack:** HTML5, CSS3 (Grid/Flexbox), JavaScript (ES Modules, sin paso de compilación)

---

## 1. Objetivo y Experiencia de Usuario

Extensión minimalista de notas rápidas para Google Chrome y Microsoft Edge, inspirada en el diseño de **Docket**: interfaz blanca y limpia con barra lateral estrecha, buscador superior, título **Notes** y una cuadrícula de tarjetas redondeadas en colores pastel.

La extensión ofrece dos modos complementarios compartiendo la misma interfaz responsiva:
1. **Pantalla completa (módulo principal):** vista amplia en pestaña completa con cuadrícula multi-columna para gestionar todas las notas cómodamente.
2. **Panel lateral (Side Panel):** acceso rápido en cualquier pestaña del navegador al hacer clic en el icono de la extensión, con botón directo para abrir la vista en pantalla completa.

---

## 2. Estructura de Archivos

```text
docket-notes/
├── manifest.json          # Manifest V3: sidePanel, storage
├── background.js          # Abre el Side Panel al pulsar el icono de acción
├── README.md              # Documentación e instalación
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
├── app/
│   ├── notes.html         # Vista única (Side Panel y Pantalla Completa)
│   ├── styles.css         # Diseño Docket + CSS Grid responsivo
│   ├── storage.js         # Persistencia híbrida (sync + respaldo local)
│   └── app.js             # Estado, renderizado, búsqueda y modal editor
└── tests/
    └── storage.test.mjs   # Pruebas unitarias con node:test
```

---

## 3. Diseño Visual (Fiel a la referencia)

- **Layout:**
  - **Barra lateral izquierda fija** (`84px` en pantalla completa, `64px` en Side Panel), fondo `#FFFFFF`, borde derecho `1px solid #F0F0F0`:
    - Marca superior **`Docket`** en negrita (`#111827`).
    - Botón circular negro **`+`** (`44px × 44px`, `#111827`) con menú rápido de colores pastel o apertura directa del editor.
    - Zona inferior: botón para **Expandir a pantalla completa** (oculto si ya está en pestaña completa) y botones discretos para **Exportar / Importar JSON**.
  - **Área principal** (`background: #FFFFFF`, `padding` generoso en pantalla completa):
    - Buscador superior **`Search`** con icono de lupa (`#9CA3AF`), sin bordes pesados, que filtra en tiempo real por contenido y fecha.
    - Título **`Notes`** (`40px`, peso `700`, `#111827`, tracking ajustado).
    - **Cuadrícula de tarjetas:** `grid-template-columns: repeat(auto-fill, minmax(230px, 1fr))`, `gap: 20px` (en Side Panel estrecho se adapta automáticamente a 1–2 columnas).
- **Tarjetas de notas:**
  - Forma cuadrada/ligeramente rectangular (`min-height: 220px`, `border-radius: 20px`, `padding: 22px`), tipografía oscura legible (`#1F2937`).
  - **Paleta de 5 colores pastel:**
    - Ámbar: `#FFD571`
    - Coral: `#FF9E7D`
    - Lima: `#E2EE85`
    - Lavanda: `#B99AFF`
    - Cian: `#14D2FF`
  - **Elementos de cada tarjeta:**
    - Esquina superior derecha: botón circular negro (`30px`, `#111827`) con estrella **`★`** en dorado/blanco cuando está fijada/favorita; visible tenue al hacer *hover* si no está fijada.
    - Centro/superior: texto de la nota (`white-space: pre-wrap`, recorte limpio si es muy larga).
    - Pie izquierdo: fecha formateada (`May 21, 2020` / formato legible local).
    - Pie derecho: botón circular negro (`34px`, `#111827`) con icono lápiz **`✎`** en blanco para editar.
- **Modal de creación / edición:**
  - Tarjeta ampliada centrada con el color pastel activo, `<textarea>` auto-enfocado, selector circular de los 5 colores pastel, toggle de favorita (`★`), botón **Eliminar** (con confirmación en dos pasos o inline) y botón **Guardar**.
  - Atajos dentro del editor: `Ctrl+Enter` / `Cmd+Enter` para guardar, `Esc` para cerrar.

---

## 4. Arquitectura de Datos y Almacenamiento Híbrido

### Modelo de Nota
```js
{
  id: string,        // crypto.randomUUID()
  content: string,   // Texto de la nota
  color: string,     // Clave de paleta: 'amber' | 'coral' | 'lime' | 'lavender' | 'cyan'
  pinned: boolean,   // Favorita (se ordena primero)
  createdAt: number, // Timestamp ms
  updatedAt: number  // Timestamp ms
}
```

### Flujo de Persistencia (`app/storage.js`)
1. **Lectura (`loadNotes`):**
   - Intenta leer `docket_notes` desde `chrome.storage.sync`.
   - Si `sync` está vacío o falla, lee desde `chrome.storage.local`.
   - Devuelve las notas ordenadas: primero `pinned === true`, luego por `updatedAt` descendente.
2. **Escritura (`saveNotes`):**
   - Escribe siempre primero en `chrome.storage.local` (garantiza persistencia hasta ~10 MB).
   - Intenta escribir en `chrome.storage.sync` (límite ~100 KB total / 8 KB por ítem).
   - Si `chrome.storage.sync` lanza error por cuota (`QUOTA_BYTES` / `QUOTA_BYTES_PER_ITEM`), captura el error sin fallar y devuelve `{ synced: false, reason: 'quota' }` para mostrar un aviso discreto en la UI sin perder datos.
3. **Sincronización entre vistas:**
   - `app.js` se suscribe a `chrome.storage.onChanged` para reflejar cambios instantáneamente entre el Side Panel y la pestaña de pantalla completa.
4. **Respaldo manual:**
   - Exportar notas a archivo `docket-notes-backup.json` e importar desde JSON validando estructura y tipos.

---

## 5. Manejo de Errores y Casos Borde

- **Notas vacías:** No se guardan notas con texto vacío (solo espacios); al intentar guardar vacío se muestra foco o se descarta si es nueva.
- **Cuota de `sync` superada:** Banner/toast sutil no intrusivo indicando que la nota se guardó localmente.
- **Importación JSON inválida:** Validación estricta de array y campos requeridos antes de sobrescribir/fusionar, con mensaje de error claro.
- **Prevención XSS:** Todo el texto de las notas se renderiza con `textContent`, nunca `innerHTML`.

---

## 6. Pruebas y Verificación

1. **Pruebas unitarias (`node --test tests/storage.test.mjs`):**
   - Mock ligero de `chrome.storage.local` y `chrome.storage.sync`.
   - Verificar CRUD (`createNote`, `updateNote`, `deleteNote`, `togglePin`), ordenamiento (`pinned` primero, luego recientes), fallback `sync` → `local` y manejo sin pérdida cuando `sync` rechaza por cuota.
2. **Verificación manual en Chrome:**
   - Cargar `docket-notes/` en `chrome://extensions` (*Load unpacked*).
   - Verificar apertura en Side Panel y expansión a pantalla completa.
   - Probar creación con distintos colores, edición, búsqueda en vivo, fijado con `★`, eliminación y recarga para confirmar persistencia.
