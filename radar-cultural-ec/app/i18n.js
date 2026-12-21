export const UI_STRINGS = {
  es: {
    brandTitle: 'Radar Cultural EC',
    brandSubSeed: 'Musicantes · Catálogo cultural',
    tabHome: 'Inicio',
    tabAgenda: 'Agenda y Eventos',
    tabOpps: 'Becas y Fondos',
    tabNoticias: 'Noticias',
    tabServicios: 'Servicios y Oferta',
    savedBtn: 'Guardados',
    searchPlaceholder: 'Buscar becas, música, teatro, Quito',
    cityAll: 'Todo el Ecuador',
    cityNacional: 'Alcance Nacional',
    cityInternacional: 'Internacional',
    bentoHeroTitle: 'Cultura, becas y escenarios del Ecuador, en un solo lugar.',
    bentoHeroSub: 'Orquestas sinfónicas, museos, fondos concursables, posgrados y oferta académica artística del país.',
    bentoAgendaPill: 'Agenda y Eventos',
    bentoOppsPill: 'Becas y Fondos',
    bentoNewsPill: 'Noticias',
    bentoServicesPill: 'Oferta y Servicios',
    bentoSuggestKicker: '¿Falta un evento o beca?',
    bentoSuggestPill: 'Enviar sugerencia',
    oppsTitle: 'Becas, Doctorados y Fondos Concursables',
    viewCalendar: 'Calendario',
    viewTimeline: 'Línea de tiempo',
    viewList: 'Lista',
    settingsBadge: 'Musicantes · Configuración',
    settingsTitle: 'Preferencias de la extensión',
    settingsSubtitle: 'Elige cómo se abre la extensión al hacer clic en el icono de Chrome y la fuente de datos',
    settingsOpenMode: 'Modo de apertura predeterminado',
    settingsLayoutMode: 'Distribución de pantalla',
    settingsFontScale: 'Tamaño de texto',
    settingsAccentColor: 'Color de énfasis',
    settingsLanguage: 'Idioma / Language',
    settingsEndpoint: 'Endpoint JSON de datos',
    settingsSendSug: 'Enviar sugerencia',
    settingsReset: 'Restablecer',
    settingsSave: 'Guardar y aplicar',
    footerMadeWith: 'Hecho con amor',
    footerIn: 'en',
    footerCredits: 'Fuentes y créditos',
    footerSuggest: 'Enviar sugerencia',
    readMoreAudio: 'Leer más y audio',
    saveItem: 'Guardar',
    savedItem: 'Guardado',
    openOfficial: 'Abrir fuente oficial',
    listenArticle: 'Escuchar',
    stopAudio: 'Detener',
    tlTitle: 'Línea de tiempo cultural',
    tlSubtitle: 'Temporada Nov 2026 – Feb 2027 · Orquestas, museos y admisiones',
    tlColHead: 'Evento / Institución',
    tlZoomDays: 'Días',
    tlZoomWeeks: 'Semanas',
    tlZoomMonths: 'Meses',
    tlHint: 'Doble clic en un evento para abrir el pop-up',
  },
  en: {
    brandTitle: 'Radar Cultural EC',
    brandSubSeed: 'Musicantes · Cultural Directory',
    tabHome: 'Home',
    tabAgenda: 'Agenda & Events',
    tabOpps: 'Grants & Scholarships',
    tabNoticias: 'News',
    tabServicios: 'Directory & Services',
    savedBtn: 'Saved',
    searchPlaceholder: 'Search grants, music, theater, Quito',
    cityAll: 'All of Ecuador',
    cityNacional: 'Nationwide',
    cityInternacional: 'International',
    bentoHeroTitle: 'Ecuadorian culture, grants, and stages in one place.',
    bentoHeroSub: 'Symphony orchestras, museums, public art funds, graduate degrees, and arts education across Ecuador.',
    bentoAgendaPill: 'Agenda & Events',
    bentoOppsPill: 'Grants & Scholarships',
    bentoNewsPill: 'News',
    bentoServicesPill: 'Directory & Services',
    bentoSuggestKicker: 'Missing an event or grant?',
    bentoSuggestPill: 'Send suggestion',
    oppsTitle: 'Scholarships, PhDs & Public Art Funds',
    viewCalendar: 'Calendar',
    viewTimeline: 'Timeline',
    viewList: 'List',
    settingsBadge: 'Musicantes · Settings',
    settingsTitle: 'Extension Preferences',
    settingsSubtitle: 'Choose how the extension opens, its visual theme, language, and data source',
    settingsOpenMode: 'Default opening mode',
    settingsLayoutMode: 'Screen layout',
    settingsFontScale: 'Text size',
    settingsAccentColor: 'Accent color',
    settingsLanguage: 'Language / Idioma',
    settingsEndpoint: 'JSON data endpoint',
    settingsSendSug: 'Send suggestion',
    settingsReset: 'Reset',
    settingsSave: 'Save & apply',
    footerMadeWith: 'Made with love',
    footerIn: 'in',
    footerCredits: 'Sources & credits',
    footerSuggest: 'Send suggestion',
    readMoreAudio: 'Read more & audio',
    saveItem: 'Save',
    savedItem: 'Saved',
    openOfficial: 'Open official source',
    listenArticle: 'Listen',
    stopAudio: 'Stop',
    tlTitle: 'Cultural Timeline',
    tlSubtitle: 'Season Nov 2026 – Feb 2027 · Orchestras, museums & admissions',
    tlColHead: 'Event / Institution',
    tlZoomDays: 'Days',
    tlZoomWeeks: 'Weeks',
    tlZoomMonths: 'Months',
    tlHint: 'Double-click any event to open the full details',
  },
};

export const DISCIPLINE_LABELS_EN = {
  all: 'All',
  musica: 'Music',
  teatro: 'Theater',
  danza: 'Dance',
  visuales: 'Visual Arts',
  cine: 'Film',
  literatura: 'Literature',
  general: 'Multidisciplinary',
};

export const OPP_TYPE_LABELS_EN = {
  all: 'All',
  fondo_concursable: 'Public Fund',
  beca: 'Scholarship',
  doctorado: 'PhD / Doctorate',
  maestria: 'Master’s',
  convocatoria: 'Open Call',
  residencia: 'Residency',
};

export function t(key, lang = 'es') {
  const dict = UI_STRINGS[lang === 'en' ? 'en' : 'es'];
  return dict[key] ?? UI_STRINGS.es[key] ?? key;
}

const TR_CACHE_KEY = 'radar_cultural_tr_en_v1';
const memCache = new Map();
let cacheLoaded = false;
let builtinTranslator = null;
let builtinChecked = false;

function loadTrCache() {
  if (cacheLoaded) return;
  cacheLoaded = true;
  try {
    if (typeof globalThis.localStorage === 'undefined') return;
    const raw = globalThis.localStorage.getItem(TR_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        memCache.set(k, v);
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

function saveTrCache() {
  try {
    if (typeof globalThis.localStorage === 'undefined') return;
    const entries = Array.from(memCache.entries()).slice(-300);
    globalThis.localStorage.setItem(TR_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedTranslation(text) {
  if (!text) return '';
  loadTrCache();
  return memCache.get(text) || null;
}

async function getBuiltinTranslator() {
  if (builtinChecked) return builtinTranslator;
  builtinChecked = true;
  try {
    const TranslatorApi = globalThis.Translator || globalThis.ai?.translator;
    if (!TranslatorApi) return null;
    if (typeof TranslatorApi.create === 'function') {
      builtinTranslator = await TranslatorApi.create({
        sourceLanguage: 'es',
        targetLanguage: 'en',
      });
      return builtinTranslator;
    }
  } catch {
    builtinTranslator = null;
  }
  return null;
}

export async function translateToEnglish(text) {
  const clean = (text || '').trim();
  if (!clean) return '';
  loadTrCache();
  if (memCache.has(clean)) return memCache.get(clean);

  // 1. Official Chrome Built-in Translator API (local & offline when supported)
  const localTr = await getBuiltinTranslator();
  if (localTr && typeof localTr.translate === 'function') {
    try {
      const out = await localTr.translate(clean);
      if (out) {
        memCache.set(clean, out);
        saveTrCache();
        return out;
      }
    } catch {
      // Fall through to free endpoint
    }
  }

  // 2. Universal free fallback across Chrome, Edge, Comet, Brave, Opera
  try {
    const url =
      'https://translate.googleapis.com/translate_a/single?client=gtx&sl=es&tl=en&dt=t&q=' +
      encodeURIComponent(clean.slice(0, 1800));
    const resp = await fetch(url);
    if (!resp.ok) return clean;
    const data = await resp.json();
    const translated = Array.isArray(data?.[0])
      ? data[0].map((seg) => (Array.isArray(seg) ? seg[0] : '')).join('')
      : '';
    if (translated) {
      memCache.set(clean, translated);
      saveTrCache();
      return translated;
    }
  } catch {
    // Keep original text if offline
  }
  return clean;
}

export function applyStaticTranslations(lang) {
  const l = lang === 'en' ? 'en' : 'es';
  document.documentElement.lang = l;
  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key, l);
  }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key, l));
  }
}
