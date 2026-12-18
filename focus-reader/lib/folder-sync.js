/**
 * FocusReaderFolderSync
 * Persists a FileSystemDirectoryHandle in IndexedDB (e.g. Documents/Lecturas Web)
 * and exports saved articles as standalone HTML files + JSON index.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'focus_reader_fs';
  const STORE_NAME = 'handles';
  const HANDLE_KEY = 'lecturas_web_dir';

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(STORE_NAME);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveHandle(handle) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(handle, HANDLE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getHandle() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(HANDLE_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function pickFolder() {
    if (!window.showDirectoryPicker) {
      throw new Error('Tu navegador no soporta File System Access API.');
    }
    const handle = await window.showDirectoryPicker({
      id: 'lecturas-web',
      mode: 'readwrite',
      startIn: 'documents'
    });
    await saveHandle(handle);
    return handle;
  }

  async function ensurePermission(handle) {
    if (!handle) return false;
    const opts = { mode: 'readwrite' };
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    return (await handle.requestPermission(opts)) === 'granted';
  }

  function sanitizeFileName(name) {
    return String(name || 'articulo')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9\s-_]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 80) || 'articulo';
  }

  function buildStandaloneHtml(article) {
    const esc = (s) => String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
    const tagsHtml = Array.isArray(article.tags) && article.tags.length > 0
      ? `<div class="tags">${article.tags.map((t) => `<span>#${esc(t)}</span>`).join(' ')}</div>`
      : '';
    return `<!DOCTYPE html>
<html lang="${esc(article.lang || 'es')}">
<head>
  <meta charset="utf-8" />
  <title>${esc(article.title)}</title>
  <style>
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Georgia, serif; max-width: 680px; margin: 48px auto; padding: 0 20px; color: #18181b; line-height: 1.75; font-size: 18px; background: #fcfcfa; }
    h1 { font-size: 30px; line-height: 1.25; margin-bottom: 8px; }
    .meta { color: #52525b; font-size: 13px; margin-bottom: 16px; border-bottom: 1px solid #e4e4e7; padding-bottom: 12px; }
    .tags span { display: inline-block; background: #f4f4f2; border: 1px solid #d4d4d8; border-radius: 999px; padding: 2px 10px; font-size: 12px; margin-right: 6px; }
    .tags { margin-bottom: 24px; }
    img { max-width: 100%; height: auto; border-radius: 8px; }
    mark.fr-mark { background-color: #fef08a; color: #18181b; padding: 1px 2px; border-radius: 2px; }
    mark.fr-mark[data-has-note="true"] { border-bottom: 2px solid #1d4ed8; }
    .fr-postit { display: inline-block; margin: 0 4px; padding: 1px 7px; border-radius: 5px; background-color: #fef9c3; color: #422006; border: 1px solid #fde047; font-family: sans-serif; font-size: 0.78em; }
    blockquote { border-left: 3px solid #1d4ed8; padding-left: 14px; color: #52525b; margin: 20px 0; }
  </style>
</head>
<body>
  <h1>${esc(article.title)}</h1>
  <div class="meta">${esc(article.siteName || '')}${article.byline ? ' · ' + esc(article.byline) : ''} · <a href="${esc(article.url)}">Original</a></div>
  ${tagsHtml}
  ${article.html || ''}
</body>
</html>`;
  }

  function getStickyTitleOrHost(url, notes) {
    const firstTitle = Array.isArray(notes)
      ? notes.find((n) => n && typeof n.title === 'string' && n.title.trim())?.title.trim()
      : '';
    if (firstTitle) return firstTitle;
    try {
      return new URL(url).hostname || url || 'notas';
    } catch {
      return url || 'notas';
    }
  }

  function buildStickyMarkdownFile(url, notes) {
    const list = Array.isArray(notes) ? notes : [];
    const title = getStickyTitleOrHost(url, list);
    const latestTimestamp = list.reduce((max, n) => {
      const ts = Number(n?.updatedAt);
      return Number.isFinite(ts) && ts > max ? ts : max;
    }, 0);
    const updatedIso = new Date(latestTimestamp || Date.now()).toISOString();

    const sections = list.map((note, idx) => {
      const color = note?.color || 'yellow';
      const body = String(note?.text || '').trim() || '_Nota vacía_';
      return `## Nota ${idx + 1} (${color})\n\n${body}`;
    });

    return [
      `# ${title}`,
      '',
      `- URL: ${url || ''}`,
      `- Actualizado: ${updatedIso}`,
      '',
      ...sections,
      ''
    ].join('\n');
  }

  async function writeTextFile(dirHandle, fileName, content) {
    const fileHandle = await dirHandle.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(content);
    await writable.close();
  }

  async function syncAllToFolder(savedArticlesMap, stickyNotesMap = {}) {
    const handle = await getHandle();
    if (!handle) throw new Error('Primero vincula la carpeta "Lecturas Web".');
    const ok = await ensurePermission(handle);
    if (!ok) throw new Error('Permiso denegado para escribir en la carpeta.');

    const entries = Object.values(savedArticlesMap || {});
    for (const article of entries) {
      const fileName = `${sanitizeFileName(article.title)}.html`;
      await writeTextFile(handle, fileName, buildStandaloneHtml(article));
    }

    await writeTextFile(handle, 'lecturas-index.json', JSON.stringify(savedArticlesMap || {}, null, 2));

    const stickyEntries = Object.entries(stickyNotesMap || {}).filter(
      ([, notes]) => Array.isArray(notes) && notes.length > 0
    );
    let totalNotesCount = 0;

    if (stickyEntries.length > 0) {
      const notesDir = await handle.getDirectoryHandle('notas', { create: true });
      for (const [url, notes] of stickyEntries) {
        totalNotesCount += notes.length;
        const baseName = sanitizeFileName(getStickyTitleOrHost(url, notes));
        await writeTextFile(notesDir, `${baseName}.md`, buildStickyMarkdownFile(url, notes));
      }
      await writeTextFile(handle, 'notas-index.json', JSON.stringify(stickyNotesMap || {}, null, 2));
    }

    return { folderName: handle.name, count: entries.length, notesCount: totalNotesCount };
  }

  global.FocusReaderFolderSync = {
    getHandle,
    pickFolder,
    syncAllToFolder
  };
})(window);
