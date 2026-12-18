# Docket Notes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the `docket-notes/` Chrome Extension (Manifest V3) featuring a full-screen notes module and responsive Side Panel inspired by Docket, with pastel cards, live search, star pinning, hybrid `sync` + `local` storage, and JSON backup.

**Architecture:** Zero-build vanilla HTML5, CSS3 (Grid/Flexbox), and ES Module JavaScript inside `docket-notes/`. A single responsive view (`app/notes.html`) serves both the Chrome Side Panel (`side_panel.default_path`) and full-screen tab mode, backed by a hybrid storage module (`app/storage.js`) that writes to `chrome.storage.local` first and mirrors to `chrome.storage.sync` with graceful quota fallback.

**Tech Stack:** Chrome Extensions Manifest V3 (`sidePanel`, `storage`), HTML5, CSS3, Vanilla JS (ES Modules), Node.js `node:test` (`v24.14.0`) for unit tests.

**Spec:** `docs/superpowers/specs/2026-12-18-docket-notes-design.md`

## Global Constraints

- Zero build step: no bundler, no `npm install` runtime dependencies; must load directly via `chrome://extensions` (*Load unpacked*).
- Manifest V3 with `sidePanel` and `storage` permissions only.
- Pastel palette hex values: `amber` (`#FFD571`), `coral` (`#FF9E7D`), `lime` (`#E2EE85`), `lavender` (`#B99AFF`), `cyan` (`#14D2FF`).
- XSS safety: render all user-authored note content via `textContent`, never `innerHTML`.
- Empty notes (whitespace-only) must not be saved.

---

### Task 1: Extension Scaffold, Manifest V3, Background & Icons

**Files:**
- Create: `docket-notes/manifest.json`
- Create: `docket-notes/background.js`
- Create: `docket-notes/icons/icon16.png`
- Create: `docket-notes/icons/icon48.png`
- Create: `docket-notes/icons/icon128.png`
- Create: `docket-notes/README.md`

**Interfaces:**
- Consumes: none
- Produces: Valid Manifest V3 extension entry point (`docket-notes/manifest.json`) pointing `side_panel.default_path` to `app/notes.html` and `background.service_worker` to `background.js`.

- [ ] **Step 1: Create `docket-notes/manifest.json`**

```json
{
  "manifest_version": 3,
  "name": "Docket Notes",
  "version": "1.0.0",
  "description": "Panel minimalista de notitas pastel en pantalla completa y barra lateral.",
  "permissions": [
    "sidePanel",
    "storage"
  ],
  "background": {
    "service_worker": "background.js"
  },
  "action": {
    "default_title": "Abrir Docket Notes",
    "default_icon": {
      "16": "icons/icon16.png",
      "48": "icons/icon48.png",
      "128": "icons/icon128.png"
    }
  },
  "side_panel": {
    "default_path": "app/notes.html"
  },
  "icons": {
    "16": "icons/icon16.png",
    "48": "icons/icon48.png",
    "128": "icons/icon128.png"
  }
}
```

- [ ] **Step 2: Create `docket-notes/background.js`**

```js
chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((error) => console.error('Failed to set side panel behavior:', error));
  }
});
```

- [ ] **Step 3: Generate minimal Docket PNG icons (`16x16`, `48x48`, `128x128`)**

Run a one-off Node script using `zlib` (no external packages) to write valid RGBA PNGs with a rounded-feel warm amber `#FFD571` / dark `#111827` Docket note badge:

```powershell
node -e "
const fs = require('fs');
const zlib = require('zlib');
fs.mkdirSync('docket-notes/icons', { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}
function makePng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const r = size * 0.22;
  for (let y = 0; y < size; y++) {
    const row = y * (1 + size * 4);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const idx = row + 1 + x * 4;
      const dx = Math.max(0, r - x, x - (size - 1 - r));
      const dy = Math.max(0, r - y, y - (size - 1 - r));
      const inside = dx * dx + dy * dy <= r * r;
      if (!inside) { raw[idx]=0; raw[idx+1]=0; raw[idx+2]=0; raw[idx+3]=0; continue; }
      const fold = (x > size * 0.65 && y > size * 0.65);
      const line = (y > size * 0.28 && y < size * 0.36 && x > size * 0.2 && x < size * 0.78) ||
                   (y > size * 0.46 && y < size * 0.54 && x > size * 0.2 && x < size * 0.64);
      if (line) { raw[idx]=17; raw[idx+1]=24; raw[idx+2]=39; raw[idx+3]=255; }
      else if (fold) { raw[idx]=255; raw[idx+1]=158; raw[idx+2]=125; raw[idx+3]=255; }
      else { raw[idx]=255; raw[idx+1]=213; raw[idx+2]=113; raw[idx+3]=255; }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}
for (const s of [16, 48, 128]) fs.writeFileSync('docket-notes/icons/icon' + s + '.png', makePng(s));
"
```

- [ ] **Step 4: Create `docket-notes/README.md`**

```markdown
# Docket Notes

Extensión minimalista de Chrome (Manifest V3) para gestionar notas rápidas en **pantalla completa** y **panel lateral (Side Panel)** con estética pastel tipo Docket.

## Características
- Vista principal en **pantalla completa** y acceso rápido desde el **Side Panel**.
- Paleta de 5 colores pastel (`#FFD571`, `#FF9E7D`, `#E2EE85`, `#B99AFF`, `#14D2FF`).
- Búsqueda instantánea por contenido y fecha.
- Fijado de favoritas (`★`) siempre al inicio.
- Almacenamiento híbrido (`chrome.storage.sync` + respaldo automático en `chrome.storage.local`).
- Exportación e importación de respaldo en JSON.

## Instalación
1. Abre `chrome://extensions`.
2. Activa el **Modo de desarrollador**.
3. Haz clic en **Cargar descomprimida** y selecciona la carpeta `docket-notes`.
```

- [ ] **Step 5: Verify JSON & files and commit**

Run: `node -e "JSON.parse(require('fs').readFileSync('docket-notes/manifest.json','utf8')); console.log('manifest ok')"`
Expected: `manifest ok`

```powershell
git add docket-notes/manifest.json docket-notes/background.js docket-notes/icons docket-notes/README.md
git commit -m "feat(docket-notes): scaffold Manifest V3 extension, background and icons"
```

---

### Task 2: Hybrid Storage Layer (`app/storage.js`)

**Files:**
- Create: `docket-notes/app/storage.js`
- Test: `docket-notes/tests/storage.test.mjs`

**Interfaces:**
- Consumes: `chrome.storage.sync`, `chrome.storage.local`, `crypto.randomUUID`
- Produces:
  - `STORAGE_KEY` (`'docket_notes'`)
  - `PALETTE` (`{ amber, coral, lime, lavender, cyan }`)
  - `sortNotes(notes)` -> `Note[]`
  - `loadNotes(storageAreaProvider?)` -> `Promise<Note[]>`
  - `saveNotes(notes, storageAreaProvider?)` -> `Promise<{ synced: boolean, reason?: string }>`
  - `createNoteRecord({ content, color, pinned }, now?)` -> `Note`
  - `updateNoteRecord(notes, id, patch, now?)` -> `Note[]`
  - `deleteNoteRecord(notes, id)` -> `Note[]`
  - `validateImportedNotes(raw)` -> `Note[]` (throws on invalid structure)

- [ ] **Step 1: Write failing tests in `docket-notes/tests/storage.test.mjs`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  PALETTE,
  sortNotes,
  loadNotes,
  saveNotes,
  createNoteRecord,
  updateNoteRecord,
  deleteNoteRecord,
  validateImportedNotes,
} from '../app/storage.js';

function createMockStorage({ syncQuotaError = false, initialSync = {}, initialLocal = {} } = {}) {
  const syncStore = { ...initialSync };
  const localStore = { ...initialLocal };
  return {
    sync: {
      async get(key) {
        return { [key]: syncStore[key] };
      },
      async set(obj) {
        if (syncQuotaError) {
          throw new Error('QUOTA_BYTES quota exceeded');
        }
        Object.assign(syncStore, obj);
      },
    },
    local: {
      async get(key) {
        return { [key]: localStore[key] };
      },
      async set(obj) {
        Object.assign(localStore, obj);
      },
    },
    _dump: () => ({ syncStore, localStore }),
  };
}

test('createNoteRecord trims content, validates color, and sets timestamps', () => {
  const note = createNoteRecord({ content: '  Hola Docket  ', color: 'coral', pinned: true }, 1000);
  assert.ok(note.id);
  assert.equal(note.content, 'Hola Docket');
  assert.equal(note.color, 'coral');
  assert.equal(note.pinned, true);
  assert.equal(note.createdAt, 1000);
  assert.equal(note.updatedAt, 1000);
  assert.ok(PALETTE[note.color]);
});

test('createNoteRecord rejects empty content', () => {
  assert.throws(() => createNoteRecord({ content: '   ', color: 'amber' }), /empty/i);
});

test('sortNotes places pinned notes first, then newest updatedAt', () => {
  const notes = [
    { id: '1', content: 'old', color: 'amber', pinned: false, createdAt: 1, updatedAt: 10 },
    { id: '2', content: 'pinned old', color: 'coral', pinned: true, createdAt: 1, updatedAt: 5 },
    { id: '3', content: 'new', color: 'lime', pinned: false, createdAt: 1, updatedAt: 20 },
    { id: '4', content: 'pinned new', color: 'cyan', pinned: true, createdAt: 1, updatedAt: 15 },
  ];
  const sorted = sortNotes(notes);
  assert.deepEqual(sorted.map((n) => n.id), ['4', '2', '3', '1']);
});

test('saveNotes writes to local and sync, returning synced: true', async () => {
  const mock = createMockStorage();
  const sample = [createNoteRecord({ content: 'Test', color: 'amber' }, 100)];
  const result = await saveNotes(sample, mock);
  assert.deepEqual(result, { synced: true });
  assert.equal(mock._dump().localStore[STORAGE_KEY].length, 1);
  assert.equal(mock._dump().syncStore[STORAGE_KEY].length, 1);
});

test('saveNotes falls back gracefully to local when sync quota is exceeded', async () => {
  const mock = createMockStorage({ syncQuotaError: true });
  const sample = [createNoteRecord({ content: 'Big note', color: 'lavender' }, 200)];
  const result = await saveNotes(sample, mock);
  assert.equal(result.synced, false);
  assert.equal(result.reason, 'quota');
  assert.equal(mock._dump().localStore[STORAGE_KEY].length, 1);
});

test('loadNotes falls back to local when sync is empty', async () => {
  const localNotes = [createNoteRecord({ content: 'Local only', color: 'cyan' }, 300)];
  const mock = createMockStorage({ initialLocal: { [STORAGE_KEY]: localNotes } });
  const loaded = await loadNotes(mock);
  assert.equal(loaded.length, 1);
  assert.equal(loaded[0].content, 'Local only');
});

test('updateNoteRecord and deleteNoteRecord work immutably', () => {
  const n1 = createNoteRecord({ content: 'One', color: 'amber' }, 10);
  const n2 = createNoteRecord({ content: 'Two', color: 'lime' }, 20);
  const updated = updateNoteRecord([n1, n2], n1.id, { content: 'One edited', pinned: true }, 50);
  assert.equal(updated.find((n) => n.id === n1.id).content, 'One edited');
  assert.equal(updated.find((n) => n.id === n1.id).pinned, true);
  assert.equal(updated.find((n) => n.id === n1.id).updatedAt, 50);

  const afterDelete = deleteNoteRecord(updated, n2.id);
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, n1.id);
});

test('validateImportedNotes accepts valid backup and rejects malformed input', () => {
  const valid = validateImportedNotes([
    { id: 'a', content: 'Imported', color: 'unknown_color', pinned: true, createdAt: 1, updatedAt: 2 },
  ]);
  assert.equal(valid[0].color, 'amber');
  assert.throws(() => validateImportedNotes({ not: 'an array' }), /array/i);
  assert.throws(() => validateImportedNotes([{ id: 'x', content: '   ' }]), /invalid/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test docket-notes/tests/storage.test.mjs`
Expected: FAIL (`Cannot find module '../app/storage.js'`)

- [ ] **Step 3: Implement `docket-notes/app/storage.js`**

```js
export const STORAGE_KEY = 'docket_notes';

export const PALETTE = Object.freeze({
  amber: '#FFD571',
  coral: '#FF9E7D',
  lime: '#E2EE85',
  lavender: '#B99AFF',
  cyan: '#14D2FF',
});

const VALID_COLORS = new Set(Object.keys(PALETTE));

function normalizeColor(color) {
  return VALID_COLORS.has(color) ? color : 'amber';
}

function getDefaultStorage() {
  return {
    sync: globalThis.chrome?.storage?.sync,
    local: globalThis.chrome?.storage?.local,
  };
}

export function sortNotes(notes) {
  return [...notes].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });
}

export function createNoteRecord({ content, color = 'amber', pinned = false }, now = Date.now()) {
  const trimmed = typeof content === 'string' ? content.trim() : '';
  if (!trimmed) {
    throw new Error('Note content cannot be empty');
  }
  return {
    id: globalThis.crypto.randomUUID(),
    content: trimmed,
    color: normalizeColor(color),
    pinned: Boolean(pinned),
    createdAt: now,
    updatedAt: now,
  };
}

export function updateNoteRecord(notes, id, patch, now = Date.now()) {
  return notes.map((note) => {
    if (note.id !== id) return note;
    const nextContent =
      patch.content !== undefined ? String(patch.content).trim() : note.content;
    if (!nextContent) {
      throw new Error('Note content cannot be empty');
    }
    return {
      ...note,
      content: nextContent,
      color: patch.color !== undefined ? normalizeColor(patch.color) : note.color,
      pinned: patch.pinned !== undefined ? Boolean(patch.pinned) : note.pinned,
      updatedAt: now,
    };
  });
}

export function deleteNoteRecord(notes, id) {
  return notes.filter((note) => note.id !== id);
}

export function validateImportedNotes(raw) {
  if (!Array.isArray(raw)) {
    throw new Error('Backup must be a JSON array of notes');
  }
  const now = Date.now();
  return raw.map((item) => {
    if (!item || typeof item !== 'object' || typeof item.content !== 'string' || !item.content.trim()) {
      throw new Error('Invalid note entry in backup');
    }
    return {
      id: typeof item.id === 'string' && item.id ? item.id : globalThis.crypto.randomUUID(),
      content: item.content.trim(),
      color: normalizeColor(item.color),
      pinned: Boolean(item.pinned),
      createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
      updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : now,
    };
  });
}

export async function loadNotes(storageProvider = getDefaultStorage()) {
  let notes = null;

  if (storageProvider.sync) {
    try {
      const syncData = await storageProvider.sync.get(STORAGE_KEY);
      if (Array.isArray(syncData?.[STORAGE_KEY]) && syncData[STORAGE_KEY].length > 0) {
        notes = syncData[STORAGE_KEY];
      }
    } catch {
      // Fall back to local storage
    }
  }

  if (!notes && storageProvider.local) {
    try {
      const localData = await storageProvider.local.get(STORAGE_KEY);
      if (Array.isArray(localData?.[STORAGE_KEY])) {
        notes = localData[STORAGE_KEY];
      }
    } catch {
      notes = [];
    }
  }

  return sortNotes(notes || []);
}

export async function saveNotes(notes, storageProvider = getDefaultStorage()) {
  const ordered = sortNotes(notes);

  if (storageProvider.local) {
    await storageProvider.local.set({ [STORAGE_KEY]: ordered });
  }

  if (!storageProvider.sync) {
    return { synced: false, reason: 'unavailable' };
  }

  try {
    await storageProvider.sync.set({ [STORAGE_KEY]: ordered });
    return { synced: true };
  } catch (error) {
    const msg = String(error?.message || '');
    const isQuota = /quota/i.test(msg);
    return { synced: false, reason: isQuota ? 'quota' : 'error' };
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test docket-notes/tests/storage.test.mjs`
Expected: PASS (all 8 tests passing)

- [ ] **Step 5: Commit**

```powershell
git add docket-notes/app/storage.js docket-notes/tests/storage.test.mjs
git commit -m "feat(docket-notes): add hybrid sync+local storage module with tests"
```

---

### Task 3: Docket UI Markup & Styling (`app/notes.html` & `app/styles.css`)

**Files:**
- Create: `docket-notes/app/notes.html`
- Create: `docket-notes/app/styles.css`

**Interfaces:**
- Consumes: none (static HTML/CSS structure with explicit IDs & `data-*` attributes)
- Produces: DOM contract for `app.js`:
  - `#btn-add` (circular `+` button), `#quick-colors` (popover color dots `[data-color]`)
  - `#btn-expand` (open full-screen tab), `#btn-export`, `#btn-import`, `#file-import`
  - `#search-input` (search input)
  - `#notes-grid` (cards container), `#empty-state`
  - `#sync-banner` (quota warning toast)
  - `#note-modal`, `#modal-card`, `#modal-title`, `#note-textarea`, `#modal-colors`, `#btn-modal-pin`, `#btn-modal-delete`, `#btn-modal-cancel`, `#btn-modal-save`

- [ ] **Step 1: Create `docket-notes/app/notes.html`**

Write clean semantic HTML5 with inline SVG icons (search, plus, star, pencil, expand, download, upload, close, trash) so there are zero external font/icon dependencies.

- [ ] **Step 2: Create `docket-notes/app/styles.css`**

Implement the exact Docket aesthetic:
- White canvas (`#FFFFFF`), narrow left sidebar (`84px` wide on desktop/fullscreen, `64px` below `600px`), subtle `1px solid #F1F2F4` divider.
- Black circular `+` button (`44px`), floating pastel color dots popover on click/hover.
- Minimal borderless `Search` bar at top, large `Notes` heading (`40px`, `-0.03em` tracking).
- Responsive CSS Grid (`repeat(auto-fill, minmax(230px, 1fr))` on fullscreen, `minmax(180px, 1fr)` on narrow Side Panel).
- Pastel cards (`border-radius: 20px`, `min-height: 220px`, `padding: 22px`), top-right circular black star badge (`30px`, hidden/subtle until hover unless pinned), bottom-left date, bottom-right circular black edit button (`34px`).
- Centered modal editor styled as an enlarged rounded pastel card with smooth scale-in transition, color dot selector, pin toggle, delete button, and save button.

- [ ] **Step 3: Commit**

```powershell
git add docket-notes/app/notes.html docket-notes/app/styles.css
git commit -m "feat(docket-notes): add Docket UI markup and pastel responsive styles"
```

---

### Task 4: Interactive App Controller & Pure Helpers (`app/app.js`)

**Files:**
- Create: `docket-notes/app/helpers.js`
- Create: `docket-notes/app/app.js`
- Test: `docket-notes/tests/helpers.test.mjs`

**Interfaces:**
- Consumes: `PALETTE`, `STORAGE_KEY`, `loadNotes`, `saveNotes`, `createNoteRecord`, `updateNoteRecord`, `deleteNoteRecord`, `validateImportedNotes` from `./storage.js`
- Produces:
  - `formatNoteDate(timestamp)` -> `string` (e.g. `"Dec 18, 2026"`)
  - `filterNotes(notes, query)` -> `Note[]` (matches `content` or formatted date case-insensitively)
  - Full interactive UI wiring in `app/app.js`

- [ ] **Step 1: Write failing tests in `docket-notes/tests/helpers.test.mjs`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatNoteDate, filterNotes } from '../app/helpers.js';

test('formatNoteDate formats timestamp into readable English/short month date', () => {
  const ts = Date.UTC(2020, 4, 21, 12, 0, 0);
  const formatted = formatNoteDate(ts, 'en-US');
  assert.equal(formatted, 'May 21, 2020');
});

test('filterNotes filters by content and formatted date case-insensitively', () => {
  const notes = [
    { id: '1', content: 'Design system tokens', createdAt: Date.UTC(2020, 4, 21, 12) },
    { id: '2', content: 'Grocery list', createdAt: Date.UTC(2020, 5, 5, 12) },
  ];
  assert.equal(filterNotes(notes, '').length, 2);
  assert.deepEqual(filterNotes(notes, 'TOKENS').map((n) => n.id), ['1']);
  assert.deepEqual(filterNotes(notes, 'june').map((n) => n.id), ['2']);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test docket-notes/tests/helpers.test.mjs`
Expected: FAIL (`Cannot find module '../app/helpers.js'`)

- [ ] **Step 3: Implement `docket-notes/app/helpers.js`**

```js
export function formatNoteDate(timestamp, locale = 'en-US') {
  const date = new Date(timestamp || Date.now());
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function filterNotes(notes, query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return notes;
  return notes.filter((note) => {
    const contentMatch = note.content.toLowerCase().includes(q);
    const dateMatch = formatNoteDate(note.createdAt).toLowerCase().includes(q);
    return contentMatch || dateMatch;
  });
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test docket-notes/tests/helpers.test.mjs`
Expected: PASS

- [ ] **Step 5: Implement `docket-notes/app/app.js`**

Wire:
- `renderNotes()` using `document.createElement` and `textContent` (no `innerHTML` for user content).
- Click `+` to toggle `#quick-colors` or open new note modal directly with selected color.
- Click card `★` button to toggle `pinned` immediately and persist.
- Click card `✎` button (or double-click card) to open editor modal.
- Modal shortcuts (`Ctrl+Enter` / `Cmd+Enter` to save, `Esc` to close), color dot switching, pin toggle, two-click or inline delete confirmation.
- `#search-input` live filtering.
- `#btn-expand` opens `chrome.tabs.create({ url: chrome.runtime.getURL('app/notes.html?mode=full') })` and hides itself when already in full-screen tab (`window.innerWidth > 540` or `?mode=full`).
- Export JSON (`Blob` download `docket-notes-backup.json`) and Import JSON (`FileReader` + `validateImportedNotes`).
- `chrome.storage.onChanged` listener to keep Side Panel and Full-screen tab in sync.

- [ ] **Step 6: Commit**

```powershell
git add docket-notes/app/helpers.js docket-notes/app/app.js docket-notes/tests/helpers.test.mjs
git commit -m "feat(docket-notes): add app controller, helpers and unit tests"
```

---

### Task 5: Root README Update & Full Verification

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Add Docket Notes row to root `README.md`**

Add a table entry for **Docket Notes** (`docket-notes/`) in `README.md` matching the existing format.

- [ ] **Step 2: Run full test suite and manifest validation**

Run: `node --test docket-notes/tests/*.test.mjs`
Expected: All tests pass (10/10).

Run: `node -e "JSON.parse(require('fs').readFileSync('docket-notes/manifest.json','utf8')); console.log('manifest valid')"`
Expected: `manifest valid`

- [ ] **Step 3: Commit**

```powershell
git add README.md
git commit -m "docs: add Docket Notes to repository README"
```
