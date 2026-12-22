document.addEventListener('DOMContentLoaded', () => {
  const fields = ['theme', 'font', 'textAlign', 'playerStyle', 'customBg', 'customText', 'customAccent', 'translateProvider', 'libreTranslateUrl', 'azureKey', 'azureRegion', 'azureVoice', 'googleKey', 'googleVoice', 'customCss', 'searchHighlightStyle'];
  const statusEl = document.getElementById('status');
  const rulesListEl = document.getElementById('rulesList');
  const savedListEl = document.getElementById('savedArticlesList');
  const themeEl = document.getElementById('theme');
  const customThemeFieldsEl = document.getElementById('customThemeFields');
  const customBgEl = document.getElementById('customBg');
  const customTextEl = document.getElementById('customText');
  const customContrastInfoEl = document.getElementById('customContrastInfo');
  let autoRunRules = [];

  function hexToLuminance(hex) {
    const clean = String(hex || '').replace('#', '');
    if (clean.length !== 6) return 0;
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const linearize = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
  }

  function updateCustomContrast() {
    if (!customBgEl || !customTextEl || !customContrastInfoEl) return;
    const l1 = hexToLuminance(customBgEl.value);
    const l2 = hexToLuminance(customTextEl.value);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    const level = ratio >= 7.0 ? 'Cumple WCAG AAA (>= 7.0)' : ratio >= 4.5 ? 'Cumple WCAG AA (>= 4.5)' : 'Contraste insuficiente (menor a AA 4.5:1)';
    customContrastInfoEl.textContent = `Ratio de contraste: ${ratio.toFixed(2)}:1 — ${level}`;
    customContrastInfoEl.classList.toggle('is-error', ratio < 4.5);
  }

  function updateCustomThemeVisibility() {
    if (!themeEl || !customThemeFieldsEl) return;
    const isCustom = themeEl.value === 'custom';
    customThemeFieldsEl.classList.toggle('subcard-hidden', !isCustom);
    if (isCustom) updateCustomContrast();
  }

  themeEl?.addEventListener('change', updateCustomThemeVisibility);
  customBgEl?.addEventListener('input', updateCustomContrast);
  customTextEl?.addEventListener('input', updateCustomContrast);

  chrome.storage.sync.get(
    {
      theme: 'light',
      font: 'sans',
      textAlign: 'left',
      playerStyle: 'classic',
      customBg: '#fcfcfa',
      customText: '#18181b',
      customAccent: '#1d4ed8',
      zenMode: false,
      dyslexiaRuler: false,
      bionicReading: false,
      followTtsLineFocus: true,
      translateProvider: 'google',
      libreTranslateUrl: '',
      autoTranslateEnglish: false,
      azureKey: '',
      azureRegion: 'eastus',
      azureVoice: 'es-CO-SalomeNeural',
      googleKey: '',
      googleVoice: 'es-US-Neural2-A',
      customCss: '',
      autoRunRules: [],
      autoDownloadToFolder: false,
      searchHighlightStyle: 'background',
      searchInterceptCtrlF: true,
      searchIgnoreDiacritics: true,
      searchCaseSensitive: false,
      searchWholeWord: false,
      searchShowMarkers: true
    },
    (items) => {
      fields.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = items[id] || '';
      });
      updateCustomThemeVisibility();
      const autoDlEl = document.getElementById('autoDownloadToFolder');
      if (autoDlEl) {
        autoDlEl.checked = Boolean(items.autoDownloadToFolder);
        autoDlEl.addEventListener('change', (e) => {
          chrome.storage.sync.set({ autoDownloadToFolder: e.target.checked }, () => {
            showStatus(e.target.checked ? 'Auto-descarga activada en Descargas/Lecturas Web/' : 'Auto-descarga desactivada');
          });
        });
      }
      const autoTrEl = document.getElementById('autoTranslateEnglish');
      if (autoTrEl) {
        autoTrEl.checked = Boolean(items.autoTranslateEnglish);
        autoTrEl.addEventListener('change', (e) => {
          chrome.storage.sync.set({ autoTranslateEnglish: e.target.checked }, () => {
            showStatus(e.target.checked ? 'Auto-traducción de inglés activada' : 'Auto-traducción de inglés desactivada');
          });
        });
      }
      const readerCheckboxes = [
        ['zenMode', 'Modo Zen'],
        ['dyslexiaRuler', 'Regla de Dislexia'],
        ['bionicReading', 'Lectura Biónica'],
        ['followTtsLineFocus', 'Seguir lectura con enfoque de líneas'],
        ['searchInterceptCtrlF', 'Reemplazo de Ctrl+F'],
        ['searchIgnoreDiacritics', 'Ignorar tildes'],
        ['searchCaseSensitive', 'Mayúsculas/minúsculas'],
        ['searchWholeWord', 'Palabra completa'],
        ['searchShowMarkers', 'Marcadores en barra de desplazamiento']
      ];
      readerCheckboxes.forEach(([id, label]) => {
        const el = document.getElementById(id);
        if (el) {
          el.checked = Boolean(items[id]);
          el.addEventListener('change', (e) => {
            chrome.storage.sync.set({ [id]: e.target.checked }, () => {
              showStatus(`${label} ${e.target.checked ? 'activado' : 'desactivado'}`);
            });
          });
        }
      });
      autoRunRules = Array.isArray(items.autoRunRules) ? items.autoRunRules : [];
      renderRules();
    }
  );

  function renderRules() {
    if (autoRunRules.length === 0) {
      rulesListEl.innerHTML = '<div class="hint">No hay reglas configuradas</div>';
      return;
    }
    const labels = { domain: 'Dominio', contains: 'Contiene', startsWith: 'Empieza con' };
    rulesListEl.innerHTML = '';
    autoRunRules.forEach((r, idx) => {
      const row = document.createElement('div');
      row.className = 'list-row';
      const labelSpan = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = `${labels[r.type] || r.type}: `;
      const code = document.createElement('code');
      code.textContent = r.pattern || '';
      labelSpan.appendChild(strong);
      labelSpan.appendChild(code);
      row.appendChild(labelSpan);
      const delBtn = document.createElement('button');
      delBtn.className = 'btn btn-sm';
      delBtn.textContent = 'Eliminar';
      delBtn.addEventListener('click', () => {
        autoRunRules.splice(idx, 1);
        chrome.storage.sync.set({ autoRunRules }, () => {
          renderRules();
          showStatus('Regla eliminada');
        });
      });
      row.appendChild(delBtn);
      rulesListEl.appendChild(row);
    });
  }

  let activeTagFilter = null;

  function renderSavedArticles() {
    chrome.storage.local.get({ fr_saved_articles: {} }, ({ fr_saved_articles }) => {
      const allEntries = Object.values(fr_saved_articles || {}).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
      const filterBar = document.getElementById('savedTagsFilter');

      const allTags = Array.from(new Set(allEntries.flatMap((e) => Array.isArray(e.tags) ? e.tags : []))).sort();
      if (filterBar) {
        filterBar.innerHTML = '';
        if (allTags.length > 0) {
          const mkFilterBtn = (label, tagVal) => {
            const b = document.createElement('button');
            const isActive = activeTagFilter === tagVal;
            b.className = isActive ? 'chip is-active' : 'chip';
            b.textContent = label;
            b.addEventListener('click', () => {
              activeTagFilter = tagVal;
              renderSavedArticles();
            });
            return b;
          };
          filterBar.appendChild(mkFilterBtn('Todas', null));
          allTags.forEach((t) => filterBar.appendChild(mkFilterBtn(`#${t}`, t)));
        }
      }

      const entries = activeTagFilter
        ? allEntries.filter((e) => Array.isArray(e.tags) && e.tags.includes(activeTagFilter))
        : allEntries;

      if (entries.length === 0) {
        savedListEl.innerHTML = '<div class="hint">Aún no has guardado artículos offline con este filtro. Usa el ícono de disquete dentro del lector</div>';
        return;
      }
      savedListEl.innerHTML = '';
      entries.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'list-row';
        const info = document.createElement('div');
        info.className = 'list-row-info';
        const title = document.createElement('a');
        title.href = item.url;
        title.target = '_blank';
        title.rel = 'noopener';
        title.textContent = item.title || item.url;
        title.className = 'list-row-title';
        const meta = document.createElement('div');
        meta.className = 'hint list-row-meta';
        const tagsText = Array.isArray(item.tags) && item.tags.length > 0 ? ` · ${item.tags.map((t) => `#${t}`).join(' ')}` : '';
        meta.textContent = `${item.siteName || ''} · ${item.readingTimeMinutes || 1} min${tagsText}`;
        info.appendChild(title);
        info.appendChild(meta);

        const delBtn = document.createElement('button');
        delBtn.className = 'btn btn-sm';
        delBtn.textContent = 'Eliminar';
        delBtn.addEventListener('click', () => {
          delete fr_saved_articles[item.url];
          chrome.storage.local.set({ fr_saved_articles }, () => {
            renderSavedArticles();
            showStatus('Artículo eliminado');
          });
        });

        row.appendChild(info);
        row.appendChild(delBtn);
        savedListEl.appendChild(row);
      });
    });
  }

  renderSavedArticles();

  const folderStatusEl = document.getElementById('folderStatus');
  if (window.FocusReaderFolderSync && folderStatusEl) {
    window.FocusReaderFolderSync.getHandle().then((h) => {
      if (h) folderStatusEl.textContent = `Carpeta vinculada: "${h.name}" (lista para sincronizar)`;
    }).catch(() => {});

    document.getElementById('pickFolderBtn')?.addEventListener('click', async () => {
      try {
        const handle = await window.FocusReaderFolderSync.pickFolder();
        folderStatusEl.textContent = `Carpeta vinculada: "${handle.name}"`;
        showStatus(`Carpeta "${handle.name}" vinculada`);
      } catch (err) {
        if (err?.name !== 'AbortError') showStatus(err.message || 'No se pudo vincular la carpeta', true);
      }
    });

    document.getElementById('syncFolderBtn')?.addEventListener('click', () => {
      chrome.storage.local.get({ fr_saved_articles: {}, fr_sticky_notes: {} }, async ({ fr_saved_articles, fr_sticky_notes }) => {
        try {
          const res = await window.FocusReaderFolderSync.syncAllToFolder(fr_saved_articles, fr_sticky_notes);
          showStatus(`Sincronizado en "${res.folderName}" (${res.count} artículos, ${res.notesCount || 0} notas)`);
        } catch (err) {
          showStatus(err.message || 'Error al sincronizar carpeta', true);
        }
      });
    });
  }

  function getOriginsForRule(type, pattern) {
    const clean = String(pattern || '').trim();
    if (!clean) return [];
    if (type === 'domain') {
      const host = clean.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/^\*\./, '');
      if (!host) return [];
      return [`https://${host}/*`, `https://*.${host}/*`, `http://${host}/*`, `http://*.${host}/*`];
    }
    if (type === 'startsWith') {
      try {
        const u = new URL(clean);
        return [`${u.origin}/*`];
      } catch (_) {
        return ['https://*/*', 'http://*/*'];
      }
    }
    return ['https://*/*', 'http://*/*'];
  }

  document.getElementById('addRule').addEventListener('click', async () => {
    const type = document.getElementById('ruleType').value;
    const patternInput = document.getElementById('rulePattern');
    const pattern = patternInput.value.trim();
    if (!pattern) return;
    if (chrome.permissions?.request) {
      const origins = getOriginsForRule(type, pattern);
      if (origins.length > 0) {
        try {
          const granted = await chrome.permissions.request({ origins });
          if (!granted) {
            showStatus('Permiso de sitio denegado: la regla no podrá ejecutarse automáticamente', true);
            return;
          }
        } catch (_) {}
      }
    }
    autoRunRules.push({ id: Date.now(), type, pattern });
    chrome.storage.sync.set({ autoRunRules }, () => {
      patternInput.value = '';
      renderRules();
      showStatus('Regla agregada');
    });
  });

  function showStatus(msg, isError = false) {
    statusEl.textContent = msg;
    statusEl.className = isError ? 'status error' : 'status';
    if (!isError) {
      setTimeout(() => {
        statusEl.textContent = '';
      }, 3000);
    }
  }

  function saveAllSettings() {
    const data = {};
    fields.forEach((id) => {
      const el = document.getElementById(id);
      if (el) data[id] = el.value.trim();
    });
    if (!data.azureRegion) data.azureRegion = 'eastus';

    chrome.storage.sync.set(data, () => {
      showStatus('Configuración guardada');
    });
  }

  document.getElementById('save').addEventListener('click', saveAllSettings);

  document.getElementById('test-azure').addEventListener('click', async () => {
    const key = document.getElementById('azureKey').value.trim();
    const region = document.getElementById('azureRegion').value.trim() || 'eastus';
    const voice = document.getElementById('azureVoice').value;

    if (!key) {
      showStatus('Ingresa tu clave de Azure Speech primero', true);
      return;
    }

    showStatus('Conectando con Microsoft Azure...');
    const tts = new window.MicrosoftTTSEngine({
      engine: 'azure',
      azureKey: key,
      azureRegion: region,
      azureVoice: voice
    });

    try {
      const url = await tts.fetchAzureAudio('Hola, este es el motor de lectura neuronal de Microsoft Azure.');
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
      showStatus('Reproduciendo voz Neural de Microsoft');
    } catch (err) {
      showStatus(err.message || 'Error al probar Azure TTS', true);
    }
  });

  document.getElementById('test-google').addEventListener('click', async () => {
    const key = document.getElementById('googleKey').value.trim();
    const voice = document.getElementById('googleVoice').value;

    if (!key) {
      showStatus('Ingresa tu API Key de Google Cloud primero', true);
      return;
    }

    showStatus('Conectando con Google Cloud TTS...');
    const tts = new window.MicrosoftTTSEngine({
      engine: 'google',
      googleKey: key,
      googleVoice: voice
    });

    try {
      const url = await tts.fetchGoogleAudio('Hola, esta es la voz neuronal de Google Cloud.');
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
      showStatus('Reproduciendo voz de Google Cloud');
    } catch (err) {
      showStatus(err.message || 'Error al probar Google TTS', true);
    }
  });
});
