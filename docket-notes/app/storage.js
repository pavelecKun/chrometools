export const STORAGE_KEY = 'docket_notes';
export const SYNC_META_KEY = 'docket_notes_sync_meta';

export const PALETTE = Object.freeze({
  amber: '#FFD571',
  coral: '#FF9E7D',
  lime: '#E2EE85',
  lavender: '#B99AFF',
  cyan: '#14D2FF',
});

const DEFAULT_COLOR = 'amber';
const QUOTA_ERROR_PATTERN = /quota|QUOTA_BYTES|MAX_ITEMS|MAX_WRITE_OPERATIONS/i;

function isValidColor(color) {
  return typeof color === 'string' && Object.hasOwn(PALETTE, color);
}

function assertValidColor(color) {
  if (!isValidColor(color)) {
    throw new Error(`Invalid note color: ${String(color)}`);
  }
}

function normalizeContent(content) {
  if (typeof content !== 'string') {
    throw new Error('Note content must be a string');
  }
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    throw new Error('Note content cannot be empty');
  }
  return trimmed;
}

function resolveTimestamp(now) {
  if (now === undefined) {
    return Date.now();
  }
  if (typeof now !== 'number' || !Number.isFinite(now)) {
    throw new Error('Timestamp must be a finite number');
  }
  return now;
}

function generateId() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function resolveStorageProvider(storageAreaProvider) {
  return storageAreaProvider ?? globalThis.chrome?.storage ?? null;
}

function isQuotaError(error) {
  if (!error) {
    return false;
  }
  if (error.name === 'QuotaExceededError' || error.code === 'QUOTA_EXCEEDED') {
    return true;
  }
  return typeof error.message === 'string' && QUOTA_ERROR_PATTERN.test(error.message);
}

function sanitizeNotesForPersistence(notes) {
  if (!Array.isArray(notes)) {
    throw new TypeError('Notes must be an array');
  }
  const sanitized = [];
  for (const item of notes) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    if (typeof item.content !== 'string') {
      continue;
    }
    const content = item.content.trim();
    if (content.length === 0) {
      continue;
    }
    sanitized.push({
      ...item,
      content,
      color: isValidColor(item.color) ? item.color : DEFAULT_COLOR,
      pinned: Boolean(item.pinned),
    });
  }
  return sanitized;
}

async function readFromArea(area) {
  if (!area || typeof area.get !== 'function') {
    return null;
  }
  const result = await area.get(STORAGE_KEY);
  const raw = result?.[STORAGE_KEY];
  return Array.isArray(raw) ? raw : null;
}

async function writeSyncMeta(area, meta) {
  if (!area || typeof area.set !== 'function') {
    return;
  }
  try {
    await area.set({ [SYNC_META_KEY]: meta });
  } catch {
    // Ignore local metadata write errors.
  }
}

/**
 * Loads local sync metadata indicating whether a previous sync write fell back to local.
 * @param {{ local?: { get: Function } }} [storageAreaProvider]
 * @returns {Promise<{ pendingSync: boolean, reason: string | null }>}
 */
export async function loadSyncMeta(storageAreaProvider) {
  const provider = resolveStorageProvider(storageAreaProvider);
  const area = provider?.local;
  if (!area || typeof area.get !== 'function') {
    return { pendingSync: false, reason: null };
  }
  try {
    const result = await area.get(SYNC_META_KEY);
    const meta = result?.[SYNC_META_KEY];
    if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
      return {
        pendingSync: Boolean(meta.pendingSync),
        reason: typeof meta.reason === 'string' ? meta.reason : null,
      };
    }
  } catch {
    // Fall back to default sync metadata when local read fails.
  }
  return { pendingSync: false, reason: null };
}

/**
 * Sorts notes with pinned notes first, then by updatedAt descending.
 * @param {Array<object>} notes
 * @returns {Array<object>}
 */
export function sortNotes(notes) {
  if (!Array.isArray(notes)) {
    throw new TypeError('Notes must be an array');
  }
  return [...notes].sort((a, b) => {
    const pinDiff = Number(Boolean(b?.pinned)) - Number(Boolean(a?.pinned));
    if (pinDiff !== 0) {
      return pinDiff;
    }
    const updatedDiff = (b?.updatedAt ?? 0) - (a?.updatedAt ?? 0);
    if (updatedDiff !== 0) {
      return updatedDiff;
    }
    return (b?.createdAt ?? 0) - (a?.createdAt ?? 0);
  });
}

/**
 * Creates a new validated note record.
 * @param {{ content: string, color?: string, pinned?: boolean }} input
 * @param {number} [now]
 * @returns {object}
 */
export function createNoteRecord({ content, color = DEFAULT_COLOR, pinned = false }, now) {
  const normalizedContent = normalizeContent(content);
  assertValidColor(color);
  const timestamp = resolveTimestamp(now);

  return {
    id: generateId(),
    content: normalizedContent,
    color,
    pinned: Boolean(pinned),
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

/**
 * Updates an existing note immutably and rejects empty content or invalid color.
 * @param {Array<object>} notes
 * @param {string} id
 * @param {{ content?: string, color?: string, pinned?: boolean }} patch
 * @param {number} [now]
 * @returns {Array<object>}
 */
export function updateNoteRecord(notes, id, patch, now) {
  if (!Array.isArray(notes)) {
    throw new TypeError('Notes must be an array');
  }
  if (!patch || typeof patch !== 'object') {
    throw new TypeError('Patch must be an object');
  }

  const nextFields = {};
  if (patch.content !== undefined) {
    nextFields.content = normalizeContent(patch.content);
  }
  if (patch.color !== undefined) {
    assertValidColor(patch.color);
    nextFields.color = patch.color;
  }
  if (patch.pinned !== undefined) {
    nextFields.pinned = Boolean(patch.pinned);
  }

  const timestamp = resolveTimestamp(now);
  return notes.map((note) => {
    if (note.id !== id) {
      return note;
    }
    return {
      ...note,
      ...nextFields,
      updatedAt: timestamp,
    };
  });
}

/**
 * Removes a note by id immutably.
 * @param {Array<object>} notes
 * @param {string} id
 * @returns {Array<object>}
 */
export function deleteNoteRecord(notes, id) {
  if (!Array.isArray(notes)) {
    throw new TypeError('Notes must be an array');
  }
  return notes.filter((note) => note.id !== id);
}

/**
 * Validates and normalizes imported notes, normalizing unknown colors to 'amber'.
 * Throws when input is not an array or any item has invalid structure or empty content.
 * @param {unknown} raw
 * @returns {Array<object>}
 */
export function validateImportedNotes(raw) {
  if (!Array.isArray(raw)) {
    throw new Error('Imported notes must be an array');
  }

  const fallbackNow = Date.now();
  const normalized = raw.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Imported note at index ${index} must be an object`);
    }
    const content = normalizeContent(item.content);
    const id = typeof item.id === 'string' && item.id.trim().length > 0
      ? item.id.trim()
      : generateId();
    const color = isValidColor(item.color) ? item.color : DEFAULT_COLOR;
    const createdAt = typeof item.createdAt === 'number' && Number.isFinite(item.createdAt)
      ? item.createdAt
      : fallbackNow;
    const updatedAt = typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt)
      ? item.updatedAt
      : createdAt;

    return {
      id,
      content,
      color,
      pinned: Boolean(item.pinned),
      createdAt,
      updatedAt,
    };
  });

  return sortNotes(normalized);
}

/**
 * Loads notes from sync storage first, falling back to local storage when sync is empty or unavailable.
 * @param {{ sync?: { get: Function }, local?: { get: Function } }} [storageAreaProvider]
 * @returns {Promise<Array<object>>}
 */
export async function loadNotes(storageAreaProvider) {
  const provider = resolveStorageProvider(storageAreaProvider);
  if (!provider) {
    return [];
  }

  const meta = await loadSyncMeta(provider);
  if (meta.pendingSync) {
    try {
      const localNotes = await readFromArea(provider.local);
      if (localNotes !== null) {
        return sortNotes(sanitizeNotesForPersistence(localNotes));
      }
    } catch {
      // Fall back below if local storage read fails.
    }
  }

  try {
    const syncNotes = await readFromArea(provider.sync);
    if (syncNotes && syncNotes.length > 0) {
      return sortNotes(sanitizeNotesForPersistence(syncNotes));
    }
  } catch {
    // Fall back to local storage when sync fails.
  }

  try {
    const localNotes = await readFromArea(provider.local);
    if (localNotes && localNotes.length > 0) {
      return sortNotes(sanitizeNotesForPersistence(localNotes));
    }
  } catch {
    // Return empty array when local storage fails.
  }

  return [];
}

/**
 * Saves notes to local storage and attempts to replicate to sync storage.
 * Falls back to local only when sync fails due to quota limits.
 * @param {Array<object>} notes
 * @param {{ sync?: { set: Function }, local?: { set: Function } }} [storageAreaProvider]
 * @returns {Promise<{ synced: boolean, reason?: string }>}
 */
export async function saveNotes(notes, storageAreaProvider) {
  const cleanNotes = sanitizeNotesForPersistence(notes);
  const provider = resolveStorageProvider(storageAreaProvider);
  if (!provider) {
    return { synced: false, reason: 'unavailable' };
  }

  if (provider.local && typeof provider.local.set === 'function') {
    try {
      await provider.local.set({ [STORAGE_KEY]: cleanNotes });
    } catch {
      // Continue to sync write even if local storage write fails.
    }
  }

  if (!provider.sync || typeof provider.sync.set !== 'function') {
    await writeSyncMeta(provider.local, { pendingSync: true, reason: 'unavailable' });
    return { synced: false, reason: 'unavailable' };
  }

  try {
    await provider.sync.set({ [STORAGE_KEY]: cleanNotes });
    await writeSyncMeta(provider.local, { pendingSync: false, reason: null });
    return { synced: true };
  } catch (error) {
    const reason = isQuotaError(error) ? 'quota' : 'error';
    await writeSyncMeta(provider.local, { pendingSync: true, reason });
    return { synced: false, reason };
  }
}
