import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_KEY,
  SYNC_META_KEY,
  PALETTE,
  sortNotes,
  loadNotes,
  loadSyncMeta,
  saveNotes,
  createNoteRecord,
  updateNoteRecord,
  deleteNoteRecord,
  validateImportedNotes,
} from '../app/storage.js';

function createMockStorageArea(initialData = {}, options = {}) {
  const store = { ...initialData };
  return {
    store,
    async get(key) {
      if (options.getError) {
        throw options.getError;
      }
      if (typeof key === 'string') {
        return key in store ? { [key]: structuredClone(store[key]) } : {};
      }
      return structuredClone(store);
    },
    async set(items) {
      if (options.setError) {
        throw options.setError;
      }
      Object.assign(store, structuredClone(items));
    },
  };
}

test('constants expose expected STORAGE_KEY and PALETTE hex values', () => {
  assert.equal(STORAGE_KEY, 'docket_notes');
  assert.equal(SYNC_META_KEY, 'docket_notes_sync_meta');
  assert.deepEqual(PALETTE, {
    amber: '#FFD571',
    coral: '#FF9E7D',
    lime: '#E2EE85',
    lavender: '#B99AFF',
    cyan: '#14D2FF',
  });
});

test('createNoteRecord trims content, validates color, sets timestamps, and rejects whitespace-only content', () => {
  const now = 1700000000000;
  const note = createNoteRecord(
    { content: '  Buy milk and eggs  ', color: 'cyan', pinned: true },
    now
  );

  assert.equal(typeof note.id, 'string');
  assert.ok(note.id.length > 0);
  assert.equal(note.content, 'Buy milk and eggs');
  assert.equal(note.color, 'cyan');
  assert.equal(note.pinned, true);
  assert.equal(note.createdAt, now);
  assert.equal(note.updatedAt, now);

  const defaultNote = createNoteRecord({ content: 'Hello' }, now);
  assert.equal(defaultNote.color, 'amber');
  assert.equal(defaultNote.pinned, false);

  assert.throws(() => createNoteRecord({ content: '   \n\t  ', color: 'amber' }, now));
  assert.throws(() => createNoteRecord({ content: '', color: 'amber' }, now));
  assert.throws(() => createNoteRecord({ content: 'Valid', color: 'magenta' }, now));
});

test('sortNotes puts pinned notes first, then newest updatedAt descending without mutating input', () => {
  const input = [
    { id: '1', content: 'old unpinned', color: 'amber', pinned: false, createdAt: 1, updatedAt: 100 },
    { id: '2', content: 'old pinned', color: 'lime', pinned: true, createdAt: 2, updatedAt: 50 },
    { id: '3', content: 'new unpinned', color: 'coral', pinned: false, createdAt: 3, updatedAt: 300 },
    { id: '4', content: 'new pinned', color: 'cyan', pinned: true, createdAt: 4, updatedAt: 200 },
  ];
  const snapshot = structuredClone(input);

  const sorted = sortNotes(input);

  assert.deepEqual(input, snapshot);
  assert.notEqual(sorted, input);
  assert.deepEqual(
    sorted.map((n) => n.id),
    ['4', '2', '3', '1']
  );
});

test('saveNotes writes to both local and sync and returns { synced: true }', async () => {
  const local = createMockStorageArea();
  const sync = createMockStorageArea();
  const notes = [createNoteRecord({ content: 'Test note', color: 'lime', pinned: false }, 1000)];

  const result = await saveNotes(notes, { local, sync });

  assert.deepEqual(result, { synced: true });
  assert.deepEqual(local.store[STORAGE_KEY], notes);
  assert.deepEqual(sync.store[STORAGE_KEY], notes);
});

test('saveNotes does not persist whitespace-only notes if passed directly', async () => {
  const local = createMockStorageArea();
  const sync = createMockStorageArea();
  const valid = createNoteRecord({ content: 'Keep me', color: 'amber', pinned: false }, 1000);
  const blank = { id: 'blank', content: '   \n ', color: 'amber', pinned: false, createdAt: 1000, updatedAt: 1000 };

  const result = await saveNotes([valid, blank], { local, sync });

  assert.deepEqual(result, { synced: true });
  assert.deepEqual(local.store[STORAGE_KEY], [valid]);
  assert.deepEqual(sync.store[STORAGE_KEY], [valid]);
});

test('saveNotes falls back to local when sync.set throws a quota error', async () => {
  const local = createMockStorageArea();
  const sync = createMockStorageArea(
    {},
    { setError: new Error('QUOTA_BYTES_PER_ITEM quota exceeded') }
  );
  const notes = [createNoteRecord({ content: 'Large note payload', color: 'lavender', pinned: true }, 2000)];

  const result = await saveNotes(notes, { local, sync });

  assert.deepEqual(result, { synced: false, reason: 'quota' });
  assert.deepEqual(local.store[STORAGE_KEY], notes);
  assert.equal(sync.store[STORAGE_KEY], undefined);
});

test('loadNotes reads from sync when non-empty and falls back to local when sync is empty', async () => {
  const syncNotes = [createNoteRecord({ content: 'From sync', color: 'cyan', pinned: false }, 500)];
  const localNotes = [createNoteRecord({ content: 'From local', color: 'coral', pinned: true }, 400)];

  const fromSync = await loadNotes({
    sync: createMockStorageArea({ [STORAGE_KEY]: syncNotes }),
    local: createMockStorageArea({ [STORAGE_KEY]: localNotes }),
  });
  assert.deepEqual(fromSync, syncNotes);

  const fallbackMissing = await loadNotes({
    sync: createMockStorageArea({}),
    local: createMockStorageArea({ [STORAGE_KEY]: localNotes }),
  });
  assert.deepEqual(fallbackMissing, localNotes);

  const fallbackEmptyArray = await loadNotes({
    sync: createMockStorageArea({ [STORAGE_KEY]: [] }),
    local: createMockStorageArea({ [STORAGE_KEY]: localNotes }),
  });
  assert.deepEqual(fallbackEmptyArray, localNotes);

  const fallbackOnSyncError = await loadNotes({
    sync: createMockStorageArea({}, { getError: new Error('sync unavailable') }),
    local: createMockStorageArea({ [STORAGE_KEY]: localNotes }),
  });
  assert.deepEqual(fallbackOnSyncError, localNotes);

  const emptyBoth = await loadNotes({
    sync: createMockStorageArea({}),
    local: createMockStorageArea({}),
  });
  assert.deepEqual(emptyBoth, []);
});

test('updateNoteRecord and deleteNoteRecord update/delete immutably and reject empty content on update', () => {
  const original = [
    createNoteRecord({ content: 'First', color: 'amber', pinned: false }, 100),
    createNoteRecord({ content: 'Second', color: 'coral', pinned: true }, 200),
  ];
  const snapshot = structuredClone(original);

  const updated = updateNoteRecord(
    original,
    original[0].id,
    { content: '  Updated First  ', color: 'lavender', pinned: true },
    500
  );

  assert.deepEqual(original, snapshot);
  assert.equal(updated[0].content, 'Updated First');
  assert.equal(updated[0].color, 'lavender');
  assert.equal(updated[0].pinned, true);
  assert.equal(updated[0].createdAt, 100);
  assert.equal(updated[0].updatedAt, 500);
  assert.deepEqual(updated[1], original[1]);

  assert.throws(() => updateNoteRecord(original, original[0].id, { content: '   ' }, 600));
  assert.throws(() => updateNoteRecord(original, original[0].id, { color: 'invalid' }, 600));

  const afterDelete = deleteNoteRecord(updated, original[1].id);
  assert.equal(updated.length, 2);
  assert.equal(afterDelete.length, 1);
  assert.equal(afterDelete[0].id, original[0].id);
});

test('validateImportedNotes normalizes unknown colors to amber and throws on non-array or empty-content items', () => {
  const imported = validateImportedNotes([
    { id: 'a', content: '  Note A  ', color: 'unknown-color', pinned: false, createdAt: 10, updatedAt: 20 },
    { content: 'Note B', color: 'lime', pinned: true },
  ]);

  assert.equal(imported.length, 2);
  assert.equal(imported[0].content, 'Note B');
  assert.equal(imported[0].color, 'lime');
  assert.equal(imported[0].pinned, true);
  assert.equal(typeof imported[0].id, 'string');
  assert.ok(imported[0].id.length > 0);

  assert.equal(imported[1].id, 'a');
  assert.equal(imported[1].content, 'Note A');
  assert.equal(imported[1].color, 'amber');
  assert.equal(imported[1].pinned, false);
  assert.equal(imported[1].createdAt, 10);
  assert.equal(imported[1].updatedAt, 20);

  assert.throws(() => validateImportedNotes(null));
  assert.throws(() => validateImportedNotes({ notes: [] }));
  assert.throws(() => validateImportedNotes(['not-an-object']));
  assert.throws(() => validateImportedNotes([{ content: '   ', color: 'amber' }]));
  assert.throws(() => validateImportedNotes([{ content: 123, color: 'amber' }]));
});

test('loadNotes prefers newer local notes (including empty array) over stale sync snapshot after quota fallback', async () => {
  const olderSyncNote = createNoteRecord({ content: 'Older sync note', color: 'amber', pinned: false }, 1000);
  const newerLocalNote = createNoteRecord({ content: 'Newer local note', color: 'cyan', pinned: true }, 2000);

  const local = createMockStorageArea();
  const sync = createMockStorageArea(
    { [STORAGE_KEY]: [olderSyncNote] },
    { setError: new Error('QUOTA_BYTES quota exceeded') }
  );

  const saveResult = await saveNotes([newerLocalNote], { local, sync });
  assert.deepEqual(saveResult, { synced: false, reason: 'quota' });

  const meta = await loadSyncMeta({ local, sync });
  assert.deepEqual(meta, { pendingSync: true, reason: 'quota' });

  const loaded = await loadNotes({ local, sync });
  assert.deepEqual(loaded, [newerLocalNote]);

  // Deleting all notes while still in quota fallback must return [] instead of stale sync snapshot.
  const deleteAllResult = await saveNotes([], { local, sync });
  assert.deepEqual(deleteAllResult, { synced: false, reason: 'quota' });
  const loadedAfterDeleteAll = await loadNotes({ local, sync });
  assert.deepEqual(loadedAfterDeleteAll, []);
});

test('subsequent successful saveNotes clears pendingSync metadata', async () => {
  const local = createMockStorageArea();
  let shouldFailSync = true;
  const syncStore = {};
  const sync = {
    async get(key) {
      return key in syncStore ? { [key]: structuredClone(syncStore[key]) } : {};
    },
    async set(items) {
      if (shouldFailSync) {
        throw new Error('QUOTA_BYTES quota exceeded');
      }
      Object.assign(syncStore, structuredClone(items));
    },
  };

  const note = createNoteRecord({ content: 'Recovered note', color: 'lime', pinned: false }, 3000);
  await saveNotes([note], { local, sync });
  assert.deepEqual(await loadSyncMeta({ local, sync }), { pendingSync: true, reason: 'quota' });

  shouldFailSync = false;
  const retryResult = await saveNotes([note], { local, sync });
  assert.deepEqual(retryResult, { synced: true });
  assert.deepEqual(await loadSyncMeta({ local, sync }), { pendingSync: false, reason: null });
  assert.deepEqual(syncStore[STORAGE_KEY], [note]);
});

test('loadNotes handles local.get throwing without rejecting unhandled', async () => {
  const local = createMockStorageArea({}, { getError: new Error('local storage corrupted') });
  const sync = createMockStorageArea({});

  const loaded = await loadNotes({ local, sync });
  assert.deepEqual(loaded, []);

  const meta = await loadSyncMeta({ local, sync });
  assert.deepEqual(meta, { pendingSync: false, reason: null });
});
