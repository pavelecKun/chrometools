import {
  applyEcuadorianKichwaGlossary,
  normalizeSouthernQuechuaToKichwaEC,
} from './kichwa-translator.js';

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
    settingsPixelSnow: 'Fondo de nieve pixelada (Pixel Snow)',
    settingsEndpoint: 'Endpoint JSON de datos',
    settingsSendSug: 'Enviar sugerencia',
    settingsReset: 'Restablecer',
    settingsSave: 'Guardar y aplicar',
    optOpenFullscreen: 'Pantalla completa (predeterminado)',
    optOpenSidepanel: 'Barra lateral de Chrome (Side Panel)',
    optLayoutBento: 'Inicio Bento + Secciones separadas (predeterminado)',
    optLayoutSplit: 'Panel doble (Becas fijas a la derecha)',
    optFontNormal: 'Normal (predeterminado)',
    optFontLarge: 'Grande (mayor legibilidad)',
    optFontXlarge: 'Extra grande',
    accentIndigo: 'Morado',
    accentOrange: 'Naranja',
    accentEmerald: 'Verde',
    accentTeal: 'Turquesa',
    accentRose: 'Magenta',
    settingsAboutSub: 'Guayaquil, Ecuador · Cultura, formación musical y tecnología abierta',
    settingsAboutDesc: 'Radar Cultural EC conecta a artistas, gestores y estudiantes con becas, fondos concursables, prensa cultural y escenarios del país.',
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
    todayLabel: 'Hoy',
    ongoing: 'En curso',
    ended: 'Finalizado',
    upcoming: 'Próximo',
    daySingular: 'día',
    dayPlural: 'días',
    sourcePrefix: 'Fuente',
    deadlinePrefix: 'Cierre',
    updatedAt: 'Actualizado',
    offlineMode: 'Musicantes · Modo sin conexión (caché local)',
    catalogSub: 'Musicantes · Catálogo cultural Ecuador',
  },
  en: {
    brandTitle: 'Culture Spotlight EC',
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
    settingsPixelSnow: 'Pixel Snow background',
    settingsEndpoint: 'JSON data endpoint',
    settingsSendSug: 'Send suggestion',
    settingsReset: 'Reset',
    settingsSave: 'Save & apply',
    optOpenFullscreen: 'Fullscreen tab (default)',
    optOpenSidepanel: 'Chrome Side Panel',
    optLayoutBento: 'Bento Home + Separate Sections (default)',
    optLayoutSplit: 'Split View (Scholarships pinned right)',
    optFontNormal: 'Normal (default)',
    optFontLarge: 'Large (easier reading)',
    optFontXlarge: 'Extra large',
    accentIndigo: 'Purple',
    accentOrange: 'Orange',
    accentEmerald: 'Green',
    accentTeal: 'Teal',
    accentRose: 'Magenta',
    settingsAboutSub: 'Guayaquil, Ecuador · Culture, music education & open tech',
    settingsAboutDesc: 'Radar Cultural EC connects artists, cultural managers, and students with scholarships, public funds, cultural press, and venues across Ecuador.',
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
    todayLabel: 'Today',
    ongoing: 'Ongoing',
    ended: 'Ended',
    upcoming: 'Upcoming',
    daySingular: 'day',
    dayPlural: 'days',
    sourcePrefix: 'Source',
    deadlinePrefix: 'Deadline',
    updatedAt: 'Updated',
    offlineMode: 'Musicantes · Offline mode (local cache)',
    catalogSub: 'Musicantes · Ecuador Cultural Directory',
  },
  ki: {
    brandTitle: 'Kawsay Rikuchik EC',
    brandSubSeed: 'Musicantes · Kawsay Willaykuna',
    tabHome: 'Kallari',
    tabAgenda: 'Ruraykuna',
    tabOpps: 'Kullki Yanapay',
    tabNoticias: 'Willaykuna',
    tabServicios: 'Yachaywasikuna',
    savedBtn: 'Waqaychashka',
    searchPlaceholder: 'Maskana: taki, aranway, yachay, Quito',
    cityAll: 'Tukuy Ecuador',
    cityNacional: 'Tukuy Mamallakta',
    cityInternacional: 'Shuk Mamallaktakuna',
    bentoHeroTitle: 'Ecuador kawsay, yanapaykuna, ruraykunapash shuk kuskapilla.',
    bentoHeroSub: 'Hatun taki tantanakuykuna, ñawpa wasikuna, kullki yanapaykuna, hatun yachaywasikunapash.',
    bentoAgendaPill: 'Ruraykuna',
    bentoOppsPill: 'Kullki Yanapay',
    bentoNewsPill: 'Willaykuna',
    bentoServicesPill: 'Yachaywasikuna',
    bentoSuggestKicker: 'Shuk ruray illanchu?',
    bentoSuggestPill: 'Willayta kachana',
    oppsTitle: 'Yachay Yanapaykuna, Hatun Yachay, Kullkipash',
    viewCalendar: 'Pachakuyuk',
    viewTimeline: 'Pacha Ñan',
    viewList: 'Shutikuna',
    settingsBadge: 'Musicantes · Allichiy',
    settingsTitle: 'Allichiykuna',
    settingsSubtitle: 'Panka rikuyta, shimita, tullputapash akllay',
    settingsOpenMode: 'Paskana rikuy',
    settingsLayoutMode: 'Panka churay',
    settingsFontScale: 'Killka hatun kay',
    settingsAccentColor: 'Tullpu akllay',
    settingsLanguage: 'Shimi / Idioma / Language',
    settingsPixelSnow: 'Rasu urmay rikuy (Pixel Snow)',
    settingsEndpoint: 'Willay JSON kuskamanta',
    settingsSendSug: 'Willayta kachana',
    settingsReset: 'Kallariyman kutichiy',
    settingsSave: 'Waqaychay',
    optOpenFullscreen: 'Tukuy panka (kallari)',
    optOpenSidepanel: 'Chrome kinri panka (Side Panel)',
    optLayoutBento: 'Bento Kallari + Sapan ruraykuna (kallari)',
    optLayoutSplit: 'Ishkay panka (Alli kinripi yanapaykuna)',
    optFontNormal: 'Allilla (kallari)',
    optFontLarge: 'Hatun (alli rikunkapak)',
    optFontXlarge: 'Aswan hatun',
    accentIndigo: 'Maywa',
    accentOrange: 'Kishpu',
    accentEmerald: 'Waylla',
    accentTeal: 'Ankas waylla',
    accentRose: 'Puka maywa',
    settingsAboutSub: 'Guayaquil, Ecuador · Kawsay, taki yachay, paskashka ruraypash',
    settingsAboutDesc: 'Kawsay Rikuchik EC kay Ecuador mamallaktapi takikunata, yachakukkunata, yachay yanapaykunawan, kullki yanapaykunawan, ruraykunawanpash tinkichin.',
    footerMadeWith: 'Kuyaywan rurashka',
    footerIn: 'kaypi',
    footerCredits: 'Pukyu willaykuna',
    footerSuggest: 'Willayta kachana',
    readMoreAudio: 'Aswan killkana · Uyana',
    saveItem: 'Waqaychay',
    savedItem: 'Waqaychashka',
    openOfficial: 'Pukyu pankata paskay',
    listenArticle: 'Uyana',
    stopAudio: 'Sakiy',
    tlTitle: 'Kawsay Pacha Ñan',
    tlSubtitle: 'Nov 2026 – Feb 2027 · Taki tantanakuykuna, ñawpa wasikunapash',
    tlColHead: 'Ruray / Yachaywasi',
    tlZoomDays: 'Punchakuna',
    tlZoomWeeks: 'Chunkakuna',
    tlZoomMonths: 'Killakuna',
    tlHint: 'Ishkay kutin ñitiy tukuy willayta rikunkapak',
    todayLabel: 'Kunan',
    ongoing: 'Kallarinmi',
    ended: 'Tukushka',
    upcoming: 'Shamuk',
    daySingular: 'puncha',
    dayPlural: 'punchakuna',
    sourcePrefix: 'Pukyu',
    deadlinePrefix: 'Tukuy pacha',
    updatedAt: 'Mushukyachishka',
    offlineMode: 'Musicantes · Mana internetwan',
    catalogSub: 'Musicantes · Ecuador Kawsay',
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

export const DISCIPLINE_LABELS_KI = {
  all: 'Tukuy',
  musica: 'Taki',
  teatro: 'Aranway',
  danza: 'Tushuy',
  visuales: 'Shuyuy',
  cine: 'Kuyuk Shuyu',
  literatura: 'Killkay',
  general: 'Tukuy Kawsay',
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

export const OPP_TYPE_LABELS_KI = {
  all: 'Tukuy',
  fondo_concursable: 'Kullki Yanapay',
  beca: 'Yachay Yanapay',
  doctorado: 'Aswan Hatun Yachay',
  maestria: 'Hatun Yachay',
  convocatoria: 'Kayay',
  residencia: 'Tiyay Yachay',
};

export function t(key, lang = 'es') {
  const valid = lang === 'en' ? 'en' : lang === 'ki' ? 'ki' : 'es';
  const dict = UI_STRINGS[valid];
  return dict[key] ?? UI_STRINGS.es[key] ?? key;
}

const TR_CACHE_KEY = 'radar_cultural_tr_en_v1';
const memCache = new Map();
const inFlight = new Map();
let cacheLoaded = false;
let builtinTranslator = null;
let builtinChecked = false;
let activeFetchCount = 0;
const fetchQueue = [];

function runNextQueuedFetch() {
  while (activeFetchCount < 4 && fetchQueue.length > 0) {
    const task = fetchQueue.shift();
    activeFetchCount++;
    task().finally(() => {
      activeFetchCount--;
      runNextQueuedFetch();
    });
  }
}

function enqueueTranslateFetch(fn) {
  return new Promise((resolve) => {
    fetchQueue.push(async () => {
      try {
        resolve(await fn());
      } catch {
        resolve(null);
      }
    });
    runNextQueuedFetch();
  });
}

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

export function getCachedTranslation(text, targetLang = 'en') {
  if (!text) return '';
  loadTrCache();
  return memCache.get(`${targetLang}:${text}`) || null;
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

export async function translateText(text, targetLang = 'en') {
  const clean = (text || '').trim();
  if (!clean || targetLang === 'es') return clean;
  const tl = targetLang === 'ki' ? 'qu' : 'en';
  const cacheKey = `${targetLang}:${clean}`;
  loadTrCache();
  if (memCache.has(cacheKey)) return memCache.get(cacheKey);
  if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);

  const job = (async () => {
    // 1. Official Chrome Built-in Translator API (only for ES -> EN)
    if (targetLang === 'en') {
      const localTr = await getBuiltinTranslator();
      if (localTr && typeof localTr.translate === 'function') {
        try {
          const out = await localTr.translate(clean);
          if (out) {
            memCache.set(cacheKey, out);
            saveTrCache();
            return out;
          }
        } catch {
          // Fall through to free endpoint
        }
      }
    }

    // 2. Universal free fallback via Google Translate (`en` or `qu` + Kichwa EC normalizer)
    const sourceForGt = targetLang === 'ki' ? applyEcuadorianKichwaGlossary(clean) : clean;
    const translated = await enqueueTranslateFetch(async () => {
      const url =
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=es&tl=${tl}&dt=t&q=` +
        encodeURIComponent(sourceForGt.slice(0, 1800));
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const data = await resp.json();
      return Array.isArray(data?.[0])
        ? data[0].map((seg) => (Array.isArray(seg) ? seg[0] : '')).join('')
        : null;
    });

    if (translated) {
      const finalOut =
        targetLang === 'ki' ? normalizeSouthernQuechuaToKichwaEC(translated) : translated;
      memCache.set(cacheKey, finalOut);
      saveTrCache();
      return finalOut;
    }
    return targetLang === 'ki' ? sourceForGt : clean;
  })().finally(() => {
    inFlight.delete(cacheKey);
  });

  inFlight.set(cacheKey, job);
  return job;
}

export function translateToEnglish(text) {
  return translateText(text, 'en');
}

export function applyStaticTranslations(lang) {
  const l = lang === 'en' ? 'en' : lang === 'ki' ? 'ki' : 'es';
  document.documentElement.lang = l === 'ki' ? 'qu-EC' : l;
  document.title =
    l === 'en'
      ? 'Culture Spotlight EC — Musicantes'
      : l === 'ki'
        ? 'Kawsay Rikuchik EC — Musicantes'
        : 'Radar Cultural Ecuador — Musicantes';
  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key, l);
  }
  for (const el of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = el.getAttribute('data-i18n-placeholder');
    if (key) el.setAttribute('placeholder', t(key, l));
  }
}
