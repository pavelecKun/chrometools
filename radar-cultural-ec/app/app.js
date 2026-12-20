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
  syncFromServer,
  toggleFavorite,
} from './storage.js';

const THEMES = ['light', 'sepia', 'dark'];

const state = {
  feed: { oportunidades: [], agenda: [], noticias: [], servicios: [] },
  favorites: [],
  settings: { theme: 'light', serverUrl: DEFAULT_SERVER_URL, lastSyncAt: 0, lastSyncStatus: 'seed' },
  query: '',
  city: 'all',
  discipline: 'all',
  oppType: 'all',
  favoritesOnly: false,
  mobileSection: 'oportunidades',
  desktopFeedTab: 'noticias',
  activeDetailItem: null,
};

const els = {
  syncStatus: document.getElementById('syncStatus'),
  favoritesFilterBtn: document.getElementById('favoritesFilterBtn'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  refreshBtn: document.getElementById('refreshBtn'),
  settingsBtn: document.getElementById('settingsBtn'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  searchInput: document.getElementById('searchInput'),
  citySelect: document.getElementById('citySelect'),
  disciplineStrip: document.getElementById('disciplineStrip'),
  mobileTabs: document.getElementById('mobileTabs'),
  desktopTabs: document.getElementById('desktopTabs'),
  mainColumn: document.getElementById('mainColumn'),
  rightRail: document.getElementById('rightRail'),
  mainSectionTitle: document.getElementById('mainSectionTitle'),
  mainCount: document.getElementById('mainCount'),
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
  modalOfficialLink: document.getElementById('modalOfficialLink'),
  settingsModal: document.getElementById('settingsModal'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  serverUrlInput: document.getElementById('serverUrlInput'),
  resetServerBtn: document.getElementById('resetServerBtn'),
  saveServerBtn: document.getElementById('saveServerBtn'),
};

function isFullScreenContext() {
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'full' || window.innerWidth >= 860;
}

function applyTheme(theme) {
  const valid = THEMES.includes(theme) ? theme : 'light';
  document.documentElement.setAttribute('data-theme', valid);
}

function updateSyncStatusLabel() {
  const { lastSyncAt, lastSyncStatus } = state.settings;
  if (lastSyncStatus === 'ok' && lastSyncAt) {
    const dt = new Date(lastSyncAt);
    const hhmm = dt.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
    els.syncStatus.textContent = `Musicantes · Actualizado ${hhmm}`;
  } else if (lastSyncStatus === 'offline') {
    els.syncStatus.textContent = 'Musicantes · Modo sin conexión (caché local)';
  } else {
    els.syncStatus.textContent = 'Musicantes · Catálogo cultural Ecuador';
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
  for (const disc of DISCIPLINES) {
    const btn = createEl('button', `pill${state.discipline === disc.id ? ' active' : ''}`, disc.label);
    btn.type = 'button';
    btn.addEventListener('click', () => {
      state.discipline = disc.id;
      renderDisciplineStrip();
      renderLists();
    });
    els.disciplineStrip.appendChild(btn);
  }
}

function renderOppTypePills() {
  els.oppTypePills.innerHTML = '';
  for (const t of OPPORTUNITY_TYPES) {
    const btn = createEl('button', `pill${state.oppType === t.id ? ' active' : ''}`, t.label);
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
  const btn = createEl('button', `fav-btn${isFav ? ' active' : ''}`, isFav ? '★' : '☆');
  btn.type = 'button';
  btn.title = isFav ? 'Quitar de guardados' : 'Guardar en favoritos';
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

  if (kind === 'oportunidades') {
    const typeLabel = OPPORTUNITY_TYPE_LABELS[item.tipo] || 'Oportunidad';
    badges.appendChild(createEl('span', 'badge badge-accent', typeLabel));

    const deadline = getDeadlineStatus(item.fecha_cierre);
    const deadlineClass =
      deadline.status === 'urgent'
        ? 'badge badge-urgent'
        : deadline.status === 'soon'
          ? 'badge badge-soon'
          : 'badge';
    badges.appendChild(createEl('span', deadlineClass, deadline.label));
  } else {
    const firstDisc = Array.isArray(item.disciplinas) && item.disciplinas[0];
    if (firstDisc) {
      badges.appendChild(createEl('span', 'badge badge-accent', DISCIPLINE_LABELS[firstDisc] || firstDisc));
    }
    if (item.ciudad) {
      badges.appendChild(createEl('span', 'badge', item.ciudad));
    }
  }

  top.appendChild(badges);
  top.appendChild(buildFavButton(item));
  card.appendChild(top);

  card.appendChild(createEl('h3', 'card-title', item.titulo));

  const metaParts = [];
  if (item.institucion) metaParts.push(item.institucion);
  if (item.fuente) metaParts.push(item.fuente);
  if (kind === 'oportunidades' && item.fecha_cierre) {
    metaParts.push(`Cierre: ${formatShortDate(item.fecha_cierre)}`);
  } else if (kind === 'agenda' && item.fecha_inicio) {
    metaParts.push(`${formatShortDate(item.fecha_inicio)}${item.hora ? ` · ${item.hora}` : ''}`);
  } else if (kind === 'noticias' && item.fecha) {
    metaParts.push(formatShortDate(item.fecha));
  } else if (kind === 'servicios' && item.contacto) {
    metaParts.push(item.contacto);
  }
  if (metaParts.length > 0) {
    card.appendChild(createEl('div', 'card-meta', metaParts.join(' · ')));
  }

  if (item.resumen) {
    card.appendChild(createEl('p', 'card-summary', item.resumen));
  }

  const actions = createEl('div', 'card-actions');
  if (item.monto_o_beneficio) {
    actions.appendChild(createEl('span', 'card-highlight-val', item.monto_o_beneficio));
  } else if (item.precio) {
    actions.appendChild(createEl('span', 'card-highlight-val', item.precio));
  }

  const btns = createEl('div', 'card-btns');
  const detailBtn = createEl('button', 'btn-secondary', 'Leer más');
  detailBtn.type = 'button';
  detailBtn.addEventListener('click', () => openDetailModal(item, kind));
  btns.appendChild(detailBtn);

  if (item.url_oficial) {
    const link = createEl('a', 'btn-primary', 'Fuente ↗');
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
      createEl('div', 'empty-state', 'No hay becas o fondos que coincidan con estos filtros.')
    );
    return;
  }

  for (const item of filtered) {
    els.oppsList.appendChild(buildCard(item, 'oportunidades'));
  }
}

function renderMainSection() {
  const activeKey = isFullScreenContext()
    ? state.desktopFeedTab
    : state.mobileSection === 'oportunidades'
      ? state.desktopFeedTab
      : state.mobileSection;

  const titles = {
    noticias: 'Noticias Culturales',
    agenda: 'Agenda y Cartelera',
    servicios: 'Servicios y Directorio',
  };

  els.mainSectionTitle.textContent = titles[activeKey] || 'Noticias Culturales';

  const items = filterGenericItems(state.feed[activeKey] || [], {
    query: state.query,
    discipline: state.discipline,
    city: state.city,
    favoritesOnly: state.favoritesOnly,
    favorites: state.favorites,
  });

  els.mainCount.textContent = String(items.length);
  els.mainList.innerHTML = '';

  if (items.length === 0) {
    els.mainList.appendChild(
      createEl('div', 'empty-state', 'No se encontraron resultados en esta sección.')
    );
    return;
  }

  for (const item of items) {
    els.mainList.appendChild(buildCard(item, activeKey));
  }
}

function updateResponsiveVisibility() {
  const full = isFullScreenContext();
  document.body.classList.toggle('is-fullscreen', full);

  if (full) {
    els.mainColumn.classList.remove('hidden-mobile');
    els.rightRail.classList.remove('hidden-mobile');
  } else {
    const showOpps = state.mobileSection === 'oportunidades';
    els.rightRail.classList.toggle('hidden-mobile', !showOpps);
    els.mainColumn.classList.toggle('hidden-mobile', showOpps);
  }
}

function renderLists() {
  updateResponsiveVisibility();
  renderOpportunities();
  renderMainSection();
}

function updateModalFavButton(itemId) {
  const isFav = state.favorites.includes(itemId);
  els.modalFavBtn.textContent = isFav ? '★ Guardado' : '☆ Guardar';
}

function openDetailModal(item, kind) {
  state.activeDetailItem = item;
  const badgeText =
    kind === 'oportunidades'
      ? OPPORTUNITY_TYPE_LABELS[item.tipo] || 'Oportunidad'
      : (item.disciplinas || []).map((d) => DISCIPLINE_LABELS[d] || d).join(' · ') || 'Cultura';

  els.modalBadge.textContent = badgeText;
  els.modalTitle.textContent = item.titulo;

  const meta = [item.institucion || item.fuente, item.ciudad, item.lugar]
    .filter(Boolean)
    .join(' · ');
  els.modalMeta.textContent = meta;

  const bodyLines = [];
  if (item.contenido) {
    bodyLines.push(item.contenido);
  } else if (item.resumen) {
    bodyLines.push(item.resumen);
  }
  if (item.monto_o_beneficio) bodyLines.push(`\nBeneficio / Monto: ${item.monto_o_beneficio}`);
  if (item.fecha_cierre) bodyLines.push(`Fecha límite: ${formatShortDate(item.fecha_cierre)}`);
  if (item.fecha_inicio) {
    bodyLines.push(`Fecha del evento: ${formatShortDate(item.fecha_inicio)}${item.hora ? ` a las ${item.hora}` : ''}`);
  }
  if (item.precio) bodyLines.push(`Acceso: ${item.precio}`);
  if (item.contacto) bodyLines.push(`Contacto: ${item.contacto}`);

  els.modalBody.textContent = bodyLines.join('\n');
  updateModalFavButton(item.id);

  if (item.url_oficial) {
    els.modalOfficialLink.href = item.url_oficial;
    els.modalOfficialLink.style.display = 'inline-flex';
  } else {
    els.modalOfficialLink.style.display = 'none';
  }

  els.detailModal.classList.remove('hidden');
}

function closeModals() {
  els.detailModal.classList.add('hidden');
  els.settingsModal.classList.add('hidden');
  state.activeDetailItem = null;
}

function bindEvents() {
  els.searchInput.addEventListener('input', (e) => {
    state.query = e.target.value;
    renderLists();
  });

  els.citySelect.addEventListener('change', (e) => {
    state.city = e.target.value;
    renderLists();
  });

  els.favoritesFilterBtn.addEventListener('click', () => {
    state.favoritesOnly = !state.favoritesOnly;
    els.favoritesFilterBtn.classList.toggle('active', state.favoritesOnly);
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

  els.mobileTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-section]');
    if (!btn) return;
    state.mobileSection = btn.dataset.section;
    for (const el of els.mobileTabs.querySelectorAll('.tab-btn')) {
      el.classList.toggle('active', el === btn);
    }
    renderLists();
  });

  els.desktopTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-feed-tab]');
    if (!btn) return;
    state.desktopFeedTab = btn.dataset.feedTab;
    for (const el of els.desktopTabs.querySelectorAll('.tab-btn')) {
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

  els.settingsBtn.addEventListener('click', () => {
    els.serverUrlInput.value = state.settings.serverUrl || DEFAULT_SERVER_URL;
    els.settingsModal.classList.remove('hidden');
  });

  els.closeSettingsBtn.addEventListener('click', closeModals);
  els.settingsModal.addEventListener('click', (e) => {
    if (e.target === els.settingsModal) closeModals();
  });

  els.resetServerBtn.addEventListener('click', () => {
    els.serverUrlInput.value = DEFAULT_SERVER_URL;
  });

  els.saveServerBtn.addEventListener('click', async () => {
    const url = els.serverUrlInput.value.trim() || DEFAULT_SERVER_URL;
    state.settings = await saveSettings({ serverUrl: url });
    closeModals();
    els.syncStatus.textContent = 'Sincronizando con Musicantes...';
    const result = await syncFromServer({ force: true });
    state.feed = result.feed;
    state.settings = await loadSettings();
    updateSyncStatusLabel();
    renderLists();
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
  updateSyncStatusLabel();
  renderDisciplineStrip();
  renderOppTypePills();
  renderLists();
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
