import { getDeadlineStatus } from './filters.js';

export const FEED_STORAGE_KEY = 'radar_cultural_feed';
export const FAVORITES_STORAGE_KEY = 'radar_cultural_favorites';
export const SETTINGS_STORAGE_KEY = 'radar_cultural_settings';

export const DEFAULT_SERVER_URL =
  'https://pavelecKun.github.io/chrometools/radar-cultural-ec/data/feed.json';
export const DEFAULT_SUGGESTION_URL =
  'https://apps.musicantesec.com/radar-cultural/sugerencia.php';
export const SYNC_STALE_MS = 60 * 60 * 1000;

export const DEFAULT_SETTINGS = {
  theme: 'light',
  openMode: 'fullscreen',
  layoutMode: 'bento',
  fontScale: 'normal',
  accentColor: 'indigo',
  pixelSnow: true,
  language: 'es',
  serverUrl: DEFAULT_SERVER_URL,
  suggestionUrl: DEFAULT_SUGGESTION_URL,
  lastSyncAt: 0,
  lastSyncStatus: 'seed',
};

function getChromeApi(overrideChrome) {
  if (overrideChrome) return overrideChrome;
  return typeof globalThis !== 'undefined' ? globalThis.chrome : undefined;
}

export async function loadSeedFeed(fetchImpl = globalThis.fetch) {
  const url =
    typeof globalThis !== 'undefined' && globalThis.chrome?.runtime?.getURL
      ? globalThis.chrome.runtime.getURL('data/seed-feed.json')
      : new URL('../data/seed-feed.json', import.meta.url).href;

  const response = await fetchImpl(url);
  if (!response.ok) {
    throw new Error(`No se pudo cargar el catálogo inicial (${response.status})`);
  }
  return response.json();
}

export function validateFeedPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('El feed debe ser un objeto JSON válido.');
  }
  const sections = ['oportunidades', 'agenda', 'noticias', 'servicios'];
  for (const key of sections) {
    if (!Array.isArray(payload[key])) {
      throw new Error(`Falta la sección "${key}" o no es un arreglo.`);
    }
  }
  return {
    version: Number(payload.version) || Date.now(),
    updatedAt: payload.updatedAt || new Date().toISOString(),
    source: payload.source || 'Musicantes Radar Cultural',
    oportunidades: payload.oportunidades,
    agenda: payload.agenda,
    noticias: payload.noticias,
    servicios: payload.servicios,
  };
}

export async function loadSettings(chromeApi = getChromeApi()) {
  const local = chromeApi?.storage?.local;
  if (!local) return { ...DEFAULT_SETTINGS };
  try {
    const data = await local.get(SETTINGS_STORAGE_KEY);
    return { ...DEFAULT_SETTINGS, ...(data?.[SETTINGS_STORAGE_KEY] || {}) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(partial, chromeApi = getChromeApi()) {
  const current = await loadSettings(chromeApi);
  const next = { ...current, ...partial };
  const local = chromeApi?.storage?.local;
  if (local) {
    await local.set({ [SETTINGS_STORAGE_KEY]: next });
  }
  return next;
}

export async function loadFeed({ chromeApi = getChromeApi(), fetchImpl = globalThis.fetch } = {}) {
  const local = chromeApi?.storage?.local;
  let cached = null;
  if (local) {
    try {
      const data = await local.get(FEED_STORAGE_KEY);
      if (data?.[FEED_STORAGE_KEY]) {
        cached = validateFeedPayload(data[FEED_STORAGE_KEY]);
      }
    } catch {
      cached = null;
    }
  }

  let seed = null;
  try {
    seed = validateFeedPayload(await loadSeedFeed(fetchImpl));
  } catch {
    if (cached) return cached;
    throw new Error('No se pudo cargar el catálogo cultural.');
  }

  if (cached && cached.version >= seed.version) {
    return cached;
  }

  if (local) {
    await local.set({ [FEED_STORAGE_KEY]: seed }).catch(() => {});
  }
  return seed;
}

export async function syncFromServer({
  force = false,
  chromeApi = getChromeApi(),
  fetchImpl = globalThis.fetch,
  now = Date.now(),
} = {}) {
  const settings = await loadSettings(chromeApi);
  if (!force && settings.lastSyncAt && now - settings.lastSyncAt < SYNC_STALE_MS) {
    return { updated: false, reason: 'fresh', feed: await loadFeed({ chromeApi, fetchImpl }) };
  }

  const serverUrl = (settings.serverUrl || DEFAULT_SERVER_URL).trim();
  if (!serverUrl) {
    return { updated: false, reason: 'no-url', feed: await loadFeed({ chromeApi, fetchImpl }) };
  }

  try {
    const response = await fetchImpl(serverUrl, {
      cache: 'no-cache',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const raw = await response.json();
    const feed = validateFeedPayload(raw);

    const local = chromeApi?.storage?.local;
    if (local) {
      await local.set({ [FEED_STORAGE_KEY]: feed });
    }
    await saveSettings(
      { lastSyncAt: now, lastSyncStatus: 'ok' },
      chromeApi
    );
    return { updated: true, reason: 'synced', feed };
  } catch (error) {
    await saveSettings(
      { lastSyncStatus: 'offline', lastSyncError: error?.message || 'Error de red' },
      chromeApi
    );
    const fallback = await loadFeed({ chromeApi, fetchImpl });
    return { updated: false, reason: 'error', error: error?.message, feed: fallback };
  }
}

export async function loadFavorites(chromeApi = getChromeApi()) {
  const sync = chromeApi?.storage?.sync;
  const local = chromeApi?.storage?.local;

  if (sync) {
    try {
      const res = await sync.get(FAVORITES_STORAGE_KEY);
      if (Array.isArray(res?.[FAVORITES_STORAGE_KEY])) {
        return res[FAVORITES_STORAGE_KEY];
      }
    } catch {
      // Fallback to local
    }
  }

  if (local) {
    try {
      const res = await local.get(FAVORITES_STORAGE_KEY);
      if (Array.isArray(res?.[FAVORITES_STORAGE_KEY])) {
        return res[FAVORITES_STORAGE_KEY];
      }
    } catch {
      // Ignore
    }
  }

  return [];
}

export async function toggleFavorite(itemId, chromeApi = getChromeApi()) {
  const current = await loadFavorites(chromeApi);
  const exists = current.includes(itemId);
  const next = exists ? current.filter((id) => id !== itemId) : [...current, itemId];

  const local = chromeApi?.storage?.local;
  const sync = chromeApi?.storage?.sync;

  if (local) {
    await local.set({ [FAVORITES_STORAGE_KEY]: next });
  }
  if (sync) {
    await sync.set({ [FAVORITES_STORAGE_KEY]: next }).catch(() => {});
  }

  return { favorites: next, isFavorite: !exists };
}

export async function updateUrgentBadge({ chromeApi = getChromeApi(), now = new Date() } = {}) {
  if (!chromeApi?.action?.setBadgeText) return 0;
  try {
    const [feed, favorites] = await Promise.all([
      loadFeed({ chromeApi }),
      loadFavorites(chromeApi),
    ]);
    const favSet = new Set(favorites);
    const urgentCount = (feed.oportunidades || []).filter((item) => {
      if (!favSet.has(item.id)) return false;
      const status = getDeadlineStatus(item.fecha_cierre, now);
      return status.status === 'urgent';
    }).length;

    await chromeApi.action.setBadgeText({
      text: urgentCount > 0 ? String(urgentCount) : '',
    });
    if (urgentCount > 0 && chromeApi.action.setBadgeBackgroundColor) {
      await chromeApi.action.setBadgeBackgroundColor({ color: '#b91c1c' });
    }
    return urgentCount;
  } catch {
    return 0;
  }
}

export async function submitSuggestion(
  payload,
  { chromeApi = getChromeApi(), fetchImpl = globalThis.fetch } = {}
) {
  const detalle = String(payload?.detalle || '').trim();
  if (detalle.length < 10) {
    throw new Error('Escribe al menos 10 caracteres en tu mensaje.');
  }

  const urlOficial = String(payload?.url_oficial || '').trim();
  if (urlOficial && !/^https?:\/\/\S+/i.test(urlOficial)) {
    throw new Error('El enlace oficial debe empezar con https:// o http://.');
  }

  const settings = await loadSettings(chromeApi);
  const endpoint = (settings.suggestionUrl || DEFAULT_SUGGESTION_URL).trim();

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      tipo: payload?.tipo || 'general',
      ciudad: String(payload?.ciudad || '').trim(),
      url_oficial: urlOficial,
      detalle,
      website: String(payload?.website || '').trim(),
    }),
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok || data?.ok === false) {
    throw new Error(data?.error || `No se pudo enviar (${response.status}).`);
  }

  return data || { ok: true, message: 'Mensaje enviado correctamente.' };
}
