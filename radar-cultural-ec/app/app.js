import {
  DISCIPLINES,
  DISCIPLINE_LABELS,
  OPPORTUNITY_TYPES,
  OPPORTUNITY_TYPE_LABELS,
  filterGenericItems,
  filterOpportunities,
  formatShortDate,
  getDeadlineStatus,
} from './filters.js';
import {
  DEFAULT_SERVER_URL,
  loadFavorites,
  loadFeed,
  loadSettings,
  saveSettings,
  submitSuggestion,
  syncFromServer,
  toggleFavorite,
} from './storage.js';
import { INSTITUTION_LOGOS } from './institution-logos.js';
import {
  DISCIPLINE_LABELS_EN,
  DISCIPLINE_LABELS_KI,
  OPP_TYPE_LABELS_EN,
  OPP_TYPE_LABELS_KI,
  applyStaticTranslations,
  getCachedTranslation,
  t,
  translateText,
} from './i18n.js';
import { createPixelSnow } from './pixel-snow.js';

const THEMES = ['light', 'sepia', 'dark'];

const DISCIPLINE_ICONS = {
  all: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m16.24 7.76-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z"/></svg>',
  musica: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  teatro: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10s3-3 3-8"/><path d="M22 10s-3-3-3-8"/><path d="M10 2c0 4.4-3.6 8-8 8"/><path d="M14 2c0 4.4 3.6 8 8 8"/><path d="M2 10s2 2 2 5"/><path d="M22 10s-2 2-2 5"/><path d="M8 15h8"/><path d="M2 22v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1"/><path d="M14 22v-1a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1"/></svg>',
  danza: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="4" r="2"/><path d="m10 20 2-6 4 2 2 4"/><path d="m6 12 4-3 4 1 4-3"/></svg>',
  visuales: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>',
  cine: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M3 7.5h4"/><path d="M3 12h18"/><path d="M3 16.5h4"/><path d="M17 3v18"/><path d="M17 7.5h4"/><path d="M17 16.5h4"/></svg>',
  literatura: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
  general: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
};

const DISCIPLINE_PNGS = new Set([
  'musica',
  'teatro',
  'danza',
  'visuales',
  'cine',
  'literatura',
  'general',
]);

const EVENT_TYPE_ICONS = {
  concierto:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
  artes_plasticas:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.9 0 1.6-.7 1.6-1.7 0-.4-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1.1a1.6 1.6 0 0 1 1.7-1.7h2c3 0 5.5-2.5 5.5-5.5C22 6 17.5 2 12 2z"/></svg>',
  instalacion:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>',
  danza:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="14" cy="4" r="2"/><path d="m10 20 2-6 4 2 2 4"/><path d="m6 12 4-3 4 1 4-3"/></svg>',
  teatro:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10s3-3 3-8"/><path d="M22 10s-3-3-3-8"/><path d="M10 2c0 4.4-3.6 8-8 8"/><path d="M14 2c0 4.4 3.6 8 8 8"/><path d="M8 15h8"/></svg>',
  cine:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M7 3v18"/><path d="M17 3v18"/><path d="M3 12h18"/></svg>',
  encuentro:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/></svg>',
  admision:
    '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>',
};

function getEventTypeInfo(item) {
  const txt = `${item.titulo || ''} ${item.resumen || ''}`.toLowerCase();
  const discs = Array.isArray(item.disciplinas) ? item.disciplinas : [];

  if (/admisi[oó]n|postulaci[oó]n|inscripci[oó]n|registro nacional|titulaci[oó]n|competencias/.test(txt)) {
    return { id: 'admision', label: 'Admisión / Académico', svg: EVENT_TYPE_ICONS.admision };
  }

  if (/instalaci[oó]n|bienal|salas|museo|muestra|exposici[oó]n/.test(txt)) {
    if (/pint|artes pl[aá]sticas|visual|taller|dossier/.test(txt)) {
      return { id: 'artes_plasticas', label: 'Artes plásticas', svg: EVENT_TYPE_ICONS.artes_plasticas };
    }
    return { id: 'instalacion', label: 'Instalación / Muestra', svg: EVENT_TYPE_ICONS.instalacion };
  }
  if (/concierto|sinf[oó]nic|recital|gala|orquesta|coro|mes[ií]as|m[uú]sica/.test(txt) || discs.includes('musica')) {
    return { id: 'concierto', label: 'Concierto', svg: EVENT_TYPE_ICONS.concierto };
  }
  if (/danza|ballet|movimiento/.test(txt) || discs.includes('danza')) {
    return { id: 'danza', label: 'Danza', svg: EVENT_TYPE_ICONS.danza };
  }
  if (/teatro|[oó]pera|esc[eé]nic/.test(txt) || discs.includes('teatro')) {
    return { id: 'teatro', label: 'Teatro / Escénica', svg: EVENT_TYPE_ICONS.teatro };
  }
  if (/cine|cortometraje|pel[ií]cula|proyecci[oó]n/.test(txt) || discs.includes('cine')) {
    return { id: 'cine', label: 'Cine', svg: EVENT_TYPE_ICONS.cine };
  }
  if (/pint|artes pl[aá]sticas|visual|taller|dossier/.test(txt) || discs.includes('visuales')) {
    return { id: 'artes_plasticas', label: 'Artes plásticas', svg: EVENT_TYPE_ICONS.artes_plasticas };
  }
  return { id: 'encuentro', label: 'Encuentro cultural', svg: EVENT_TYPE_ICONS.encuentro };
}

function createEventTypeIconSpan(evType) {
  const span = document.createElement('span');
  span.className = 'event-type-icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = evType.svg;
  return span;
}

function createDisciplineIconSpan(discId) {
  const span = document.createElement('span');
  span.className = 'pill-icon';
  span.setAttribute('aria-hidden', 'true');
  if (DISCIPLINE_PNGS.has(discId)) {
    const img = document.createElement('img');
    img.src = `../icons/disciplinas/${discId}.png`;
    img.alt = '';
    img.className = 'pill-stamp';
    img.width = 20;
    img.height = 20;
    span.appendChild(img);
  } else {
    span.innerHTML = DISCIPLINE_ICONS[discId] || DISCIPLINE_ICONS.general;
  }
  return span;
}

function getInstitutionLogoSrc(item) {
  const url = item?.url_oficial || '';
  if (!url.startsWith('http')) return null;
  try {
    let host = new URL(url).hostname.toLowerCase();
    if (host.startsWith('www.')) host = host.slice(4);
    if (host === 'musicantesec.com') return '../icons/musicantes-isotipo.png';
    const file = INSTITUTION_LOGOS[host];
    return file ? `../icons/instituciones/${file}` : null;
  } catch {
    return null;
  }
}

function createInstitutionAvatarEl(item, ownerName, accent = 'indigo', extraClass = '') {
  const src = getInstitutionLogoSrc(item);
  const initials = (ownerName || 'EC')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'EC';

  if (src) {
    const wrap = createEl('span', `tl-avatar tl-avatar-img-wrap ${extraClass}`.trim());
    wrap.setAttribute('aria-hidden', 'true');
    const img = document.createElement('img');
    img.src = src;
    img.alt = '';
    img.className = 'tl-avatar-img';
    img.loading = 'lazy';
    img.addEventListener('error', () => {
      wrap.className = `tl-avatar tl-accent-${accent} ${extraClass}`.trim();
      wrap.textContent = initials;
    });
    wrap.appendChild(img);
    return wrap;
  }
  const fallback = createEl('span', `tl-avatar tl-accent-${accent} ${extraClass}`.trim(), initials);
  fallback.setAttribute('aria-hidden', 'true');
  return fallback;
}

function buildEmptyState(message) {
  const wrap = createEl('div', 'empty-state');
  const img = document.createElement('img');
  img.src = '../icons/ilustraciones/empty-estado.png';
  img.alt = '';
  img.className = 'empty-illustration';
  img.width = 600;
  img.height = 420;
  wrap.appendChild(img);
  wrap.appendChild(createEl('p', 'empty-text', message));
  return wrap;
}

const state = {
  feed: { oportunidades: [], agenda: [], noticias: [], servicios: [] },
  favorites: [],
  settings: {
    theme: 'light',
    openMode: 'fullscreen',
    layoutMode: 'bento',
    fontScale: 'normal',
    accentColor: 'indigo',
    pixelSnow: true,
    language: 'es',
    serverUrl: DEFAULT_SERVER_URL,
    lastSyncAt: 0,
    lastSyncStatus: 'seed',
  },
  query: '',
  city: 'all',
  discipline: 'all',
  oppType: 'all',
  favoritesOnly: false,
  activeTab: 'home',
  agendaView: 'calendar',
  timelineZoom: 'weeks',
  timelineColWidth: 132,
  timelineSelectedId: null,
  calendarYear: new Date().getFullYear(),
  calendarMonth: new Date().getMonth(),
  selectedDayIso: null,
  activeDetailItem: null,
};

const els = {
  syncStatus: document.getElementById('syncStatus'),
  langToggleBtn: document.getElementById('langToggleBtn'),
  langCodeLabel: document.getElementById('langCodeLabel'),
  languageSelect: document.getElementById('languageSelect'),
  pixelSnowToggle: document.getElementById('pixelSnowToggle'),
  pixelSnowCanvas: document.getElementById('pixelSnowCanvas'),
  favoritesFilterBtn: document.getElementById('favoritesFilterBtn'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  refreshBtn: document.getElementById('refreshBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  searchInput: document.getElementById('searchInput'),
  citySelect: document.getElementById('citySelect'),
  disciplineStrip: document.getElementById('disciplineStrip'),
  primaryTabs: document.getElementById('primaryTabs'),
  homeSection: document.getElementById('homeSection'),
  oppsSection: document.getElementById('oppsSection'),
  mainColumn: document.getElementById('mainColumn'),
  bentoStatAgenda: document.getElementById('bentoStatAgenda'),
  bentoStatOpps: document.getElementById('bentoStatOpps'),
  bentoStatServices: document.getElementById('bentoStatServices'),
  bentoCountAgenda: document.getElementById('bentoCountAgenda'),
  bentoCountOpps: document.getElementById('bentoCountOpps'),
  bentoCountNoticias: document.getElementById('bentoCountNoticias'),
  bentoCountServicios: document.getElementById('bentoCountServicios'),
  bentoSuggestCard: document.getElementById('bentoSuggestCard'),
  mainSectionTitle: document.getElementById('mainSectionTitle'),
  mainCount: document.getElementById('mainCount'),
  agendaViewToggle: document.getElementById('agendaViewToggle'),
  agendaCalendar: document.getElementById('agendaCalendar'),
  agendaTimeline: document.getElementById('agendaTimeline'),
  mainList: document.getElementById('mainList'),
  oppsCount: document.getElementById('oppsCount'),
  oppTypePills: document.getElementById('oppTypePills'),
  oppsList: document.getElementById('oppsList'),
  detailModal: document.getElementById('detailModal'),
  closeModalBtn: document.getElementById('closeModalBtn'),
  modalBadge: document.getElementById('modalBadge'),
  modalTitle: document.getElementById('modalTitle'),
  modalMeta: document.getElementById('modalMeta'),
  modalBody: document.getElementById('modalBody'),
  modalFavBtn: document.getElementById('modalFavBtn'),
  modalGoogleCalBtn: document.getElementById('modalGoogleCalBtn'),
  modalIcsBtn: document.getElementById('modalIcsBtn'),
  modalOfficialLink: document.getElementById('modalOfficialLink'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  openModeSelect: document.getElementById('openModeSelect'),
  layoutModeSelect: document.getElementById('layoutModeSelect'),
  fontScaleSelect: document.getElementById('fontScaleSelect'),
  accentSwitchGroup: document.getElementById('accentSwitchGroup'),
  serverUrlInput: document.getElementById('serverUrlInput'),
  resetServerBtn: document.getElementById('resetServerBtn'),
  saveServerBtn: document.getElementById('saveServerBtn'),
  settingsSuggestionBtn: document.getElementById('settingsSuggestionBtn'),
  openCreditsBtn: document.getElementById('openCreditsBtn'),
  openSuggestionBtn: document.getElementById('openSuggestionBtn'),
  creditsModal: document.getElementById('creditsModal'),
  closeCreditsBtn: document.getElementById('closeCreditsBtn'),
  creditsSourcesList: document.getElementById('creditsSourcesList'),
  creditsSourcesCount: document.getElementById('creditsSourcesCount'),
  suggestionFormBox: document.getElementById('suggestionFormBox'),
  suggestionForm: document.getElementById('suggestionForm'),
  sugTipo: document.getElementById('sugTipo'),
  sugCiudad: document.getElementById('sugCiudad'),
  sugUrl: document.getElementById('sugUrl'),
  sugDetalle: document.getElementById('sugDetalle'),
  sugWebsite: document.getElementById('sugWebsite'),
  sugSubmitBtn: document.getElementById('sugSubmitBtn'),
  sugFeedback: document.getElementById('sugFeedback'),
  ttsBar: document.getElementById('ttsBar'),
  ttsPlayBtn: document.getElementById('ttsPlayBtn'),
  ttsPlayLabel: document.getElementById('ttsPlayLabel'),
  ttsStopBtn: document.getElementById('ttsStopBtn'),
  ttsVoiceSelect: document.getElementById('ttsVoiceSelect'),
  ttsRateSelect: document.getElementById('ttsRateSelect'),
};

let ttsEngine = null;
let ttsStatus = 'stopped';

function detectBrowserFamily() {
  const ua = navigator.userAgent || '';
  if (ua.includes('Edg/')) return 'edge';
  if (ua.includes('Comet')) return 'comet';
  return 'chrome';
}

function populateTtsVoices() {
  if (!els.ttsVoiceSelect || typeof window.speechSynthesis === 'undefined') {
    if (els.ttsBar) els.ttsBar.hidden = true;
    return;
  }
  const voices = window.speechSynthesis.getVoices() || [];
  const esVoices = voices.filter((v) => /^es\b/i.test(v.lang));
  const list = esVoices.length > 0 ? esVoices : voices;
  const browser = detectBrowserFamily();

  const scoreVoice = (v) => {
    const n = (v.name || '').toLowerCase();
    if (browser === 'edge') {
      if (n.includes('microsoft') && n.includes('natural')) return 100;
      if (n.includes('microsoft')) return 80;
    } else if (browser === 'chrome') {
      if (n.includes('google')) return 100;
    } else if (browser === 'comet') {
      if (n.includes('natural') || n.includes('neural')) return 95;
      if (n.includes('google') || n.includes('microsoft')) return 85;
    }
    return v.localService ? 50 : 40;
  };

  const sorted = [...list].sort((a, b) => scoreVoice(b) - scoreVoice(a));
  const prev = els.ttsVoiceSelect.value;
  els.ttsVoiceSelect.innerHTML = '';

  if (sorted.length === 0) {
    const opt = createEl('option', '', 'Voz del sistema');
    opt.value = '';
    els.ttsVoiceSelect.appendChild(opt);
    return;
  }

  for (const v of sorted) {
    const opt = createEl('option', '', `${v.name.replace(/Microsoft |Google /g, '')} (${v.lang})`);
    opt.value = v.name;
    els.ttsVoiceSelect.appendChild(opt);
  }
  if (prev && sorted.some((v) => v.name === prev)) {
    els.ttsVoiceSelect.value = prev;
  }
}

function ensureTtsEngine() {
  if (ttsEngine) return ttsEngine;
  if (!window.MicrosoftTTSEngine) return null;
  ttsEngine = new window.MicrosoftTTSEngine({
    engine: 'webspeech',
    lang: 'es',
    rate: Number(els.ttsRateSelect?.value || 1),
    voiceName: els.ttsVoiceSelect?.value || '',
    onBlockChange: (idx) => {
      const paras = els.modalBody.querySelectorAll('.modal-para');
      paras.forEach((p, i) => {
        const active = idx > 0 && i === idx - 1;
        p.classList.toggle('is-speaking', active);
        if (active) {
          p.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      });
    },
    onStateChange: (stateObj) => {
      const isPlaying = Boolean(stateObj?.isPlaying);
      const isPaused = Boolean(stateObj?.isPaused);
      ttsStatus = isPlaying ? 'playing' : isPaused ? 'paused' : 'stopped';
      if (els.ttsPlayLabel) {
        els.ttsPlayLabel.textContent = isPlaying ? 'Pausar' : isPaused ? 'Continuar' : 'Escuchar';
      }
      if (els.ttsStopBtn) {
        els.ttsStopBtn.hidden = ttsStatus === 'stopped';
      }
      if (ttsStatus === 'stopped') {
        els.modalBody.querySelectorAll('.modal-para.is-speaking').forEach((p) => {
          p.classList.remove('is-speaking');
        });
      }
    },
  });
  return ttsEngine;
}

function stopTts() {
  if (ttsEngine) {
    ttsEngine.stop();
  }
  ttsStatus = 'stopped';
}

function isFullScreenContext() {
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'full' || window.innerWidth >= 860;
}

function applyTheme(theme) {
  const valid = THEMES.includes(theme) ? theme : 'light';
  document.documentElement.setAttribute('data-theme', valid);
}

function applyFontScale(scale) {
  const valid = scale === 'large' || scale === 'xlarge' ? scale : 'normal';
  document.documentElement.setAttribute('data-font-scale', valid);
}

const ACCENT_COLORS = ['indigo', 'orange', 'emerald', 'teal', 'rose'];

function applyAccentColor(accent) {
  const valid = ACCENT_COLORS.includes(accent) ? accent : 'indigo';
  document.documentElement.setAttribute('data-accent', valid);
  return valid;
}

function syncAccentSwitchUI(accent) {
  const valid = ACCENT_COLORS.includes(accent) ? accent : 'indigo';
  if (!els.accentSwitchGroup) return;
  for (const btn of els.accentSwitchGroup.querySelectorAll('.accent-switch-btn')) {
    const isSel = btn.dataset.accent === valid;
    btn.classList.toggle('active', isSel);
    btn.setAttribute('aria-checked', String(isSel));
  }
}

let pixelSnowController = null;

function applyPixelSnow(enabled) {
  const on = enabled !== false;
  if (!pixelSnowController && els.pixelSnowCanvas) {
    pixelSnowController = createPixelSnow(els.pixelSnowCanvas, {
      pixelSize: 3,
      density: 0.45,
      speed: 1,
      wind: 0.25,
      sway: 0.5,
      depth: 0.6,
    });
  }
  if (!pixelSnowController) return;
  if (on) pixelSnowController.start();
  else pixelSnowController.stop();
}

function normalizeLang(lang) {
  return lang === 'en' ? 'en' : lang === 'ki' ? 'ki' : 'es';
}

function applyLanguage(lang) {
  const valid = normalizeLang(lang);
  state.settings.language = valid;
  applyStaticTranslations(valid);
  if (els.langCodeLabel) {
    els.langCodeLabel.textContent = valid.toUpperCase();
  }
  if (els.languageSelect) {
    els.languageSelect.value = valid;
  }
  updateSyncStatusLabel();
  renderDisciplineStrip();
  renderOppTypePills();
  renderLists();
}

function bindTranslatedText(el, rawText, lang) {
  if (!el || !rawText) return;
  const valid = normalizeLang(lang);
  if (valid === 'es') {
    el.textContent = rawText;
    return;
  }
  const cached = getCachedTranslation(rawText, valid);
  el.textContent = cached || rawText;
  if (!cached) {
    translateText(rawText, valid).then((tr) => {
      if (state.settings.language === valid && el.isConnected && tr) {
        el.textContent = tr;
      }
    });
  }
}

function updateSyncStatusLabel() {
  const lang = normalizeLang(state.settings.language);
  const { lastSyncAt, lastSyncStatus } = state.settings;
  if (lastSyncStatus === 'ok' && lastSyncAt) {
    const dt = new Date(lastSyncAt);
    const hhmm = dt.toLocaleTimeString(lang === 'en' ? 'en-US' : 'es-EC', {
      hour: '2-digit',
      minute: '2-digit',
    });
    els.syncStatus.textContent = `Musicantes · ${t('updatedAt', lang)} ${hhmm}`;
  } else if (lastSyncStatus === 'offline') {
    els.syncStatus.textContent = t('offlineMode', lang);
  } else {
    els.syncStatus.textContent = t('catalogSub', lang);
  }
}

function createEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

function renderDisciplineStrip() {
  els.disciplineStrip.innerHTML = '';
  const lang = normalizeLang(state.settings.language);
  for (const disc of DISCIPLINES) {
    const btn = createEl('button', `pill${state.discipline === disc.id ? ' active' : ''}`);
    btn.type = 'button';
    btn.appendChild(createDisciplineIconSpan(disc.id));
    const label =
      lang === 'en'
        ? DISCIPLINE_LABELS_EN[disc.id] || disc.label
        : lang === 'ki'
          ? DISCIPLINE_LABELS_KI[disc.id] || disc.label
          : disc.label;
    btn.appendChild(document.createTextNode(label));
    btn.addEventListener('click', () => {
      state.discipline = disc.id;
      renderDisciplineStrip();
      if (state.activeTab === 'home') {
        setActiveTab('agenda');
      } else {
        renderLists();
      }
    });
    els.disciplineStrip.appendChild(btn);
  }
}

function renderOppTypePills() {
  els.oppTypePills.innerHTML = '';
  const lang = normalizeLang(state.settings.language);
  for (const typeObj of OPPORTUNITY_TYPES) {
    const label =
      lang === 'en'
        ? OPP_TYPE_LABELS_EN[typeObj.id] || typeObj.label
        : lang === 'ki'
          ? OPP_TYPE_LABELS_KI[typeObj.id] || typeObj.label
          : typeObj.label;
    const btn = createEl('button', `pill${state.oppType === typeObj.id ? ' active' : ''}`, label);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      state.oppType = t.id;
      renderOppTypePills();
      renderOpportunities();
    });
    els.oppTypePills.appendChild(btn);
  }
}

function buildFavButton(item) {
  const isFav = state.favorites.includes(item.id);
  const btn = createEl('button', `fav-btn${isFav ? ' active' : ''}`);
  btn.type = 'button';
  btn.title = isFav ? 'Quitar de guardados' : 'Guardar en favoritos';
  btn.setAttribute('aria-label', btn.title);
  btn.innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
  btn.addEventListener('click', async (e) => {
    e.stopPropagation();
    const res = await toggleFavorite(item.id);
    state.favorites = res.favorites;
    renderLists();
    if (state.activeDetailItem?.id === item.id) {
      updateModalFavButton(item.id);
    }
  });
  return btn;
}

function buildCard(item, kind) {
  const card = createEl('article', 'card');

  const top = createEl('div', 'card-top');
  const badges = createEl('div', 'badges-row');
  const firstDisc = Array.isArray(item.disciplinas) && item.disciplinas[0];
  card.dataset.disc = firstDisc || 'general';

  const lang = normalizeLang(state.settings.language);
  if (kind === 'oportunidades') {
    const typeLabel =
      (lang === 'en'
        ? OPP_TYPE_LABELS_EN[item.tipo]
        : lang === 'ki'
          ? OPP_TYPE_LABELS_KI[item.tipo]
          : OPPORTUNITY_TYPE_LABELS[item.tipo]) || 'Oportunidad';
    const typeBadge = createEl('span', 'badge badge-accent');
    typeBadge.appendChild(createDisciplineIconSpan(firstDisc || 'general'));
    typeBadge.appendChild(document.createTextNode(typeLabel));
    badges.appendChild(typeBadge);

    const deadline = getDeadlineStatus(item.fecha_cierre);
    const deadlineClass =
      deadline.status === 'urgent'
        ? 'badge badge-urgent'
        : deadline.status === 'soon'
          ? 'badge badge-soon'
          : 'badge';
    badges.appendChild(createEl('span', deadlineClass, deadline.label));
  } else if (kind === 'agenda') {
    const evType = getEventTypeInfo(item);
    const typeBadge = createEl('span', 'badge badge-accent');
    typeBadge.appendChild(createEventTypeIconSpan(evType));
    typeBadge.appendChild(document.createTextNode(evType.label));
    badges.appendChild(typeBadge);
    if (item.ciudad) {
      badges.appendChild(createEl('span', 'badge', item.ciudad));
    }
  } else {
    if (firstDisc) {
      const discLabel =
        (lang === 'en'
          ? DISCIPLINE_LABELS_EN[firstDisc]
          : lang === 'ki'
            ? DISCIPLINE_LABELS_KI[firstDisc]
            : DISCIPLINE_LABELS[firstDisc]) || firstDisc;
      const discBadge = createEl('span', 'badge badge-accent');
      discBadge.appendChild(createDisciplineIconSpan(firstDisc));
      discBadge.appendChild(document.createTextNode(discLabel));
      badges.appendChild(discBadge);
    }
    if (item.ciudad) {
      badges.appendChild(createEl('span', 'badge', item.ciudad));
    }
  }

  top.appendChild(badges);
  top.appendChild(buildFavButton(item));
  card.appendChild(top);

  const titleText =
    lang === 'en'
      ? item.titulo_en || getCachedTranslation(item.titulo, 'en') || item.titulo
      : lang === 'ki'
        ? getCachedTranslation(item.titulo, 'ki') || item.titulo
        : item.titulo;
  const titleEl = createEl('h3', 'card-title', titleText);
  card.appendChild(titleEl);
  if (lang !== 'es' && !(lang === 'en' && item.titulo_en)) {
    bindTranslatedText(titleEl, item.titulo, lang);
  }

  const metaParts = [];
  const sourceName = item.fuente || item.institucion;
  if (sourceName) metaParts.push(`${t('sourcePrefix', lang)}: ${sourceName}`);
  if (kind === 'oportunidades' && item.fecha_cierre) {
    metaParts.push(`${t('deadlinePrefix', lang)}: ${formatShortDate(item.fecha_cierre)}`);
  } else if (kind === 'agenda' && item.fecha_inicio) {
    metaParts.push(`${formatShortDate(item.fecha_inicio)}${item.hora ? ` · ${item.hora}` : ''}`);
  } else if (kind === 'noticias' && item.fecha) {
    metaParts.push(formatShortDate(item.fecha));
  } else if (kind === 'servicios' && item.contacto) {
    metaParts.push(item.contacto);
  }
  if (metaParts.length > 0) {
    const metaEl = createEl('div', 'card-meta');
    const logoSrc = getInstitutionLogoSrc(item);
    if (logoSrc) {
      metaEl.appendChild(createInstitutionAvatarEl(item, sourceName, 'indigo', 'card-inst-logo'));
    }
    metaEl.appendChild(document.createTextNode(metaParts.join(' · ')));
    card.appendChild(metaEl);
  }

  if (item.resumen) {
    const summaryText =
      lang === 'en'
        ? item.resumen_en || getCachedTranslation(item.resumen, 'en') || item.resumen
        : lang === 'ki'
          ? getCachedTranslation(item.resumen, 'ki') || item.resumen
          : item.resumen;
    const summaryEl = createEl('p', 'card-summary', summaryText);
    card.appendChild(summaryEl);
    if (lang !== 'es' && !(lang === 'en' && item.resumen_en)) {
      bindTranslatedText(summaryEl, item.resumen, lang);
    }
  }

  const actions = createEl('div', 'card-actions');
  if (item.monto_o_beneficio) {
    actions.appendChild(createEl('span', 'card-highlight-val', item.monto_o_beneficio));
  } else if (item.precio) {
    actions.appendChild(createEl('span', 'card-highlight-val', item.precio));
  }

  const btns = createEl('div', 'card-btns');
  const detailBtn = createEl('button', 'btn-secondary', t('readMoreAudio', lang));
  detailBtn.type = 'button';
  detailBtn.addEventListener('click', () => openDetailModal(item, kind));
  btns.appendChild(detailBtn);

  const gcalUrl = buildGoogleCalendarUrl(item);
  if (els.modalGoogleCalBtn) {
    if (gcalUrl) {
      els.modalGoogleCalBtn.href = gcalUrl;
      els.modalGoogleCalBtn.hidden = false;
    } else {
      els.modalGoogleCalBtn.hidden = true;
    }
  }
  if (els.modalIcsBtn) {
    if (item.fecha_inicio || item.fecha_cierre) {
      els.modalIcsBtn.hidden = false;
      els.modalIcsBtn.onclick = () => downloadIcsFile(`${item.id || 'evento'}.ics`, [item]);
    } else {
      els.modalIcsBtn.hidden = true;
      els.modalIcsBtn.onclick = null;
    }
  }

  if (item.url_oficial) {
    const link = createEl('a', 'btn-primary', t('openOfficial', lang));
    link.href = item.url_oficial;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    btns.appendChild(link);
  }

  actions.appendChild(btns);
  card.appendChild(actions);

  return card;
}

function renderOpportunities() {
  const filtered = filterOpportunities(state.feed.oportunidades, {
    query: state.query,
    discipline: state.discipline,
    type: state.oppType,
    city: state.city,
    favoritesOnly: state.favoritesOnly,
    favorites: state.favorites,
  });

  els.oppsCount.textContent = String(filtered.length);
  els.oppsList.innerHTML = '';

  if (filtered.length === 0) {
    els.oppsList.appendChild(
      buildEmptyState('No hay becas o fondos que coincidan con estos filtros.')
    );
    return;
  }

  for (const item of filtered) {
    els.oppsList.appendChild(buildCard(item, 'oportunidades'));
  }
}

const PUBLIC_ICS_URL = 'https://pavelecKun.github.io/chrometools/radar-cultural-ec/data/agenda.ics';

function toIcsDate(iso) {
  return String(iso || '').replace(/-/g, '');
}

function addOneDayIso(iso) {
  const [y, m, d] = String(iso).split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  return dt.toISOString().slice(0, 10);
}

function escapeIcsText(val) {
  return String(val || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, ' ')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function buildIcsContent(evList) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Musicantes Ecuador//Radar Cultural EC//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Radar Cultural Ecuador — Musicantes',
    'X-WR-TIMEZONE:America/Guayaquil',
  ];
  for (const ev of evList) {
    const startIso = ev.fecha_inicio || ev.fecha_cierre;
    if (!startIso || !/^\d{4}-\d{2}-\d{2}$/.test(startIso)) continue;
    const endRaw = ev.fecha_cierre && /^\d{4}-\d{2}-\d{2}$/.test(ev.fecha_cierre) && ev.fecha_cierre >= startIso
      ? ev.fecha_cierre
      : startIso;
    const endExclusive = addOneDayIso(endRaw);
    const location = [ev.lugar, ev.ciudad].filter(Boolean).join(' · ');
    const desc = [ev.institucion, ev.hora, ev.precio, ev.resumen, ev.url_oficial].filter(Boolean).join(' | ');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${ev.id || `${startIso}-${Math.random().toString(36).slice(2, 8)}`}@musicantesec.com`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${toIcsDate(startIso)}`,
      `DTEND;VALUE=DATE:${toIcsDate(endExclusive)}`,
      `SUMMARY:${escapeIcsText(ev.titulo || 'Evento cultural')}`,
      ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
      ...(desc ? [`DESCRIPTION:${escapeIcsText(desc)}`] : []),
      ...(ev.url_oficial ? [`URL:${ev.url_oficial}`] : []),
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

function downloadIcsFile(filename, evList) {
  const blob = new Blob([buildIcsContent(evList)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildGoogleCalendarUrl(item) {
  const startIso = item.fecha_inicio || item.fecha_cierre;
  if (!startIso) return null;
  const endRaw = item.fecha_cierre && item.fecha_cierre >= startIso ? item.fecha_cierre : startIso;
  const dates = `${toIcsDate(startIso)}/${toIcsDate(addOneDayIso(endRaw))}`;
  const details = [item.institucion, item.hora, item.resumen, item.url_oficial].filter(Boolean).join('\n');
  const location = [item.lugar, item.ciudad].filter(Boolean).join(', ');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: item.titulo || 'Evento cultural',
    dates,
    details,
    location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function toIsoDay(year, monthZeroBased, day) {
  const mm = String(monthZeroBased + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function eventOccursOnDay(item, isoDay) {
  const start = item.fecha_inicio;
  if (!start) return false;
  const end = item.fecha_cierre || start;
  return isoDay >= start && isoDay <= end;
}

function renderAgendaCalendar(items) {
  const cal = els.agendaCalendar;
  if (!cal) return;
  cal.innerHTML = '';

  const lang = state.settings.language === 'en' ? 'en' : 'es';
  const year = state.calendarYear;
  const month = state.calendarMonth;
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7; // Lunes = 0

  const monthLabel = firstDay.toLocaleDateString(lang === 'en' ? 'en-US' : 'es-EC', {
    month: 'long',
    year: 'numeric',
  });
  const nav = createEl('div', 'calendar-nav');
  const prevBtn = createEl('button', 'icon-btn cal-nav-btn', '‹');
  prevBtn.type = 'button';
  prevBtn.setAttribute('aria-label', lang === 'en' ? 'Previous month' : 'Mes anterior');
  prevBtn.addEventListener('click', () => {
    const d = new Date(year, month - 1, 1);
    state.calendarYear = d.getFullYear();
    state.calendarMonth = d.getMonth();
    state.selectedDayIso = null;
    renderMainSection();
  });

  const title = createEl('span', 'calendar-month-label', monthLabel);

  const todayBtn = createEl('button', 'btn-secondary cal-today-btn', t('todayLabel', lang));
  todayBtn.type = 'button';
  todayBtn.addEventListener('click', () => {
    const now = new Date();
    state.calendarYear = now.getFullYear();
    state.calendarMonth = now.getMonth();
    state.selectedDayIso = toIsoDay(now.getFullYear(), now.getMonth(), now.getDate());
    renderMainSection();
  });

  const nextBtn = createEl('button', 'icon-btn cal-nav-btn', '›');
  nextBtn.type = 'button';
  nextBtn.setAttribute('aria-label', 'Mes siguiente');
  nextBtn.addEventListener('click', () => {
    const d = new Date(year, month + 1, 1);
    state.calendarYear = d.getFullYear();
    state.calendarMonth = d.getMonth();
    state.selectedDayIso = null;
    renderMainSection();
  });

  const rightNav = createEl('div', 'cal-nav-actions');
  const subIcsBtn = createEl('button', 'btn-secondary cal-today-btn', 'URL .ics');
  subIcsBtn.type = 'button';
  subIcsBtn.title = `Copiar enlace de suscripción .ics para Google Calendar / teléfono (${PUBLIC_ICS_URL})`;
  subIcsBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(PUBLIC_ICS_URL);
      subIcsBtn.textContent = lang === 'en' ? 'URL copied!' : '¡URL copiada!';
    } catch {
      downloadIcsFile('radar-cultural-ec-agenda.ics', items);
      subIcsBtn.textContent = '.ics ↓';
    }
    setTimeout(() => {
      subIcsBtn.textContent = 'URL .ics';
    }, 2200);
  });

  const dlIcsBtn = createEl('button', 'btn-secondary cal-today-btn', '.ics ↓');
  dlIcsBtn.type = 'button';
  dlIcsBtn.title = lang === 'en' ? 'Download calendar .ics file' : 'Descargar calendario .ics';
  dlIcsBtn.addEventListener('click', () => {
    downloadIcsFile('radar-cultural-ec-agenda.ics', items);
  });

  rightNav.appendChild(subIcsBtn);
  rightNav.appendChild(dlIcsBtn);
  rightNav.appendChild(todayBtn);
  rightNav.appendChild(prevBtn);
  rightNav.appendChild(nextBtn);
  nav.appendChild(title);
  nav.appendChild(rightNav);
  cal.appendChild(nav);

  const weekdays =
    lang === 'en'
      ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
      : ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const grid = createEl('div', 'calendar-grid');
  for (const wd of weekdays) {
    grid.appendChild(createEl('div', 'cal-weekday', wd));
  }

  for (let i = 0; i < startOffset; i++) {
    grid.appendChild(createEl('div', 'cal-day is-empty'));
  }

  const now = new Date();
  const todayIso = toIsoDay(now.getFullYear(), now.getMonth(), now.getDate());

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toIsoDay(year, month, day);
    const dayEvents = items.filter((ev) => eventOccursOnDay(ev, iso));
    const cell = createEl(
      'div',
      `cal-day${iso === todayIso ? ' is-today' : ''}${state.selectedDayIso === iso ? ' is-selected' : ''}${dayEvents.length > 0 ? ' has-events' : ''}`
    );

    const numBtn = createEl('button', 'cal-day-num', String(day));
    numBtn.type = 'button';
    numBtn.addEventListener('click', () => {
      state.selectedDayIso = state.selectedDayIso === iso ? null : iso;
      renderMainSection();
    });
    cell.appendChild(numBtn);

    if (dayEvents.length > 0) {
      const chipsWrap = createEl('div', 'cal-chips');
      for (const ev of dayEvents.slice(0, 2)) {
        const evType = getEventTypeInfo(ev);
        const chip = createEl('button', 'cal-event-chip');
        chip.type = 'button';
        chip.title = `${evType.label}: ${ev.titulo}`;
        chip.appendChild(createEventTypeIconSpan(evType));
        chip.appendChild(createEl('span', 'cal-event-text', ev.titulo));
        chip.addEventListener('click', (e) => {
          e.stopPropagation();
          openDetailModal(ev, 'agenda');
        });
        chipsWrap.appendChild(chip);
      }
      if (dayEvents.length > 2) {
        chipsWrap.appendChild(createEl('span', 'cal-more', `+${dayEvents.length - 2} más`));
      }
      cell.appendChild(chipsWrap);
    }

    grid.appendChild(cell);
  }

  cal.appendChild(grid);
}

function timelineAccentFor(item) {
  const evType = getEventTypeInfo(item);
  if (evType.id === 'admision') return 'violet';
  if (evType.id === 'concierto') return 'rose';
  if (evType.id === 'danza') return 'amber';
  if (evType.id === 'artes_plasticas' || evType.id === 'instalacion') return 'sky';
  return 'emerald';
}

function initialsOf(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function renderAgendaTimeline(items) {
  const container = els.agendaTimeline;
  if (!container) return;
  container.innerHTML = '';

  const TIMELINE_START = new Date(2026, 10, 2); // 2026-11-02
  const SPAN_WEEKS = 16;
  const MS_DAY = 86_400_000;
  const MS_WEEK = 7 * MS_DAY;
  const now = new Date();
  const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const datedItems = items
    .filter((it) => it.fecha_inicio)
    .map((it) => {
      const startDt = new Date(`${it.fecha_inicio}T00:00:00`);
      const endDt = new Date(`${it.fecha_cierre || it.fecha_inicio}T00:00:00`);
      const rawStartWeeks = (startDt.getTime() - TIMELINE_START.getTime()) / MS_WEEK;
      const rawDurWeeks = Math.max(0.35, (endDt.getTime() - startDt.getTime() + MS_DAY) / MS_WEEK);
      const start = Math.max(0, Math.min(rawStartWeeks, SPAN_WEEKS - 0.5));
      const duration = Math.max(0.5, Math.min(rawDurWeeks, SPAN_WEEKS - start));

      let progress = 0;
      let status = 'Próximo';
      if (todayLocal > endDt) {
        progress = 100;
        status = 'Realizado';
      } else if (todayLocal >= startDt && todayLocal <= endDt) {
        const totalMs = Math.max(MS_DAY, endDt.getTime() - startDt.getTime() + MS_DAY);
        progress = Math.min(95, Math.max(15, Math.round(((todayLocal.getTime() - startDt.getTime() + MS_DAY) / totalMs) * 100)));
        status = 'En curso';
      }

      return {
        raw: it,
        id: it.id,
        title: it.titulo,
        owner: it.institucion || it.fuente || 'Agenda EC',
        start,
        duration,
        progress,
        status,
        accent: timelineAccentFor(it),
        milestone: !it.fecha_cierre || it.fecha_cierre === it.fecha_inicio,
        rangeText:
          it.fecha_cierre && it.fecha_cierre !== it.fecha_inicio
            ? `${formatShortDate(it.fecha_inicio)} – ${formatShortDate(it.fecha_cierre)}`
            : formatShortDate(it.fecha_inicio),
        daysCount: Math.max(1, Math.round((endDt.getTime() - startDt.getTime()) / MS_DAY) + 1),
      };
    });

  if (datedItems.length === 0) {
    container.appendChild(buildEmptyState('No hay eventos con fecha en este rango.'));
    return;
  }

  if (!state.timelineSelectedId || !datedItems.some((d) => d.id === state.timelineSelectedId)) {
    state.timelineSelectedId = datedItems[0].id;
  }

  const lang = state.settings.language === 'en' ? 'en' : 'es';
  const header = createEl('div', 'tl-header');
  const headLeft = createEl('div', 'tl-head-copy');
  headLeft.appendChild(createEl('h3', 'tl-title', t('tlTitle', lang)));
  headLeft.appendChild(createEl('p', 'tl-sub', t('tlSubtitle', lang)));

  const zoomGroup = createEl('div', 'tl-zoom-group');
  zoomGroup.setAttribute('role', 'radiogroup');
  zoomGroup.setAttribute('aria-label', lang === 'en' ? 'Time scale' : 'Escala de tiempo');
  for (const opt of [
    { id: 'days', label: t('tlZoomDays', lang) },
    { id: 'weeks', label: t('tlZoomWeeks', lang) },
    { id: 'months', label: t('tlZoomMonths', lang) },
  ]) {
    const zBtn = createEl(
      'button',
      `tl-zoom-btn${state.timelineZoom === opt.id ? ' active' : ''}`,
      opt.label
    );
    zBtn.type = 'button';
    zBtn.setAttribute('role', 'radio');
    zBtn.setAttribute('aria-checked', String(state.timelineZoom === opt.id));
    zBtn.addEventListener('click', () => {
      state.timelineZoom = opt.id;
      if (opt.id === 'days') state.timelineColWidth = Math.max(state.timelineColWidth, 190);
      else if (opt.id === 'weeks') state.timelineColWidth = 132;
      else state.timelineColWidth = 72;
      renderAgendaTimeline(items);
    });
    zoomGroup.appendChild(zBtn);
  }

  const zoomControls = createEl('div', 'tl-zoom-controls');
  const zoomOutBtn = createEl('button', 'icon-btn tl-zoom-step', '−');
  zoomOutBtn.type = 'button';
  zoomOutBtn.title = 'Alejar línea de tiempo';
  zoomOutBtn.addEventListener('click', () => {
    state.timelineColWidth = Math.max(40, state.timelineColWidth - 28);
    renderAgendaTimeline(items);
  });
  const zoomInBtn = createEl('button', 'icon-btn tl-zoom-step', '+');
  zoomInBtn.type = 'button';
  zoomInBtn.title = 'Acercar evento y agrandar espacio de fechas';
  zoomInBtn.addEventListener('click', () => {
    state.timelineColWidth = Math.min(360, state.timelineColWidth + 32);
    renderAgendaTimeline(items);
  });
  zoomControls.appendChild(zoomOutBtn);
  zoomControls.appendChild(zoomGroup);
  zoomControls.appendChild(zoomInBtn);

  header.appendChild(headLeft);
  header.appendChild(zoomControls);
  container.appendChild(header);

  // Scroller bidimensional (cabecera de fechas y columna izquierda fijas)
  const scrollWrap = createEl('div', 'tl-scroll-wrap');
  const colW = state.timelineColWidth || 132;
  const minWidth = 230 + SPAN_WEEKS * colW;
  const canvas = createEl('div', 'tl-canvas');
  canvas.style.minWidth = `${minWidth}px`;

  // Columna izquierda de nombres + área de barras
  const body = createEl('div', 'tl-body');
  const leftCol = createEl('div', 'tl-left-col');
  leftCol.appendChild(createEl('div', 'tl-col-head', t('tlColHead', lang)));

  const rightCol = createEl('div', 'tl-right-col');
  const scaleHead = createEl('div', 'tl-scale-head');
  scaleHead.style.gridTemplateColumns = `repeat(${SPAN_WEEKS}, minmax(0, 1fr))`;

  const dateLoc = lang === 'en' ? 'en-US' : 'es-EC';
  for (let i = 0; i < SPAN_WEEKS; i++) {
    const dt = new Date(TIMELINE_START.getTime() + i * MS_WEEK);
    const endDt = new Date(dt.getTime() + 6 * MS_DAY);
    const prev = i > 0 ? new Date(TIMELINE_START.getTime() + (i - 1) * MS_WEEK) : null;
    const isMonthStart = !prev || prev.getMonth() !== dt.getMonth();
    const label =
      state.timelineZoom === 'days'
        ? `${dt.toLocaleDateString(dateLoc, { day: 'numeric', month: 'short' })} – ${endDt.toLocaleDateString(dateLoc, { day: 'numeric' })}`
        : state.timelineZoom === 'weeks'
          ? dt.toLocaleDateString(dateLoc, { day: 'numeric', month: 'short' })
          : isMonthStart
            ? dt.toLocaleDateString(dateLoc, { month: 'short', year: '2-digit' })
            : '';
    const cell = createEl('div', 'tl-scale-cell');
    cell.appendChild(createEl('span', 'tl-scale-label', label));
    scaleHead.appendChild(cell);
  }
  rightCol.appendChild(scaleHead);

  const tracks = createEl('div', 'tl-tracks');
  const gridBg = createEl('div', 'tl-grid-bg');
  gridBg.style.gridTemplateColumns = `repeat(${SPAN_WEEKS}, minmax(0, 1fr))`;
  for (let i = 0; i < SPAN_WEEKS; i++) {
    gridBg.appendChild(createEl('div', 'tl-grid-line'));
  }
  tracks.appendChild(gridBg);

  const rowEls = new Map();
  const barEls = new Map();
  let detailSlot = null;

  function renderDetailSlot(active) {
    if (!detailSlot) return;
    detailSlot.replaceChildren();
    if (!active) return;

    const detailTop = createEl('div', 'tl-detail-top');
    const detailTitleWrap = createEl('div', 'tl-detail-title-wrap');
    detailTitleWrap.appendChild(createEl('span', `tl-dot tl-accent-${active.accent}`));
    const detTitleEl = createEl('h4', 'tl-detail-title', active.title);
    bindTranslatedText(detTitleEl, active.title, lang);
    detailTitleWrap.appendChild(detTitleEl);
    detailTop.appendChild(detailTitleWrap);
    const statusMap = {
      'En curso': t('ongoing', lang),
      Finalizado: t('ended', lang),
      Próximo: t('upcoming', lang),
    };
    detailTop.appendChild(createEl('span', 'badge', statusMap[active.status] || active.status));
    detailSlot.appendChild(detailTop);

    const detailGrid = createEl('div', 'tl-detail-grid');
    detailGrid.appendChild(createEl('span', 'tl-detail-meta', active.owner));
    detailGrid.appendChild(createEl('span', 'tl-detail-meta', active.rangeText));
    detailGrid.appendChild(
      createEl(
        'span',
        'tl-detail-meta',
        active.daysCount === 1
          ? `1 ${t('daySingular', lang)}`
          : `${active.daysCount} ${t('dayPlural', lang)}`
      )
    );
    if (active.raw?.hora) {
      detailGrid.appendChild(createEl('span', 'tl-detail-meta', active.raw.hora));
    }
    if (active.raw?.lugar) {
      detailGrid.appendChild(createEl('span', 'tl-detail-meta', active.raw.lugar));
    }
    detailSlot.appendChild(detailGrid);

    if (active.raw?.resumen) {
      const detSumEl = createEl('p', 'tl-detail-summary', active.raw.resumen);
      bindTranslatedText(detSumEl, active.raw.resumen, lang);
      detailSlot.appendChild(detSumEl);
    }

    const detailActions = createEl('div', 'tl-detail-actions');
    detailActions.appendChild(createEl('span', 'tl-detail-hint', t('tlHint', lang)));
    const openBtn = createEl('button', 'btn-primary', t('readMoreAudio', lang));
    openBtn.type = 'button';
    openBtn.addEventListener('click', () => openDetailModal(active.raw, 'agenda'));
    detailActions.appendChild(openBtn);
    detailSlot.appendChild(detailActions);
  }

  function selectTimelineItem(itemId) {
    state.timelineSelectedId = itemId;
    for (const [id, rEl] of rowEls.entries()) {
      rEl.classList.toggle('is-selected', id === itemId);
    }
    for (const [id, bEl] of barEls.entries()) {
      const isSel = id === itemId;
      bEl.classList.toggle('is-selected', isSel);
      bEl.setAttribute('aria-pressed', String(isSel));
    }
    const nextActive = datedItems.find((d) => d.id === itemId);
    if (nextActive) renderDetailSlot(nextActive);
  }

  for (const item of datedItems) {
    const selected = item.id === state.timelineSelectedId;
    // Celda izquierda (1 clic muestra abajo; doble clic abre pop-up)
    const rowLabel = createEl('button', `tl-row-label${selected ? ' is-selected' : ''}`);
    rowLabel.type = 'button';
    rowLabel.title = item.title;
    rowLabel.addEventListener('click', () => selectTimelineItem(item.id));
    rowLabel.addEventListener('dblclick', () => {
      selectTimelineItem(item.id);
      openDetailModal(item.raw, 'agenda');
    });
    rowEls.set(item.id, rowLabel);
    const titleRow = createEl('div', 'tl-row-title-wrap');
    titleRow.appendChild(createEl('span', `tl-dot tl-accent-${item.accent}`));
    const rowTitleEl = createEl('span', 'tl-row-title', item.title);
    bindTranslatedText(rowTitleEl, item.title, lang);
    titleRow.appendChild(rowTitleEl);
    rowLabel.appendChild(titleRow);

    const ownerRow = createEl('div', 'tl-row-owner');
    ownerRow.appendChild(createInstitutionAvatarEl(item.raw, item.owner, item.accent));
    ownerRow.appendChild(createEl('span', 'tl-owner-text', item.owner));
    rowLabel.appendChild(ownerRow);
    leftCol.appendChild(rowLabel);

    // Pista derecha + barra
    const trackRow = createEl('div', 'tl-track-row');
    const leftPct = (item.start / SPAN_WEEKS) * 100;
    const widthPct = (item.duration / SPAN_WEEKS) * 100;

    const bar = createEl(
      'button',
      `tl-bar tl-accent-${item.accent}${selected ? ' is-selected' : ''}`
    );
    bar.type = 'button';
    bar.style.left = `calc(${leftPct}% + 2px)`;
    bar.style.width = `calc(${widthPct}% - 4px)`;
    bar.setAttribute('aria-pressed', String(selected));
    bar.setAttribute('aria-label', `${item.title}, ${item.rangeText}`);

    const fill = createEl('span', 'tl-bar-fill');
    fill.style.width = `${item.progress}%`;
    bar.appendChild(fill);
    const barTextEl = createEl('span', 'tl-bar-text', item.title);
    bindTranslatedText(barTextEl, item.title, lang);
    bar.appendChild(barTextEl);
    if (item.milestone) {
      bar.appendChild(createEl('span', 'tl-milestone-diamond'));
    }

    bar.addEventListener('click', () => selectTimelineItem(item.id));
    bar.addEventListener('dblclick', () => {
      selectTimelineItem(item.id);
      openDetailModal(item.raw, 'agenda');
    });
    bar.addEventListener('keydown', (e) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const idx = datedItems.findIndex((x) => x.id === item.id);
      let nextIdx = idx;
      if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = datedItems.length - 1;
      else nextIdx = (idx + (e.key === 'ArrowDown' ? 1 : -1) + datedItems.length) % datedItems.length;
      state.timelineSelectedId = datedItems[nextIdx].id;
      renderAgendaTimeline(items);
      els.agendaTimeline.querySelector('.tl-bar.is-selected')?.focus();
    });

    barEls.set(item.id, bar);
    trackRow.appendChild(bar);
    tracks.appendChild(trackRow);
  }

  // Marcador vertical de Hoy
  const todayOffset = (todayLocal.getTime() - TIMELINE_START.getTime()) / MS_WEEK;
  if (todayOffset >= 0 && todayOffset <= SPAN_WEEKS) {
    const marker = createEl('div', 'tl-today-line');
    marker.style.left = `${(todayOffset / SPAN_WEEKS) * 100}%`;
    marker.appendChild(createEl('span', 'tl-today-pill', t('todayLabel', lang)));
    tracks.appendChild(marker);
  }

  rightCol.appendChild(tracks);
  body.appendChild(leftCol);
  body.appendChild(rightCol);
  canvas.appendChild(body);
  scrollWrap.appendChild(canvas);
  container.appendChild(scrollWrap);

  // Panel de detalle inferior del elemento seleccionado
  const active = datedItems.find((d) => d.id === state.timelineSelectedId) || datedItems[0];
  if (active) {
    detailSlot = createEl('div', 'tl-detail-card');
    renderDetailSlot(active);
    container.appendChild(detailSlot);
  }
}

function updateHomeBentoCounts() {
  const lang = normalizeLang(state.settings.language);
  const agCount = (state.feed.agenda || []).length;
  const oppCount = (state.feed.oportunidades || []).length;
  const newsCount = (state.feed.noticias || []).length;
  const srvCount = (state.feed.servicios || []).length;

  if (lang === 'ki') {
    if (els.bentoStatAgenda) els.bentoStatAgenda.textContent = `${agCount} ruraykuna`;
    if (els.bentoStatOpps) els.bentoStatOpps.textContent = `${oppCount} yanapaykuna`;
    if (els.bentoStatServices) els.bentoStatServices.textContent = `${srvCount} yachaywasikuna`;
    if (els.bentoCountAgenda) {
      els.bentoCountAgenda.textContent = `${agCount} ruraykuna · Pachakuyuk, pacha ñan`;
    }
    if (els.bentoCountOpps) els.bentoCountOpps.textContent = `${oppCount} kayaykuna`;
    if (els.bentoCountNoticias) els.bentoCountNoticias.textContent = `${newsCount} willaykuna`;
    if (els.bentoCountServicios) {
      els.bentoCountServicios.textContent = `${srvCount} hatun yachaywasikuna, taki wasikuna`;
    }
    return;
  }

  if (lang === 'en') {
    if (els.bentoStatAgenda) els.bentoStatAgenda.textContent = `${agCount} events`;
    if (els.bentoStatOpps) els.bentoStatOpps.textContent = `${oppCount} grants & funds`;
    if (els.bentoStatServices) els.bentoStatServices.textContent = `${srvCount} institutions`;
    if (els.bentoCountAgenda) {
      els.bentoCountAgenda.textContent = `${agCount} events · Calendar & timeline`;
    }
    if (els.bentoCountOpps) els.bentoCountOpps.textContent = `${oppCount} open calls`;
    if (els.bentoCountNoticias) els.bentoCountNoticias.textContent = `${newsCount} cultural articles`;
    if (els.bentoCountServicios) {
      els.bentoCountServicios.textContent = `${srvCount} universities, conservatories & academies`;
    }
    return;
  }

  if (els.bentoStatAgenda) els.bentoStatAgenda.textContent = `${agCount} eventos`;
  if (els.bentoStatOpps) els.bentoStatOpps.textContent = `${oppCount} becas y fondos`;
  if (els.bentoStatServices) els.bentoStatServices.textContent = `${srvCount} instituciones`;
  if (els.bentoCountAgenda) {
    els.bentoCountAgenda.textContent = `${agCount} eventos · Calendario y línea de tiempo`;
  }
  if (els.bentoCountOpps) els.bentoCountOpps.textContent = `${oppCount} convocatorias abiertas`;
  if (els.bentoCountNoticias) els.bentoCountNoticias.textContent = `${newsCount} publicaciones culturales`;
  if (els.bentoCountServicios) {
    els.bentoCountServicios.textContent = `${srvCount} universidades, conservatorios y ONGs`;
  }
}

function setActiveTab(tabId) {
  state.activeTab = tabId || 'home';
  if (state.activeTab !== 'agenda') {
    state.selectedDayIso = null;
  }
  if (els.primaryTabs) {
    for (const el of els.primaryTabs.querySelectorAll('.tab-btn')) {
      el.classList.toggle('active', el.dataset.tab === state.activeTab);
    }
  }
  renderLists();
}

function renderMainSection() {
  const lang = state.settings.language === 'en' ? 'en' : 'es';
  const activeKey = state.activeTab;

  const titles = {
    noticias: t('tabNoticias', lang),
    agenda: t('tabAgenda', lang),
    servicios: t('tabServicios', lang),
  };

  els.mainSectionTitle.textContent = titles[activeKey] || t('tabAgenda', lang);

  const items = filterGenericItems(state.feed[activeKey] || [], {
    query: state.query,
    discipline: state.discipline,
    city: state.city,
    favoritesOnly: state.favoritesOnly,
    favorites: state.favorites,
  });

  const isAgenda = activeKey === 'agenda';
  if (els.agendaViewToggle) {
    els.agendaViewToggle.hidden = !isAgenda;
  }

  if (isAgenda && state.agendaView === 'calendar') {
    els.agendaCalendar.hidden = false;
    if (els.agendaTimeline) els.agendaTimeline.hidden = true;
    els.mainList.hidden = true;
    renderAgendaCalendar(items);
    els.mainCount.textContent = String(items.length);
    return;
  }

  if (isAgenda && state.agendaView === 'timeline') {
    els.agendaCalendar.hidden = true;
    if (els.agendaTimeline) els.agendaTimeline.hidden = false;
    els.mainList.hidden = true;
    renderAgendaTimeline(items);
    els.mainCount.textContent = String(items.length);
    return;
  }

  if (els.agendaCalendar) {
    els.agendaCalendar.hidden = true;
  }
  if (els.agendaTimeline) {
    els.agendaTimeline.hidden = true;
  }
  els.mainList.hidden = false;

  els.mainCount.textContent = String(items.length);
  els.mainList.innerHTML = '';

  if (items.length === 0) {
    els.mainList.appendChild(
      buildEmptyState('No se encontraron resultados en esta sección.')
    );
    return;
  }

  for (const item of items) {
    els.mainList.appendChild(buildCard(item, activeKey));
  }
}

function updateResponsiveVisibility() {
  const full = isFullScreenContext();
  const isSplit = full && state.settings.layoutMode === 'split';
  document.body.classList.toggle('is-fullscreen', full);
  document.body.classList.toggle('is-split-layout', isSplit);

  if (isSplit) {
    if (state.activeTab === 'home' || state.activeTab === 'oportunidades') {
      state.activeTab = 'agenda';
    }
    if (els.primaryTabs) {
      for (const el of els.primaryTabs.querySelectorAll('.tab-btn')) {
        const t = el.dataset.tab;
        el.hidden = t === 'home' || t === 'oportunidades';
        el.classList.toggle('active', t === state.activeTab);
      }
    }
    if (els.homeSection) els.homeSection.hidden = true;
    if (els.oppsSection) els.oppsSection.hidden = false;
    if (els.mainColumn) els.mainColumn.hidden = false;
    return;
  }

  if (els.primaryTabs) {
    for (const el of els.primaryTabs.querySelectorAll('.tab-btn')) {
      el.hidden = false;
      el.classList.toggle('active', el.dataset.tab === state.activeTab);
    }
  }

  const tab = state.activeTab;
  if (els.homeSection) els.homeSection.hidden = tab !== 'home';
  if (els.oppsSection) els.oppsSection.hidden = tab !== 'oportunidades';
  if (els.mainColumn) {
    els.mainColumn.hidden = tab === 'home' || tab === 'oportunidades';
  }
}

function renderLists() {
  updateResponsiveVisibility();
  updateHomeBentoCounts();
  const isSplit = isFullScreenContext() && state.settings.layoutMode === 'split';
  if (isSplit) {
    renderOpportunities();
    renderMainSection();
    return;
  }
  if (state.activeTab === 'oportunidades') {
    renderOpportunities();
  } else if (state.activeTab !== 'home') {
    renderMainSection();
  }
}

function updateModalFavButton(itemId) {
  const isFav = state.favorites.includes(itemId);
  els.modalFavBtn.textContent = isFav ? 'Guardado' : 'Guardar';
}

function openDetailModal(item, kind) {
  state.activeDetailItem = item;
  const lang = normalizeLang(state.settings.language);
  const badgeText =
    kind === 'oportunidades'
      ? (lang === 'en'
          ? OPP_TYPE_LABELS_EN[item.tipo]
          : lang === 'ki'
            ? OPP_TYPE_LABELS_KI[item.tipo]
            : OPPORTUNITY_TYPE_LABELS[item.tipo]) || 'Oportunidad'
      : (item.disciplinas || [])
          .map((d) =>
            (lang === 'en'
              ? DISCIPLINE_LABELS_EN[d]
              : lang === 'ki'
                ? DISCIPLINE_LABELS_KI[d]
                : DISCIPLINE_LABELS[d]) || d
          )
          .join(' · ') || 'Cultura';

  els.modalBadge.textContent = badgeText;
  els.modalTitle.textContent =
    lang === 'en'
      ? item.titulo_en || getCachedTranslation(item.titulo, 'en') || item.titulo
      : lang === 'ki'
        ? getCachedTranslation(item.titulo, 'ki') || item.titulo
        : item.titulo;
  if (lang !== 'es' && !(lang === 'en' && item.titulo_en)) {
    bindTranslatedText(els.modalTitle, item.titulo, lang);
  }

  const meta = [item.institucion || item.fuente, item.ciudad, item.lugar]
    .filter(Boolean)
    .join(' · ');
  els.modalMeta.textContent = meta;

  const bodyParagraphs = [];
  const rawBody = item.contenido || item.resumen || '';
  if (rawBody) {
    for (const chunk of String(rawBody).split(/\n{2,}/)) {
      const clean = chunk.trim();
      if (clean) bodyParagraphs.push(clean);
    }
  }
  if (item.monto_o_beneficio) bodyParagraphs.push(`Beneficio / Monto: ${item.monto_o_beneficio}`);
  if (item.fecha_cierre) bodyParagraphs.push(`Fecha límite: ${formatShortDate(item.fecha_cierre)}`);
  if (item.fecha_inicio) {
    bodyParagraphs.push(
      `Fecha del evento: ${formatShortDate(item.fecha_inicio)}${item.hora ? ` a las ${item.hora}` : ''}`
    );
  }
  if (item.precio) bodyParagraphs.push(`Acceso: ${item.precio}`);
  if (item.contacto) bodyParagraphs.push(`Contacto: ${item.contacto}`);

  stopTts();
  els.modalBody.innerHTML = '';
  const paraElements = [];
  for (const para of bodyParagraphs) {
    const initialText = lang !== 'es' ? getCachedTranslation(para, lang) || para : para;
    const pEl = createEl('p', 'modal-para', initialText);
    els.modalBody.appendChild(pEl);
    paraElements.push(pEl);
    if (lang !== 'es' && !getCachedTranslation(para, lang)) {
      bindTranslatedText(pEl, para, lang);
    }
  }
  const engine = ensureTtsEngine();
  if (engine) {
    engine.setBlocks([els.modalTitle, ...paraElements]);
  }
  updateModalFavButton(item.id);

  const gcalUrl = buildGoogleCalendarUrl(item);
  if (els.modalGoogleCalBtn) {
    if (gcalUrl) {
      els.modalGoogleCalBtn.href = gcalUrl;
      els.modalGoogleCalBtn.hidden = false;
    } else {
      els.modalGoogleCalBtn.hidden = true;
    }
  }
  if (els.modalIcsBtn) {
    if (item.fecha_inicio || item.fecha_cierre) {
      els.modalIcsBtn.hidden = false;
      els.modalIcsBtn.onclick = () => downloadIcsFile(`${item.id || 'evento'}.ics`, [item]);
    } else {
      els.modalIcsBtn.hidden = true;
      els.modalIcsBtn.onclick = null;
    }
  }

  if (item.url_oficial) {
    els.modalOfficialLink.href = item.url_oficial;
    els.modalOfficialLink.style.display = 'inline-flex';
  } else {
    els.modalOfficialLink.style.display = 'none';
  }

  els.detailModal.classList.add('is-open');
  els.detailModal.setAttribute('aria-hidden', 'false');
}

function closeModals() {
  stopTts();
  const activeEl = document.activeElement;
  for (const modal of [els.detailModal, els.settingsModal, els.creditsModal]) {
    if (!modal) continue;
    if (activeEl && modal.contains(activeEl) && typeof activeEl.blur === 'function') {
      activeEl.blur();
    }
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }
  state.activeDetailItem = null;
}

function renderCreditsSources() {
  if (!els.creditsSourcesList) return;
  const sourceMap = new Map();
  const sections = ['oportunidades', 'agenda', 'noticias', 'servicios'];

  for (const sec of sections) {
    for (const item of state.feed[sec] || []) {
      const name = (item.fuente || item.institucion || '').trim();
      if (!name) continue;
      let domain = '';
      try {
        const gcalUrl = buildGoogleCalendarUrl(item);
  if (els.modalGoogleCalBtn) {
    if (gcalUrl) {
      els.modalGoogleCalBtn.href = gcalUrl;
      els.modalGoogleCalBtn.hidden = false;
    } else {
      els.modalGoogleCalBtn.hidden = true;
    }
  }
  if (els.modalIcsBtn) {
    if (item.fecha_inicio || item.fecha_cierre) {
      els.modalIcsBtn.hidden = false;
      els.modalIcsBtn.onclick = () => downloadIcsFile(`${item.id || 'evento'}.ics`, [item]);
    } else {
      els.modalIcsBtn.hidden = true;
      els.modalIcsBtn.onclick = null;
    }
  }

  if (item.url_oficial) {
          domain = new URL(item.url_oficial).hostname.replace(/^www\./, '');
        }
      } catch {
        domain = '';
      }
      const existing = sourceMap.get(name);
      if (existing) {
        existing.count += 1;
      } else {
        sourceMap.set(name, { name, domain, url: item.url_oficial || '', count: 1 });
      }
    }
  }

  const sorted = [...sourceMap.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
  if (els.creditsSourcesCount) {
    els.creditsSourcesCount.textContent = String(sorted.length);
  }
  els.creditsSourcesList.innerHTML = '';

  for (const src of sorted) {
    const chip = createEl('span', 'source-chip', `${src.name} (${src.count})`);
    if (src.domain) chip.title = src.domain;
    els.creditsSourcesList.appendChild(chip);
  }
}

function bindEvents() {
  els.searchInput.addEventListener('input', (e) => {
    state.query = e.target.value;
    if (state.activeTab === 'home' && state.query.trim().length > 0) {
      setActiveTab('agenda');
      return;
    }
    renderLists();
  });

  els.citySelect.addEventListener('change', (e) => {
    state.city = e.target.value;
    if (state.activeTab === 'home' && state.city !== 'all') {
      setActiveTab('agenda');
      return;
    }
    renderLists();
  });

  els.favoritesFilterBtn.addEventListener('click', () => {
    state.favoritesOnly = !state.favoritesOnly;
    els.favoritesFilterBtn.classList.toggle('active', state.favoritesOnly);
    if (state.activeTab === 'home' && state.favoritesOnly) {
      setActiveTab('oportunidades');
      return;
    }
    renderLists();
  });

  els.themeToggleBtn.addEventListener('click', async () => {
    const idx = THEMES.indexOf(state.settings.theme);
    const nextTheme = THEMES[(idx + 1) % THEMES.length];
    state.settings = await saveSettings({ theme: nextTheme });
    applyTheme(nextTheme);
  });

  els.refreshBtn.addEventListener('click', async () => {
    els.syncStatus.textContent = 'Sincronizando con Musicantes...';
    const result = await syncFromServer({ force: true });
    state.feed = result.feed;
    state.settings = await loadSettings();
    updateSyncStatusLabel();
    renderLists();
  });

  els.fullscreenBtn.addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create && chrome.runtime?.getURL) {
      chrome.tabs.create({ url: chrome.runtime.getURL('app/index.html?mode=full') });
    } else {
      window.open('index.html?mode=full', '_blank');
    }
  });

  els.primaryTabs?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tab]');
    if (!btn) return;
    setActiveTab(btn.dataset.tab);
  });

  els.homeSection?.addEventListener('click', (e) => {
    const card = e.target.closest('[data-go-tab]');
    if (!card) return;
    setActiveTab(card.dataset.goTab);
  });

  els.agendaViewToggle?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (!btn) return;
    const view = btn.dataset.view;
    state.agendaView = view === 'calendar' || view === 'timeline' ? view : 'list';
    if (state.agendaView !== 'calendar') state.selectedDayIso = null;
    for (const el of els.agendaViewToggle.querySelectorAll('.view-btn')) {
      el.classList.toggle('active', el === btn);
    }
    renderMainSection();
  });

  els.closeModalBtn.addEventListener('click', closeModals);
  els.detailModal.addEventListener('click', (e) => {
    if (e.target === els.detailModal) closeModals();
  });

  els.modalFavBtn.addEventListener('click', async () => {
    if (!state.activeDetailItem) return;
    const res = await toggleFavorite(state.activeDetailItem.id);
    state.favorites = res.favorites;
    updateModalFavButton(state.activeDetailItem.id);
    renderLists();
  });

  els.langToggleBtn?.addEventListener('click', async () => {
    const order = ['es', 'en', 'ki'];
    const idx = order.indexOf(normalizeLang(state.settings.language));
    const nextLang = order[(idx + 1) % order.length];
    state.settings = await saveSettings({ language: nextLang });
    applyLanguage(nextLang);
  });

  els.settingsBtn.addEventListener('click', () => {
    els.openModeSelect.value = state.settings.openMode || 'fullscreen';
    if (els.layoutModeSelect) {
      els.layoutModeSelect.value = state.settings.layoutMode || 'bento';
    }
    if (els.fontScaleSelect) {
      els.fontScaleSelect.value = state.settings.fontScale || 'normal';
    }
    if (els.languageSelect) {
      els.languageSelect.value = state.settings.language || 'es';
    }
    if (els.pixelSnowToggle) {
      els.pixelSnowToggle.checked = state.settings.pixelSnow !== false;
    }
    syncAccentSwitchUI(state.settings.accentColor || 'indigo');
    els.serverUrlInput.value = state.settings.serverUrl || DEFAULT_SERVER_URL;
    els.settingsModal.classList.add('is-open');
    els.settingsModal.setAttribute('aria-hidden', 'false');
  });

  els.accentSwitchGroup?.addEventListener('click', (e) => {
    const btn = e.target.closest('.accent-switch-btn');
    if (!btn) return;
    const chosen = applyAccentColor(btn.dataset.accent);
    syncAccentSwitchUI(chosen);
  });

  els.closeSettingsBtn.addEventListener('click', () => {
    applyAccentColor(state.settings.accentColor || 'indigo');
    closeModals();
  });
  els.settingsModal.addEventListener('click', (e) => {
    if (e.target === els.settingsModal) {
      applyAccentColor(state.settings.accentColor || 'indigo');
      closeModals();
    }
  });

  els.resetServerBtn.addEventListener('click', () => {
    els.openModeSelect.value = 'fullscreen';
    if (els.layoutModeSelect) els.layoutModeSelect.value = 'bento';
    if (els.fontScaleSelect) els.fontScaleSelect.value = 'normal';
    if (els.languageSelect) els.languageSelect.value = 'es';
    if (els.pixelSnowToggle) els.pixelSnowToggle.checked = true;
    applyPixelSnow(true);
    applyAccentColor('indigo');
    syncAccentSwitchUI('indigo');
    els.serverUrlInput.value = DEFAULT_SERVER_URL;
  });

  els.saveServerBtn.addEventListener('click', async () => {
    const openMode = els.openModeSelect.value === 'sidepanel' ? 'sidepanel' : 'fullscreen';
    const layoutMode = els.layoutModeSelect?.value === 'split' ? 'split' : 'bento';
    const fontScale =
      els.fontScaleSelect?.value === 'large' || els.fontScaleSelect?.value === 'xlarge'
        ? els.fontScaleSelect.value
        : 'normal';
    const language = normalizeLang(els.languageSelect?.value);
    const pixelSnow = els.pixelSnowToggle ? Boolean(els.pixelSnowToggle.checked) : true;
    const activeAccentBtn = els.accentSwitchGroup?.querySelector('.accent-switch-btn.active');
    const accentColor = applyAccentColor(activeAccentBtn?.dataset.accent || 'indigo');
    const url = els.serverUrlInput.value.trim() || DEFAULT_SERVER_URL;
    state.settings = await saveSettings({
      openMode,
      layoutMode,
      fontScale,
      accentColor,
      pixelSnow,
      language,
      serverUrl: url,
    });
    applyFontScale(fontScale);
    applyPixelSnow(pixelSnow);
    applyLanguage(language);
    if (layoutMode === 'bento' && state.activeTab === 'agenda') {
      // Mantiene la vista actual sin saltos bruscos
    }
    closeModals();
    els.syncStatus.textContent = 'Sincronizando catálogo...';
    const result = await syncFromServer({ force: true });
    state.feed = result.feed;
    state.settings = await loadSettings();
    updateSyncStatusLabel();
    renderLists();
  });

  const syncSuggestionFields = () => {
    if (!els.sugUrl || !els.sugTipo) return;
    const isGeneral = els.sugTipo.value === 'general';
    els.sugUrl.hidden = isGeneral;
    if (isGeneral) els.sugUrl.value = '';
  };

  els.sugTipo?.addEventListener('change', syncSuggestionFields);

  const openCreditsModal = (focusForm = false) => {
    renderCreditsSources();
    syncSuggestionFields();
    if (els.sugFeedback) els.sugFeedback.hidden = true;
    els.creditsModal.classList.add('is-open');
    els.creditsModal.setAttribute('aria-hidden', 'false');
    if (focusForm && els.suggestionFormBox) {
      setTimeout(() => {
        els.suggestionFormBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        els.sugDetalle?.focus();
      }, 180);
    }
  };

  els.openCreditsBtn?.addEventListener('click', () => openCreditsModal(false));
  els.openSuggestionBtn?.addEventListener('click', () => openCreditsModal(true));
  els.bentoSuggestCard?.addEventListener('click', () => openCreditsModal(true));
  els.settingsSuggestionBtn?.addEventListener('click', () => {
    closeModals();
    openCreditsModal(true);
  });

  els.suggestionForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!els.sugSubmitBtn || !els.sugFeedback) return;
    els.sugSubmitBtn.disabled = true;
    els.sugSubmitBtn.textContent = 'Enviando...';
    els.sugFeedback.hidden = true;
    els.sugFeedback.classList.remove('is-error', 'is-ok');

    try {
      const res = await submitSuggestion({
        tipo: els.sugTipo?.value || 'general',
        ciudad: els.sugCiudad?.value || '',
        url_oficial: els.sugUrl?.value || '',
        detalle: els.sugDetalle?.value || '',
        website: els.sugWebsite?.value || '',
      });
      els.sugFeedback.textContent = res.message || 'Mensaje enviado correctamente.';
      els.sugFeedback.classList.add('is-ok');
      els.sugFeedback.hidden = false;
      els.suggestionForm.reset();
    } catch (err) {
      els.sugFeedback.textContent = err?.message || 'No se pudo enviar. Escríbenos a info@musicantesec.com.';
      els.sugFeedback.classList.add('is-error');
      els.sugFeedback.hidden = false;
    } finally {
      els.sugSubmitBtn.disabled = false;
      els.sugSubmitBtn.textContent = 'Enviar mensaje';
    }
  });

  els.closeCreditsBtn?.addEventListener('click', closeModals);
  els.creditsModal?.addEventListener('click', (e) => {
    if (e.target === els.creditsModal) closeModals();
  });

  if (typeof window.speechSynthesis !== 'undefined') {
    populateTtsVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', populateTtsVoices);
  }

  els.ttsPlayBtn?.addEventListener('click', () => {
    const engine = ensureTtsEngine();
    if (!engine) return;
    if (ttsStatus === 'playing') {
      engine.pause();
    } else if (ttsStatus === 'paused') {
      engine.resume();
    } else {
      engine.voiceName = els.ttsVoiceSelect?.value || '';
      engine.rate = Number(els.ttsRateSelect?.value || 1);
      engine.play(0);
    }
  });

  els.ttsStopBtn?.addEventListener('click', stopTts);

  els.ttsVoiceSelect?.addEventListener('change', (e) => {
    const engine = ensureTtsEngine();
    if (engine) engine.voiceName = e.target.value;
  });

  els.ttsRateSelect?.addEventListener('change', (e) => {
    const engine = ensureTtsEngine();
    if (engine) engine.rate = Number(e.target.value);
  });

  window.addEventListener('resize', updateResponsiveVisibility);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModals();
  });

  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener(async (changes) => {
      if (changes.radar_cultural_favorites) {
        state.favorites = await loadFavorites();
        renderLists();
      }
      if (changes.radar_cultural_feed) {
        state.feed = await loadFeed();
        renderLists();
      }
    });
  }
}

async function init() {
  const [settings, favorites, feed] = await Promise.all([
    loadSettings(),
    loadFavorites(),
    loadFeed(),
  ]);

  state.settings = settings;
  state.favorites = favorites;
  state.feed = feed;

  applyTheme(settings.theme);
  applyFontScale(settings.fontScale);
  applyAccentColor(settings.accentColor);
  applyPixelSnow(settings.pixelSnow);
  applyLanguage(settings.language);
  updateSyncStatusLabel();
  bindEvents();

  // Sincronización silenciosa en segundo plano si la caché expiró
  syncFromServer({ force: false }).then(async (res) => {
    if (res.updated) {
      state.feed = res.feed;
      renderLists();
    }
    state.settings = await loadSettings();
    updateSyncStatusLabel();
  });
}

init();
