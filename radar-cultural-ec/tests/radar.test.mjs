import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  filterGenericItems,
  filterOpportunities,
  getDeadlineStatus,
} from '../app/filters.js';
import {
  FAVORITES_STORAGE_KEY,
  FEED_STORAGE_KEY,
  loadFavorites,
  loadFeed,
  submitSuggestion,
  syncFromServer,
  toggleFavorite,
  validateFeedPayload,
} from '../app/storage.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedPath = path.resolve(__dirname, '../data/seed-feed.json');

function createMockChrome(initialLocal = {}, initialSync = {}) {
  const localStore = { ...initialLocal };
  const syncStore = { ...initialSync };
  const makeArea = (store) => ({
    async get(key) {
      if (typeof key === 'string') {
        return key in store ? { [key]: structuredClone(store[key]) } : {};
      }
      return structuredClone(store);
    },
    async set(obj) {
      Object.assign(store, structuredClone(obj));
    },
  });

  return {
    storage: {
      local: makeArea(localStore),
      sync: makeArea(syncStore),
    },
    _localStore: localStore,
    _syncStore: syncStore,
  };
}

test('seed-feed.json passes validateFeedPayload and has all 4 sections populated', async () => {
  const raw = JSON.parse(await fs.readFile(seedPath, 'utf8'));
  const validated = validateFeedPayload(raw);
  assert.ok(validated.oportunidades.length >= 5);
  assert.ok(validated.agenda.length >= 3);
  assert.ok(validated.noticias.length >= 3);
  assert.ok(validated.servicios.length >= 3);
});

test('getDeadlineStatus computes urgent, soon, open, and closed accurately', () => {
  const now = new Date(2026, 11, 18); // 2026-12-18
  assert.equal(getDeadlineStatus('2026-12-18', now).status, 'urgent');
  assert.equal(getDeadlineStatus('2026-12-23', now).status, 'urgent');
  assert.equal(getDeadlineStatus('2027-01-02', now).status, 'soon');
  assert.equal(getDeadlineStatus('2027-02-15', now).status, 'open');
  assert.equal(getDeadlineStatus('2026-12-10', now).status, 'closed');
});

test('filterOpportunities filters by discipline, type, city, search query and sorts favorites first', async () => {
  const raw = JSON.parse(await fs.readFile(seedPath, 'utf8'));
  const now = new Date(2026, 11, 18);

  const musicOpps = filterOpportunities(
    raw.oportunidades,
    { discipline: 'musica' },
    now
  );
  assert.ok(musicOpps.length >= 3);
  assert.ok(musicOpps.every((o) => o.disciplinas.includes('musica') || o.disciplinas.includes('general')));

  const doctorates = filterOpportunities(
    raw.oportunidades,
    { type: 'doctorado' },
    now
  );
  assert.equal(doctorates.length, 1);
  assert.equal(doctorates[0].id, 'beca-doctorado-artes-daad');

  const favSorted = filterOpportunities(
    raw.oportunidades,
    { favorites: ['iberescena-coproduccion-2027'] },
    now
  );
  assert.equal(favSorted[0].id, 'iberescena-coproduccion-2027');
});

test('filterGenericItems filters agenda by city and search query', async () => {
  const raw = JSON.parse(await fs.readFile(seedPath, 'utf8'));
  const quitoEvents = filterGenericItems(raw.agenda, { city: 'Quito' });
  assert.ok(quitoEvents.length >= 1);
  assert.ok(quitoEvents.every((e) => e.ciudad.includes('Quito')));

  const mz14 = filterGenericItems(raw.agenda, { query: 'MZ14' });
  assert.ok(mz14.length >= 1);
});

test('toggleFavorite persists to sync and local storage', async () => {
  const mockChrome = createMockChrome();
  const res1 = await toggleFavorite('ifci-fomento-musical-2027', mockChrome);
  assert.deepEqual(res1.favorites, ['ifci-fomento-musical-2027']);
  assert.equal(res1.isFavorite, true);

  const loaded = await loadFavorites(mockChrome);
  assert.deepEqual(loaded, ['ifci-fomento-musical-2027']);

  const res2 = await toggleFavorite('ifci-fomento-musical-2027', mockChrome);
  assert.deepEqual(res2.favorites, []);
  assert.equal(res2.isFavorite, false);
});

test('syncFromServer updates local feed when remote server responds with valid JSON', async () => {
  const seed = JSON.parse(await fs.readFile(seedPath, 'utf8'));
  const mockChrome = createMockChrome({ [FEED_STORAGE_KEY]: seed });

  const remotePayload = {
    ...seed,
    version: 9999999999,
    noticias: [
      {
        id: 'remote-news-1',
        titulo: 'Nueva convocatoria remota desde Musicantes',
        fuente: 'Musicantes',
        disciplinas: ['musica'],
        ciudad: 'Nacional',
        fecha: '2026-12-18',
        resumen: 'Prueba de sincronización',
        url_oficial: 'https://musicantes.ec/',
      },
    ],
  };

  const mockFetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return remotePayload;
    },
  });

  const result = await syncFromServer({
    force: true,
    chromeApi: mockChrome,
    fetchImpl: mockFetch,
    now: 1734567890000,
  });

  assert.equal(result.updated, true);
  assert.equal(result.reason, 'synced');
  assert.equal(result.feed.version, 9999999999);

  const cached = await loadFeed({ chromeApi: mockChrome });
  assert.equal(cached.noticias[0].id, 'remote-news-1');
});

test('submitSuggestion validates input locally and posts JSON to Musicantes endpoint', async () => {
  const mockChrome = createMockChrome();

  await assert.rejects(() =>
    submitSuggestion({ detalle: 'corto' }, { chromeApi: mockChrome })
  );
  await assert.rejects(() =>
    submitSuggestion(
      { detalle: 'Mensaje suficientemente largo', url_oficial: 'javascript:alert(1)' },
      { chromeApi: mockChrome }
    )
  );

  let capturedBody = null;
  const mockFetch = async (_url, opts) => {
    capturedBody = JSON.parse(opts.body);
    return {
      ok: true,
      status: 200,
      async json() {
        return { ok: true, message: 'Enviado' };
      },
    };
  };

  const res = await submitSuggestion(
    {
      tipo: 'evento',
      ciudad: 'Quito',
      url_oficial: 'https://fosje.org/',
      detalle: 'Concierto juvenil este viernes a las 19h00.',
    },
    { chromeApi: mockChrome, fetchImpl: mockFetch }
  );

  assert.equal(res.ok, true);
  assert.equal(capturedBody.tipo, 'evento');
  assert.equal(capturedBody.ciudad, 'Quito');
});

test('i18n translates UI keys cleanly between ES, EN and KI', async () => {
  const { t, DISCIPLINE_LABELS_EN, DISCIPLINE_LABELS_KI } = await import('../app/i18n.js');
  const { normalizeSouthernQuechuaToKichwaEC, applyEcuadorianKichwaGlossary } = await import(
    '../app/kichwa-translator.js'
  );
  assert.equal(t('tabHome', 'es'), 'Inicio');
  assert.equal(t('tabHome', 'en'), 'Home');
  assert.equal(t('tabHome', 'ki'), 'Kallari');
  assert.equal(t('tabAgenda', 'en'), 'Agenda & Events');
  assert.equal(DISCIPLINE_LABELS_EN.musica, 'Music');
  assert.equal(DISCIPLINE_LABELS_KI.musica, 'Taki');
  assert.equal(normalizeSouthernQuechuaToKichwaEC("llapa sumaq qillqa musuq"), "tukuy sumak killka mushuk");
  assert.match(applyEcuadorianKichwaGlossary("Orquesta Sinfónica en concierto"), /Hatun Taki Tantanakuy/);
});
