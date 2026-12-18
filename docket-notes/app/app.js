import {
  PALETTE,
  STORAGE_KEY,
  SYNC_META_KEY,
  loadNotes,
  loadSyncMeta,
  saveNotes,
  createNoteRecord,
  updateNoteRecord,
  deleteNoteRecord,
  validateImportedNotes,
  sortNotes,
} from './storage.js';
import { formatNoteDate, filterNotes } from './helpers.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const ENTER_ANIMATION_FALLBACK_MS = 350;
const LEAVE_ANIMATION_FALLBACK_MS = 240;
const ERROR_BANNER_TIMEOUT_MS = 6000;

const btnAdd = document.getElementById('btn-add');
const quickColors = document.getElementById('quick-colors');
const btnExpand = document.getElementById('btn-expand');
const btnExport = document.getElementById('btn-export');
const btnImport = document.getElementById('btn-import');
const fileImport = document.getElementById('file-import');
const searchInput = document.getElementById('search-input');
const notesGrid = document.getElementById('notes-grid');
const emptyState = document.getElementById('empty-state');
const emptyStateTitle = emptyState?.querySelector('.empty-state-title') ?? null;
const emptyStateHint = emptyState?.querySelector('.empty-state-hint') ?? null;
const syncBanner = document.getElementById('sync-banner');
const errorBanner = document.getElementById('error-banner');
const errorBannerText = document.getElementById('error-banner-text');
const btnDismissError = document.getElementById('btn-dismiss-error');

const noteModal = document.getElementById('note-modal');
const modalCard = document.getElementById('modal-card');
const modalTitle = document.getElementById('modal-title');
const noteTextarea = document.getElementById('note-textarea');
const modalColors = document.getElementById('modal-colors');
const btnModalPin = document.getElementById('btn-modal-pin');
const btnModalDelete = document.getElementById('btn-modal-delete');
const btnModalCancel = document.getElementById('btn-modal-cancel');
const btnModalSave = document.getElementById('btn-modal-save');

const defaultDeleteIconNodes = btnModalDelete
  ? Array.from(btnModalDelete.childNodes).map((node) => node.cloneNode(true))
  : [];

let notes = [];
let enteringNoteId = null;
let activeSaves = 0;
let syncQuotaFallback = false;
let errorBannerTimerId = null;
const pendingDeleteIds = new Set();

const modalState = {
  isOpen: false,
  mode: 'create',
  noteId: null,
  color: 'amber',
  pinned: false,
  deleteArmed: false,
};

function createSvgIcon(size, shapes) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  for (const [tag, attrs] of shapes) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
      el.setAttribute(key, value);
    }
    svg.appendChild(el);
  }
  return svg;
}

function createStarIcon() {
  return createSvgIcon(14, [
    ['polygon', { points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2' }],
  ]);
}

function createPencilIcon() {
  return createSvgIcon(14, [
    ['path', { d: 'M12 20h9' }],
    ['path', { d: 'M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z' }],
  ]);
}

function resolveColor(color) {
  return typeof color === 'string' && Object.hasOwn(PALETTE, color) ? color : 'amber';
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function findCardElement(noteId) {
  for (const child of notesGrid.children) {
    if (child.dataset?.noteId === noteId) {
      return child;
    }
  }
  return null;
}

function setQuickColorsOpen(isOpen) {
  quickColors.classList.toggle('is-open', isOpen);
  btnAdd.classList.toggle('is-open', isOpen);
  btnAdd.setAttribute('aria-expanded', String(isOpen));
}

function updateExpandButtonVisibility() {
  if (!btnExpand) {
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const isFullMode = params.get('mode') === 'full';
  btnExpand.hidden = isFullMode || window.innerWidth > 540;
}

function applySyncBannerState() {
  if (!syncBanner) {
    return;
  }
  syncBanner.hidden = !syncQuotaFallback;
}

function hideErrorBanner() {
  if (errorBannerTimerId !== null) {
    window.clearTimeout(errorBannerTimerId);
    errorBannerTimerId = null;
  }
  if (errorBanner) {
    errorBanner.hidden = true;
  }
  if (errorBannerText) {
    errorBannerText.textContent = '';
  }
}

function showErrorBanner(message) {
  if (!errorBanner || !errorBannerText) {
    return;
  }
  if (errorBannerTimerId !== null) {
    window.clearTimeout(errorBannerTimerId);
  }
  errorBannerText.textContent = message;
  errorBanner.hidden = false;
  errorBannerTimerId = window.setTimeout(hideErrorBanner, ERROR_BANNER_TIMEOUT_MS);
}

function updateSyncBanner(saveResult) {
  if (saveResult?.synced === false && saveResult.reason === 'quota') {
    syncQuotaFallback = true;
  } else if (saveResult?.synced === true) {
    syncQuotaFallback = false;
  }
  applySyncBannerState();
}

async function persistNotes() {
  activeSaves += 1;
  try {
    const result = await saveNotes(notes);
    updateSyncBanner(result);
    return result;
  } finally {
    activeSaves -= 1;
  }
}

function updateEmptyState(totalCount, filteredCount) {
  if (!emptyState) {
    return;
  }
  if (filteredCount > 0) {
    emptyState.hidden = true;
    return;
  }

  emptyState.hidden = false;
  if (totalCount === 0) {
    if (emptyStateTitle) {
      emptyStateTitle.textContent = 'No notes yet';
    }
    if (emptyStateHint) {
      emptyStateHint.textContent = 'Tap the + button on the left to pick a color and jot something down.';
    }
  } else {
    if (emptyStateTitle) {
      emptyStateTitle.textContent = 'No matching notes';
    }
    if (emptyStateHint) {
      emptyStateHint.textContent = 'Try another search term or clear the search box.';
    }
  }
}

function watchEnterAnimation(card, noteId) {
  let done = false;
  const finish = () => {
    if (done) {
      return;
    }
    done = true;
    window.clearTimeout(timerId);
    card.removeEventListener('animationend', onAnimationEnd);
    card.classList.remove('note-card--entering');
    if (enteringNoteId === noteId) {
      enteringNoteId = null;
    }
  };

  const onAnimationEnd = (event) => {
    if (event.target === card) {
      finish();
    }
  };

  const timerId = window.setTimeout(finish, ENTER_ANIMATION_FALLBACK_MS);
  card.addEventListener('animationend', onAnimationEnd);
}

function createNoteCardElement(note) {
  const color = resolveColor(note.color);
  const isPinned = Boolean(note.pinned);

  const card = document.createElement('article');
  card.className = 'note-card';
  if (isPinned) {
    card.classList.add('is-pinned');
  }
  card.dataset.noteId = note.id;
  card.dataset.color = color;
  card.style.backgroundColor = PALETTE[color];

  const header = document.createElement('div');
  header.className = 'note-card-header';

  const pinBtn = document.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = 'btn-icon-circle btn-pin note-pin-btn';
  if (isPinned) {
    pinBtn.classList.add('is-pinned');
  }
  pinBtn.setAttribute('aria-pressed', String(isPinned));
  pinBtn.setAttribute('aria-label', isPinned ? 'Unpin note' : 'Pin note');
  pinBtn.title = isPinned ? 'Unpin note' : 'Pin note';
  pinBtn.appendChild(createStarIcon());
  pinBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    void toggleCardPin(note.id);
  });

  header.appendChild(pinBtn);

  const contentEl = document.createElement('p');
  contentEl.className = 'note-content';
  contentEl.textContent = note.content;

  const footer = document.createElement('div');
  footer.className = 'note-footer';

  const dateEl = document.createElement('span');
  dateEl.className = 'note-date';
  dateEl.textContent = formatNoteDate(note.updatedAt ?? note.createdAt);

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'btn-icon-circle note-edit-btn';
  editBtn.setAttribute('aria-label', 'Edit note');
  editBtn.title = 'Edit note';
  editBtn.appendChild(createPencilIcon());
  editBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    openEditModal(note.id);
  });

  footer.append(dateEl, editBtn);
  card.append(header, contentEl, footer);

  card.addEventListener('dblclick', (event) => {
    if (event.target instanceof Element && event.target.closest('button')) {
      return;
    }
    openEditModal(note.id);
  });

  if (enteringNoteId === note.id) {
    card.classList.add('note-card--entering');
    watchEnterAnimation(card, note.id);
  }

  return card;
}

function renderNotes() {
  const query = searchInput?.value ?? '';
  const activeNotes = pendingDeleteIds.size > 0
    ? notes.filter((note) => !pendingDeleteIds.has(note.id))
    : notes;
  const visibleNotes = filterNotes(activeNotes, query);

  const fragment = document.createDocumentFragment();
  for (const note of visibleNotes) {
    fragment.appendChild(createNoteCardElement(note));
  }

  notesGrid.replaceChildren(fragment);
  updateEmptyState(activeNotes.length, visibleNotes.length);
}

async function toggleCardPin(noteId) {
  const target = notes.find((note) => note.id === noteId);
  if (!target) {
    return;
  }

  notes = sortNotes(updateNoteRecord(notes, noteId, { pinned: !target.pinned }));
  renderNotes();
  try {
    await persistNotes();
  } catch (error) {
    console.error('Failed to persist pin state:', error);
    showErrorBanner('Could not save note changes to storage.');
  }
}

function applyModalColor(color) {
  const resolved = resolveColor(color);
  modalState.color = resolved;
  modalCard.dataset.color = resolved;
  modalCard.style.backgroundColor = PALETTE[resolved];

  for (const dot of modalColors.querySelectorAll('[data-color]')) {
    const selected = dot.dataset.color === resolved;
    dot.classList.toggle('is-active', selected);
    dot.setAttribute('aria-pressed', String(selected));
  }
}

function applyModalPin(pinned) {
  modalState.pinned = Boolean(pinned);
  btnModalPin.classList.toggle('is-pinned', modalState.pinned);
  btnModalPin.setAttribute('aria-pressed', String(modalState.pinned));
  btnModalPin.setAttribute('aria-label', modalState.pinned ? 'Unpin note' : 'Pin note');
  btnModalPin.title = modalState.pinned ? 'Unpin note' : 'Pin note';
}

function resetModalDeleteButton() {
  modalState.deleteArmed = false;
  btnModalDelete.classList.remove('is-confirming');
  btnModalDelete.style.width = '';
  btnModalDelete.style.padding = '';
  btnModalDelete.style.backgroundColor = '';
  btnModalDelete.style.color = '';
  btnModalDelete.setAttribute('aria-label', 'Delete note');
  btnModalDelete.title = 'Delete note';
  btnModalDelete.replaceChildren(...defaultDeleteIconNodes.map((node) => node.cloneNode(true)));
}

function armModalDeleteButton() {
  modalState.deleteArmed = true;
  btnModalDelete.classList.add('is-confirming');
  btnModalDelete.textContent = 'Confirm delete?';
  btnModalDelete.setAttribute('aria-label', 'Confirm delete?');
  btnModalDelete.title = 'Click again to delete';
  btnModalDelete.style.width = 'auto';
  btnModalDelete.style.padding = '0 12px';
  btnModalDelete.style.backgroundColor = '#EF4444';
  btnModalDelete.style.color = '#FFFFFF';
}

function openCreateModal(color = 'amber') {
  modalState.isOpen = true;
  modalState.mode = 'create';
  modalState.noteId = null;

  modalTitle.textContent = 'New note';
  noteTextarea.value = '';
  applyModalColor(color);
  applyModalPin(false);
  resetModalDeleteButton();
  btnModalDelete.hidden = true;

  noteModal.hidden = false;
  noteModal.classList.add('is-open');
  noteTextarea.focus();
}

function openEditModal(noteId) {
  const note = notes.find((item) => item.id === noteId);
  if (!note) {
    return;
  }

  modalState.isOpen = true;
  modalState.mode = 'edit';
  modalState.noteId = note.id;

  modalTitle.textContent = 'Edit note';
  noteTextarea.value = note.content;
  applyModalColor(note.color);
  applyModalPin(note.pinned);
  resetModalDeleteButton();
  btnModalDelete.hidden = false;

  noteModal.hidden = false;
  noteModal.classList.add('is-open');
  noteTextarea.focus();
  const length = noteTextarea.value.length;
  noteTextarea.setSelectionRange(length, length);
}

function closeModal() {
  modalState.isOpen = false;
  modalState.noteId = null;
  resetModalDeleteButton();
  noteModal.classList.remove('is-open');
  noteModal.hidden = true;
}

async function handleModalSave() {
  const rawContent = noteTextarea.value;
  if (rawContent.trim().length === 0) {
    noteTextarea.focus();
    return;
  }

  if (modalState.mode === 'create') {
    const created = createNoteRecord({
      content: rawContent,
      color: modalState.color,
      pinned: modalState.pinned,
    });
    enteringNoteId = created.id;
    notes = sortNotes([created, ...notes]);
  } else if (modalState.mode === 'edit' && modalState.noteId) {
    notes = sortNotes(
      updateNoteRecord(notes, modalState.noteId, {
        content: rawContent,
        color: modalState.color,
        pinned: modalState.pinned,
      })
    );
  }

  closeModal();
  renderNotes();
  try {
    await persistNotes();
  } catch (error) {
    console.error('Failed to save note:', error);
    showErrorBanner('Could not save note to storage.');
  }
}

function waitForCardLeave(card) {
  if (!card || prefersReducedMotion()) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timerId);
      card.removeEventListener('animationend', onAnimationEnd);
      resolve();
    };

    const onAnimationEnd = (event) => {
      if (event.target === card) {
        finish();
      }
    };

    const timerId = window.setTimeout(finish, LEAVE_ANIMATION_FALLBACK_MS);
    card.addEventListener('animationend', onAnimationEnd);
    card.classList.add('note-card--leaving');
  });
}

async function confirmDeleteNote(noteId) {
  if (!noteId || pendingDeleteIds.has(noteId)) {
    return;
  }
  pendingDeleteIds.add(noteId);

  closeModal();
  const card = findCardElement(noteId);

  try {
    await waitForCardLeave(card);
    notes = deleteNoteRecord(notes, noteId);
    pendingDeleteIds.delete(noteId);
    renderNotes();
    try {
      await persistNotes();
    } catch (error) {
      console.error('Failed to persist note deletion:', error);
      showErrorBanner('Could not save note deletion to storage.');
    }
  } finally {
    pendingDeleteIds.delete(noteId);
  }
}

function handleExport() {
  const payload = JSON.stringify(notes, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'docket-notes-backup.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

async function handleImportFile(event) {
  const input = event.currentTarget;
  const file = input?.files?.[0];
  if (!file) {
    return;
  }

  hideErrorBanner();

  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const imported = validateImportedNotes(parsed);

    const byId = new Map(notes.map((note) => [note.id, note]));
    for (const note of imported) {
      byId.set(note.id, note);
    }

    notes = sortNotes(Array.from(byId.values()));
    renderNotes();
    await persistNotes();
  } catch (error) {
    console.error('Failed to import Docket Notes backup:', error);
    const message = error instanceof SyntaxError
      ? 'Invalid JSON file: please select a valid Docket Notes backup.'
      : 'Invalid backup file: expected a JSON array of notes with non-empty content.';
    showErrorBanner(message);
  } finally {
    input.value = '';
  }
}

async function resolveChangedNotes(change, areaName) {
  if (Array.isArray(change?.newValue)) {
    try {
      return validateImportedNotes(change.newValue);
    } catch {
      // Fall back to loading from the storage provider when newValue is malformed.
    }
  }

  const provider = syncQuotaFallback || areaName === 'local'
    ? { local: globalThis.chrome?.storage?.local }
    : undefined;
  return loadNotes(provider);
}

function bindEvents() {
  btnAdd.addEventListener('click', (event) => {
    event.stopPropagation();
    const willOpen = !quickColors.classList.contains('is-open');
    setQuickColorsOpen(willOpen);
  });

  quickColors.addEventListener('click', (event) => {
    const dot = event.target instanceof Element ? event.target.closest('[data-color]') : null;
    if (!dot) {
      return;
    }
    const color = resolveColor(dot.dataset.color);
    setQuickColorsOpen(false);
    openCreateModal(color);
  });

  document.addEventListener('click', (event) => {
    if (!quickColors.classList.contains('is-open')) {
      return;
    }
    const target = event.target;
    if (target instanceof Node && (quickColors.contains(target) || btnAdd.contains(target))) {
      return;
    }
    setQuickColorsOpen(false);
  });

  searchInput.addEventListener('input', renderNotes);
  searchInput.addEventListener('search', renderNotes);

  btnExpand?.addEventListener('click', () => {
    if (globalThis.chrome?.tabs?.create && globalThis.chrome?.runtime?.getURL) {
      globalThis.chrome.tabs.create({
        url: globalThis.chrome.runtime.getURL('app/notes.html?mode=full'),
      });
    }
  });

  btnExport?.addEventListener('click', handleExport);

  btnImport?.addEventListener('click', () => {
    fileImport.value = '';
    fileImport.click();
  });

  fileImport?.addEventListener('change', (event) => {
    void handleImportFile(event);
  });

  modalColors.addEventListener('click', (event) => {
    const dot = event.target instanceof Element ? event.target.closest('[data-color]') : null;
    if (!dot) {
      return;
    }
    applyModalColor(dot.dataset.color);
  });

  btnModalPin.addEventListener('click', () => {
    applyModalPin(!modalState.pinned);
  });

  btnModalDelete.addEventListener('click', () => {
    if (modalState.mode !== 'edit' || !modalState.noteId) {
      return;
    }
    if (!modalState.deleteArmed) {
      armModalDeleteButton();
      return;
    }
    void confirmDeleteNote(modalState.noteId);
  });

  btnModalCancel.addEventListener('click', closeModal);
  btnModalSave.addEventListener('click', () => {
    void handleModalSave();
  });

  noteModal.addEventListener('click', (event) => {
    if (event.target === noteModal) {
      closeModal();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (modalState.isOpen) {
        event.preventDefault();
        closeModal();
      } else if (quickColors.classList.contains('is-open')) {
        event.preventDefault();
        setQuickColorsOpen(false);
      }
      return;
    }

    if (modalState.isOpen && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void handleModalSave();
    }
  });

  window.addEventListener('resize', updateExpandButtonVisibility);
  btnDismissError?.addEventListener('click', hideErrorBanner);

  if (globalThis.chrome?.storage?.onChanged?.addListener) {
    globalThis.chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === 'local' && Object.hasOwn(changes, SYNC_META_KEY) && activeSaves === 0) {
        const meta = changes[SYNC_META_KEY]?.newValue;
        syncQuotaFallback = Boolean(meta?.pendingSync && meta?.reason === 'quota');
        applySyncBannerState();
      }

      if (!Object.hasOwn(changes, STORAGE_KEY) || activeSaves > 0) {
        return;
      }
      if (syncQuotaFallback && areaName === 'sync') {
        return;
      }

      const change = changes[STORAGE_KEY];
      void (async () => {
        const reloaded = await resolveChangedNotes(change, areaName);
        if (JSON.stringify(reloaded) === JSON.stringify(notes)) {
          return;
        }
        notes = reloaded;
        renderNotes();
      })();
    });
  }
}

async function init() {
  updateExpandButtonVisibility();
  bindEvents();
  const [syncMeta, loadedNotes] = await Promise.all([loadSyncMeta(), loadNotes()]);
  syncQuotaFallback = Boolean(syncMeta.pendingSync && syncMeta.reason === 'quota');
  applySyncBannerState();
  notes = loadedNotes;
  renderNotes();
}

void init();
