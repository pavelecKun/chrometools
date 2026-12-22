/**
 * Focus Reader Content Script
 * Toggles a Shadow DOM distraction-free reading overlay with
 * Immersive Reader Line Focus, Outline, Highlights & Notes, Element Deleter,
 * Auto-Scroll, Offline Saving, and Microsoft/Google Neural TTS engines.
 */
(function () {
  'use strict';

  const HOST_ID = 'focus-reader-shadow-host';
  const SAVED_STORAGE_KEY = 'fr_saved_articles';
  const STICKY_STORAGE_KEY = 'fr_sticky_notes';
  const FAVORITE_REFS_STORAGE_KEY = 'fr_favorite_refs';
  const BIBLIOGRAPHY_STORAGE_KEY = 'fr_bibliography';
  const TAGGED_HIGHLIGHTS_KEY = 'fr_tagged_highlights';
  const STICKY_COLORS = ['yellow', 'green', 'blue', 'pink', 'purple', 'neutral'];
  const STICKY_COLOR_DOTS = {
    yellow: '#facc15',
    green: '#4ade80',
    blue: '#60a5fa',
    pink: '#f472b6',
    purple: '#c084fc',
    neutral: '#a1a1aa'
  };
  const GOLDEN_PLATES_SVG_PATHS =
    '<rect x="6" y="3" width="12" height="15" rx="1"/>' +
    '<path d="M18 5.5h1.5a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H8.5a1 1 0 0 1-1-1v-1"/>' +
    '<path d="M20.5 8.5H21a1 1 0 0 1 1 1V21a1 1 0 0 1-1 1H10.5a1 1 0 0 1-1-1v-1"/>' +
    '<path d="M7.5 6H4.8a1.3 1.3 0 0 0 0 2.6h2.7"/>' +
    '<path d="M7.5 10.2H4.8a1.3 1.3 0 0 0 0 2.6h2.7"/>' +
    '<path d="M7.5 14.4H4.8a1.3 1.3 0 0 0 0 2.6h2.7"/>' +
    '<line x1="9.5" y1="7" x2="15" y2="7" stroke-width="1.2" opacity="0.7"/>' +
    '<line x1="9.5" y1="10.5" x2="15" y2="10.5" stroke-width="1.2" opacity="0.7"/>' +
    '<line x1="9.5" y1="14" x2="13.5" y2="14" stroke-width="1.2" opacity="0.7"/>';
  const GOLDEN_PLATES_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GOLDEN_PLATES_SVG_PATHS}</svg>`;
  const GOLDEN_PLATES_SVG_22 = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GOLDEN_PLATES_SVG_PATHS}</svg>`;
  const BRAND_ISOTIPO_SVG = `<svg width="20" height="20" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11.2 4.8H8.9C7 4.8 6.1 5.8 6.1 7.7V11.3M20.8 4.8H23.1C25 4.8 25.9 5.8 25.9 7.7V11.3M6.1 20.7V24.3C6.1 26.2 7 27.2 8.9 27.2H11.2M25.9 20.7V24.3C25.9 26.2 25 27.2 23.1 27.2H20.8" stroke-width="0.81" /><path d="M11.1 12.7C13.7 12.5 17.6 12.9 20.9 12.6" /><path d="M11.2 19.3C13.4 19 16.4 19.4 18.8 19.2" stroke="#FF7F83" stroke-width="2" /></svg>`;

  if (window.__focusReaderToggle) {
    return;
  }

  const DEFAULT_PREFS = {
    theme: 'light',
    font: 'sans',
    fontSize: 18,
    refFontSize: 18,
    lineHeight: 1.75,
    letterSpacing: 0,
    width: '680px',
    lineFocus: 0, // 0 = off, 1, 3, 5 lines
    followTtsLineFocus: true,
    highlighterColor: '#fef08a',
    hideImages: false,
    showOutline: false,
    autoScrollSpeed: 45,
    translateLang: 'es',
    translateProvider: 'google',
    libreTranslateUrl: '',
    autoTranslateEnglish: false,
    customCss: '',
    autoRunRules: [],
    ttsEngine: 'webspeech', // 'webspeech' | 'azure' | 'google'
    ttsRate: 1.0,
    ttsVoice: '',
    playerStyle: 'classic', // 'classic' | 'waveform-card'
    azureKey: '',
    azureRegion: 'eastus',
    azureVoice: 'es-CO-SalomeNeural',
    googleKey: '',
    googleVoice: 'es-US-Neural2-A',
    // Reader Mode enhancements
    customBg: '#fcfcfa',
    customText: '#18181b',
    customAccent: '#1d4ed8',
    textAlign: 'left',
    bgPattern: 'dots',
    paragraphSpacing: 1.3,
    zenMode: false,
    dyslexiaRuler: false,
    bionicReading: false,
    // Multi-keyword search & highlight (Highlighty-style)
    searchCaseSensitive: false,
    searchIgnoreDiacritics: true,
    searchWholeWord: false,
    searchHighlightStyle: 'background',
    searchInterceptCtrlF: true,
    searchShowMarkers: true,
    searchSavedLists: []
  };

  let hostEl = null;
  let shadow = null;
  let tts = null;
  let officialAudio = null;
  let refAudio = null;
  let refTts = null;
  let refTtsBtn = null;
  let refreshBibUiFn = null;
  let audioPlaybackMode = 'tts';
  let togglePlaybackFn = null;
  let prefs = { ...DEFAULT_PREFS };
  let previousOverflow = '';
  let lineFocusY = Math.round(window.innerHeight * 0.42);
  let activeBlockEl = null;
  let activeTtsCharOffset = 0;
  let lastLineFocusScrollAt = 0;

  // Feature states
  let currentArticle = null;
  let isSavedArticle = false;
  let deleteMode = false;
  let hoveredDeleteEl = null;
  const deletedStack = [];
  let autoScrollRaf = null;
  let autoScrollLastTs = 0;
  let savedSelectionRange = null;
  let savedSelectionText = '';
  let activeNoteMarkId = null;
  let searchApi = null;
  let stickyApi = null;
  let sideRailObserver = null;
  let toolbarResizeObserver = null;
  let stickyNotes = [];
  let stickyTopZ = 1;
  let stickyRoot = null;
  let stickyArticleEl = null;
  let notesDrawerTab = 'page';
  let notesSearchQuery = '';
  let activeHighlightTagFilter = null;
  let lastTaggedHighlights = {};

  function isContextValid() {
    try {
      return Boolean(typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id);
    } catch (_) {
      return false;
    }
  }

  function loadPrefs() {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.sync) {
        resolve({ ...DEFAULT_PREFS });
        return;
      }
      try {
        chrome.storage.sync.get(DEFAULT_PREFS, (items) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !items) {
              resolve({ ...DEFAULT_PREFS });
              return;
            }
            resolve({ ...DEFAULT_PREFS, ...items });
          } catch (_) {
            resolve({ ...DEFAULT_PREFS });
          }
        });
      } catch (_) {
        resolve({ ...DEFAULT_PREFS });
      }
    });
  }

  function savePrefs(partial) {
    Object.assign(prefs, partial);
    if (isContextValid() && chrome?.storage?.sync) {
      try {
        chrome.storage.sync.set(partial, () => {
          try {
            void chrome.runtime?.lastError;
          } catch (_) {}
        });
      } catch (_) {}
    }
  }

  function loadSavedArticle(url) {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve(null);
        return;
      }
      try {
        chrome.storage.local.get({ [SAVED_STORAGE_KEY]: {} }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve(null);
              return;
            }
            const map = res[SAVED_STORAGE_KEY] || {};
            resolve(map[url] || null);
          } catch (_) {
            resolve(null);
          }
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  function persistArticle(articleData) {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve(false);
        return;
      }
      try {
        chrome.storage.local.get({ [SAVED_STORAGE_KEY]: {} }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve(false);
              return;
            }
            const map = res[SAVED_STORAGE_KEY] || {};
            map[articleData.url] = articleData;
            chrome.storage.local.set({ [SAVED_STORAGE_KEY]: map }, () => {
              try {
                if (!isContextValid() || chrome.runtime?.lastError) {
                  resolve(false);
                  return;
                }
                chrome.runtime?.sendMessage?.({ action: 'save-article-file', article: articleData }, () => {
                  try {
                    void chrome.runtime?.lastError;
                  } catch (_) {}
                });
                resolve(true);
              } catch (_) {
                resolve(false);
              }
            });
          } catch (_) {
            resolve(false);
          }
        });
      } catch (_) {
        resolve(false);
      }
    });
  }

  function removePersistedArticle(url) {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve(false);
        return;
      }
      try {
        chrome.storage.local.get({ [SAVED_STORAGE_KEY]: {} }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve(false);
              return;
            }
            const map = res[SAVED_STORAGE_KEY] || {};
            delete map[url];
            chrome.storage.local.set({ [SAVED_STORAGE_KEY]: map }, () => {
              try {
                resolve(isContextValid() && !chrome.runtime?.lastError);
              } catch (_) {
                resolve(false);
              }
            });
          } catch (_) {
            resolve(false);
          }
        });
      } catch (_) {
        resolve(false);
      }
    });
  }

  function loadFavoriteRefs() {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve({});
        return;
      }
      try {
        chrome.storage.local.get({ [FAVORITE_REFS_STORAGE_KEY]: {} }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve({});
              return;
            }
            const map = res[FAVORITE_REFS_STORAGE_KEY];
            resolve(map && typeof map === 'object' ? map : {});
          } catch (_) {
            resolve({});
          }
        });
      } catch (_) {
        resolve({});
      }
    });
  }

  function toggleFavoriteRef(refKey) {
    return new Promise((resolve) => {
      const key = String(refKey || '').trim();
      if (!key || !isContextValid() || !chrome?.storage?.local) {
        resolve(false);
        return;
      }
      try {
        chrome.storage.local.get({ [FAVORITE_REFS_STORAGE_KEY]: {} }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve(false);
              return;
            }
            const raw = res[FAVORITE_REFS_STORAGE_KEY];
            const map = raw && typeof raw === 'object' ? { ...raw } : {};
            const nextState = !map[key];
            if (nextState) {
              map[key] = true;
            } else {
              delete map[key];
            }
            chrome.storage.local.set({ [FAVORITE_REFS_STORAGE_KEY]: map }, () => {
              try {
                if (!isContextValid() || chrome.runtime?.lastError) {
                  resolve(false);
                  return;
                }
                resolve(nextState);
              } catch (_) {
                resolve(false);
              }
            });
          } catch (_) {
            resolve(false);
          }
        });
      } catch (_) {
        resolve(false);
      }
    });
  }

  function loadBibliography() {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve([]);
        return;
      }
      try {
        chrome.storage.local.get({ [BIBLIOGRAPHY_STORAGE_KEY]: [] }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve([]);
              return;
            }
            const arr = res[BIBLIOGRAPHY_STORAGE_KEY];
            resolve(Array.isArray(arr) ? arr : []);
          } catch (_) {
            resolve([]);
          }
        });
      } catch (_) {
        resolve([]);
      }
    });
  }

  function saveBibliography(entries) {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve(false);
        return;
      }
      try {
        const list = Array.isArray(entries) ? entries : [];
        chrome.storage.local.set({ [BIBLIOGRAPHY_STORAGE_KEY]: list }, () => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError) {
              resolve(false);
              return;
            }
            resolve(true);
          } catch (_) {
            resolve(false);
          }
        });
      } catch (_) {
        resolve(false);
      }
    });
  }

  function parseHighlightTags(raw) {
    const seen = new Set();
    const out = [];
    String(raw || '')
      .split(/[,;]+/)
      .forEach((part) => {
        const clean = part.trim().replace(/^#+/, '').toLowerCase();
        if (clean && !seen.has(clean)) {
          seen.add(clean);
          out.push(clean);
        }
      });
    return out;
  }

  function loadTaggedHighlights() {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve({});
        return;
      }
      try {
        chrome.storage.local.get({ [TAGGED_HIGHLIGHTS_KEY]: {} }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve({});
              return;
            }
            const map = res[TAGGED_HIGHLIGHTS_KEY];
            const clean = map && typeof map === 'object' && !Array.isArray(map) ? map : {};
            lastTaggedHighlights = clean;
            resolve(clean);
          } catch (_) {
            resolve({});
          }
        });
      } catch (_) {
        resolve({});
      }
    });
  }

  function saveTaggedHighlights(map) {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve(false);
        return;
      }
      try {
        const clean = map && typeof map === 'object' && !Array.isArray(map) ? map : {};
        lastTaggedHighlights = clean;
        chrome.storage.local.set({ [TAGGED_HIGHLIGHTS_KEY]: clean }, () => {
          try {
            resolve(isContextValid() && !chrome.runtime?.lastError);
          } catch (_) {
            resolve(false);
          }
        });
      } catch (_) {
        resolve(false);
      }
    });
  }

  async function upsertTaggedHighlight(noteId, { quote = '', note = '', tags = [], color = '#fef08a' } = {}) {
    if (!noteId) return;
    const cleanTags = Array.isArray(tags) ? parseHighlightTags(tags.join(',')) : parseHighlightTags(tags);
    const map = await loadTaggedHighlights();
    if (cleanTags.length === 0) {
      if (map[noteId]) {
        delete map[noteId];
        await saveTaggedHighlights(map);
      }
      return;
    }
    const pageUrl = String(currentArticle?.url || window.location.href || '').split('#')[0];
    const urlYearMatch = pageUrl.match(/\/((?:19|20)\d{2})\//);
    const year = urlYearMatch ? urlYearMatch[1] : String(new Date().getFullYear());
    const existing = map[noteId] || {};
    map[noteId] = {
      id: noteId,
      quote: String(quote || existing.quote || '').replace(/\s+/g, ' ').trim(),
      note: String(note ?? existing.note ?? '').trim(),
      tags: cleanTags,
      color: color || existing.color || '#fef08a',
      title: String(currentArticle?.title || document.title || existing.title || 'Artículo web').trim(),
      author: String(currentArticle?.byline || existing.author || '').trim(),
      siteName: String(currentArticle?.siteName || existing.siteName || formatStickyDomain(pageUrl)).trim(),
      url: pageUrl,
      year,
      accessedAt: existing.accessedAt || new Date().toISOString().slice(0, 10),
      savedAt: existing.savedAt || Date.now(),
      updatedAt: Date.now()
    };
    await saveTaggedHighlights(map);
  }

  async function removeTaggedHighlight(noteId) {
    if (!noteId) return;
    const map = await loadTaggedHighlights();
    if (map[noteId]) {
      delete map[noteId];
      await saveTaggedHighlights(map);
    }
  }

  function cleanCitationAuthor(raw) {
    return String(raw || '')
      .replace(/^(Por|By|De)\s+/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatAuthorLastFirst(rawAuthor, initialsOnly = false) {
    const clean = cleanCitationAuthor(rawAuthor);
    if (!clean) return '';
    // Keep institutional names intact
    if (/\b(Iglesia|Church|Universidad|University|Ministerio|Organización|Gobierno|Editorial|Instituto)\b/i.test(clean) || clean.split(/\s+/).length > 5) {
      return clean;
    }
    const parts = clean.split(/\s+/);
    if (parts.length === 1) return parts[0];
    const last = parts[parts.length - 1];
    const given = parts.slice(0, -1);
    if (initialsOnly) {
      const initials = given.map((p) => `${p.charAt(0).toUpperCase()}.`).join(' ');
      return `${last}, ${initials}`;
    }
    return `${last}, ${given.join(' ')}`;
  }

  function formatAccessedDateLong(isoDate) {
    const d = isoDate ? new Date(`${isoDate}T12:00:00`) : new Date();
    if (Number.isNaN(d.getTime())) return isoDate || '';
    const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    return `${d.getDate()} de ${months[d.getMonth()]} de ${d.getFullYear()}`;
  }

  function formatAcademicCitation(entry, format = 'apa') {
    const authorRaw = cleanCitationAuthor(entry?.author) || entry?.siteName || 'Autor desconocido';
    const title = String(entry?.title || 'Sin título').trim();
    const site = String(entry?.siteName || '').trim();
    const year = String(entry?.year || new Date().getFullYear()).trim();
    const url = String(entry?.url || '').trim();
    const accessed = String(entry?.accessedAt || new Date().toISOString().slice(0, 10)).trim();

    if (format === 'chicago') {
      const authorChicago = formatAuthorLastFirst(authorRaw, false) || authorRaw;
      const sitePart = site ? `${site}, ` : '';
      const accessPart = accessed ? ` Consultado el ${formatAccessedDateLong(accessed)}.` : '';
      return `${authorChicago}. «${title}». ${sitePart}${year}.${accessPart} ${url}`.replace(/\s+/g, ' ').trim();
    }

    if (format === 'mla') {
      const authorMla = formatAuthorLastFirst(authorRaw, false) || authorRaw;
      const sitePart = site ? `${site}, ` : '';
      return `${authorMla}. "${title}." ${sitePart}${year}, ${url}.`.replace(/\s+/g, ' ').trim();
    }

    if (format === 'bibtex') {
      const noteParts = [];
      if (entry?.quote) noteParts.push(`Cita: "${entry.quote}"`);
      if (entry?.note) noteParts.push(`Nota: ${entry.note}`);
      if (Array.isArray(entry?.tags) && entry.tags.length > 0) {
        noteParts.push(`Etiquetas: ${entry.tags.map((t) => `#${t}`).join(', ')}`);
      }
      const keyBase = `${toAsciiBibKey(authorRaw).slice(0, 12) || 'ref'}${year}_${toAsciiBibKey(title).slice(0, 14) || 'nota'}`;
      const fields = [
        `  author = {${escapeBibtexText(authorRaw)}}`,
        `  title = {{${escapeBibtexText(title)}}}`,
        `  year = {${escapeBibtexText(year)}}`
      ];
      if (site) fields.push(`  howpublished = {${escapeBibtexText(site)}}`);
      if (url) fields.push(`  url = {${url}}`);
      if (accessed) fields.push(`  urldate = {${escapeBibtexText(accessed)}}`);
      if (noteParts.length > 0) fields.push(`  note = {${escapeBibtexText(noteParts.join(' | '))}}`);
      return `@misc{${keyBase},\n${fields.join(',\n')}\n}`;
    }

    if (format === 'ris') {
      const lines = [
        'TY  - ELEC',
        `AU  - ${authorRaw}`,
        `TI  - ${title}`,
        `PY  - ${year}`
      ];
      if (site) lines.push(`PB  - ${site}`);
      if (url) lines.push(`UR  - ${url}`);
      if (accessed) lines.push(`Y2  - ${accessed}`);
      if (entry?.quote) lines.push(`N1  - Cita: "${entry.quote}"`);
      if (entry?.note) lines.push(`N1  - Nota: ${entry.note}`);
      if (Array.isArray(entry?.tags)) {
        entry.tags.forEach((t) => lines.push(`KW  - ${t}`));
      }
      lines.push('ER  - ');
      return lines.join('\n');
    }

    // Default: APA 7th edition
    const authorApa = formatAuthorLastFirst(authorRaw, true) || authorRaw;
    const sitePart = site && site !== authorRaw ? `${site}. ` : '';
    return `${authorApa} (${year}). ${title}. ${sitePart}${url}`.replace(/\s+/g, ' ').trim();
  }

  function buildCurrentArticleCitationMeta() {
    const pageUrl = String(currentArticle?.url || window.location.href || '').split('#')[0];
    const urlYearMatch = pageUrl.match(/\/((?:19|20)\d{2})\//);
    const year = urlYearMatch ? urlYearMatch[1] : String(new Date().getFullYear());
    return {
      title: String(currentArticle?.title || document.title || 'Artículo web').trim(),
      author: String(currentArticle?.byline || '').trim(),
      siteName: String(currentArticle?.siteName || formatStickyDomain(pageUrl)).trim(),
      url: pageUrl,
      year,
      accessedAt: new Date().toISOString().slice(0, 10)
    };
  }

  function formatTaggedHighlightsMarkdown(entries, includeQuoteAndNote = true) {
    if (!Array.isArray(entries) || entries.length === 0) return '';
    const today = new Date().toISOString().slice(0, 10);
    const bySource = new Map();
    entries.forEach((entry) => {
      const key = String(entry?.url || entry?.title || 'sin-fuente').trim();
      if (!bySource.has(key)) {
        bySource.set(key, { meta: entry, items: [] });
      }
      bySource.get(key).items.push(entry);
    });

    const lines = [
      '# Notas y Citas de Investigación',
      '',
      `- **Exportado:** ${today}`,
      `- **Fuentes:** ${bySource.size} | **Citas:** ${entries.length}`,
      ''
    ];

    if (!includeQuoteAndNote) {
      lines.push('## Bibliografía', '');
      let idx = 1;
      bySource.forEach(({ meta }) => {
        lines.push(`${idx}. ${formatAcademicCitation(meta, 'apa')}`);
        idx += 1;
      });
      return lines.join('\n').trim() + '\n';
    }

    let sourceIdx = 1;
    bySource.forEach(({ meta, items }) => {
      const title = String(meta?.title || formatStickyDomain(meta?.url) || 'Fuente').trim();
      lines.push(`## ${sourceIdx}. ${title}`, '');
      lines.push(`- **Cita (APA):** ${formatAcademicCitation(meta, 'apa')}`);
      if (meta?.author) lines.push(`- **Autor:** ${meta.author}`);
      if (meta?.url) lines.push(`- **Fuente:** ${meta.url}`);
      lines.push('');

      items.forEach((entry) => {
        const quote = String(entry?.quote || '').replace(/\s+/g, ' ').trim();
        if (quote) lines.push(`> "${quote}"`);
        if (entry?.note) lines.push('', `- **Nota:** ${String(entry.note).trim()}`);
        if (Array.isArray(entry?.tags) && entry.tags.length > 0) {
          lines.push(`- **Etiquetas:** ${entry.tags.map((t) => `#${t}`).join(', ')}`);
        }
        lines.push('');
      });
      sourceIdx += 1;
    });

    return lines.join('\n').trim() + '\n';
  }

  function formatTaggedHighlightsExport(entries, format = 'apa', includeQuoteAndNote = true) {
    if (!Array.isArray(entries) || entries.length === 0) return '';
    if (format === 'markdown') {
      return formatTaggedHighlightsMarkdown(entries, includeQuoteAndNote);
    }
    if (format === 'bibtex' || format === 'ris') {
      return entries.map((e) => formatAcademicCitation(e, format)).join('\n\n');
    }
    return entries.map((entry, idx) => {
      const citation = formatAcademicCitation(entry, format);
      if (!includeQuoteAndNote) return `${idx + 1}. ${citation}`;
      const blocks = [`${idx + 1}. ${citation}`];
      if (entry.quote) blocks.push(`   «${entry.quote}»`);
      if (entry.note) blocks.push(`   Nota: ${entry.note}`);
      if (Array.isArray(entry.tags) && entry.tags.length > 0) {
        blocks.push(`   Etiquetas: ${entry.tags.map((t) => `#${t}`).join(', ')}`);
      }
      return blocks.join('\n');
    }).join('\n\n');
  }

  function buildBibRefId({ title = '', text = '', href = '', marker = '' } = {}) {
    const cleanHref = String(href || '').trim();
    if (cleanHref) return `url:${cleanHref}`;
    const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
    const cleanMarker = String(marker || '').replace(/\s+/g, ' ').trim();
    const cleanText = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const articleUrl = String(currentArticle?.url || window.location.href || '').split('#')[0];
    return `ref:${articleUrl}|${cleanMarker}|${cleanTitle}|${cleanText}`;
  }

  function escapeBibtexText(str) {
    return String(str || '')
      .replace(/\\/g, '\\textbackslash{}')
      .replace(/([&%#_{}$])/g, '\\$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function toAsciiBibKey(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
  }

  function buildBibliographyEntryFromRef({ title = '', text = '', href = '', marker = '' } = {}, existingEntries = []) {
    const cleanText = String(text || '').replace(/\s+/g, ' ').trim();
    const cleanHref = String(href || '').trim();
    const cleanTitle = String(title || '').replace(/\s+/g, ' ').trim();
    const cleanMarker = String(marker || '').replace(/\s+/g, ' ').trim();

    let author = '';
    const authorSourceText = cleanText
      .replace(
        /^(Véase\s+también|Véase|Ver|Consulte|See\s+also|See|Cf\.|Veja\s+também|Veja|Voir\s+aussi|Voir|Siehe\s+auch|Siehe|Vedi)\s+/i,
        ''
      )
      .trim();
    const seeAuthorMatch = cleanText.match(
      /^(?:Véase(?:\s+también)?|Ver|Consulte|See(?:\s+also)?|Citado\s+en|Cf\.|Veja(?:\s+também)?|Voir(?:\s+aussi)?|Siehe(?:\s+auch)?|Vedi)\s+([^,;:(]+?)(?:,|;|\(|:|\s+en\s+|\s+in\s+)/i
    );
    if (seeAuthorMatch && seeAuthorMatch[1]) {
      const candidate = seeAuthorMatch[1].trim();
      if (candidate.length >= 3 && candidate.length <= 60 && !/^\d/.test(candidate)) {
        author = candidate;
      }
    }
    if (!author) {
      const leadingNameMatch = authorSourceText.match(
        /^([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+[A-ZÁÉÍÓÚÑ]\.?|\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){1,4})\s*,/
      );
      if (leadingNameMatch && leadingNameMatch[1]) {
        author = leadingNameMatch[1].trim();
      }
    }
    if (!author) {
      author = String(currentArticle?.byline || '').trim() || 'La Iglesia de Jesucristo de los Santos de los Últimos Días';
    }

    let year = '';
    const urlYearMatch = cleanHref.match(/\/((?:19|20)\d{2})\//);
    if (urlYearMatch) {
      year = urlYearMatch[1];
    } else {
      const textYearMatch = cleanText.match(/\b((?:19|20)\d{2})\b/);
      if (textYearMatch) {
        year = textYearMatch[1];
      } else {
        const articleUrlMatch = String(currentArticle?.url || '').match(/\/((?:19|20)\d{2})\//);
        year = articleUrlMatch ? articleUrlMatch[1] : String(new Date().getFullYear());
      }
    }

    const resolvedTitle = cleanTitle
      || (cleanText ? cleanText.slice(0, 90) : '')
      || String(currentArticle?.title || '').trim()
      || 'Referencia';

    const howpublished = String(currentArticle?.siteName || '').trim()
      || 'La Iglesia de Jesucristo de los Santos de los Últimos Días';
    const url = cleanHref || String(currentArticle?.url || window.location.href || '').trim();
    const urldate = new Date().toISOString().slice(0, 10);
    const note = cleanText.length > 260 ? `${cleanText.slice(0, 257)}...` : cleanText;
    const id = buildBibRefId({ title: resolvedTitle, text: cleanText, href: cleanHref, marker: cleanMarker });

    // Generate clean ASCII BibTeX key
    const authorWords = author.split(/\s+/).filter(Boolean);
    const surname = toAsciiBibKey(authorWords[authorWords.length - 1] || 'ref').slice(0, 14) || 'ref';
    const titleSlug = toAsciiBibKey(resolvedTitle).slice(0, 18);
    let baseKey = '';
    if (cleanHref && /\/scriptures\//i.test(cleanHref)) {
      baseKey = titleSlug || `${surname}${year}`;
    } else if (cleanMarker) {
      const markerSlug = toAsciiBibKey(cleanMarker);
      baseKey = `${surname}${year}ref${markerSlug || '1'}`;
    } else {
      baseKey = `${surname}${year}${titleSlug ? '_' + titleSlug : ''}`;
    }
    baseKey = baseKey.replace(/[^a-z0-9_]/g, '').replace(/^_+|_+$/g, '') || `ref_${year}`;
    if (/^\d/.test(baseKey)) baseKey = `ref_${baseKey}`;

    const usedKeys = new Set((existingEntries || []).map((e) => e?.key).filter(Boolean));
    let key = baseKey;
    let suffix = 2;
    while (usedKeys.has(key)) {
      key = `${baseKey}_${suffix}`;
      suffix += 1;
    }

    return {
      id,
      key,
      entryType: 'misc',
      author,
      title: resolvedTitle,
      year,
      howpublished,
      url,
      urldate,
      note
    };
  }

  function formatBibtex(entries) {
    if (!Array.isArray(entries) || entries.length === 0) return '';
    return entries.map((entry) => {
      const type = entry.entryType || 'misc';
      const key = entry.key || 'ref';
      const fields = [];
      if (entry.author) fields.push(`  author = {${escapeBibtexText(entry.author)}}`);
      if (entry.title) fields.push(`  title = {{${escapeBibtexText(entry.title)}}}`);
      if (entry.year) fields.push(`  year = {${escapeBibtexText(entry.year)}}`);
      if (entry.howpublished) fields.push(`  howpublished = {${escapeBibtexText(entry.howpublished)}}`);
      if (entry.url) fields.push(`  url = {${String(entry.url).trim()}}`);
      if (entry.urldate) fields.push(`  urldate = {${escapeBibtexText(entry.urldate)}}`);
      if (entry.note) fields.push(`  note = {${escapeBibtexText(entry.note)}}`);
      return `@${type}{${key},\n${fields.join(',\n')}\n}`;
    }).join('\n\n');
  }

  async function toggleBibliographyEntry(refData) {
    const entries = await loadBibliography();
    const targetId = buildBibRefId(refData);
    const idx = entries.findIndex((e) => e && e.id === targetId);
    let added = false;
    let nextEntries;
    if (idx >= 0) {
      nextEntries = entries.filter((_, i) => i !== idx);
      added = false;
    } else {
      const entry = buildBibliographyEntryFromRef(refData, entries);
      nextEntries = [...entries, entry];
      added = true;
    }
    await saveBibliography(nextEntries);
    if (typeof refreshBibUiFn === 'function') {
      refreshBibUiFn(nextEntries);
    }
    return { added, entries: nextEntries };
  }

  function loadAllStickyNotes() {
    return new Promise((resolve) => {
      if (!isContextValid() || !chrome?.storage?.local) {
        resolve({});
        return;
      }
      try {
        chrome.storage.local.get({ [STICKY_STORAGE_KEY]: {} }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve({});
              return;
            }
            const map = res[STICKY_STORAGE_KEY];
            resolve(map && typeof map === 'object' ? map : {});
          } catch (_) {
            resolve({});
          }
        });
      } catch (_) {
        resolve({});
      }
    });
  }

  function saveStickyNotesForUrl(url, notesArray) {
    return new Promise((resolve) => {
      if (!url || !isContextValid() || !chrome?.storage?.local) {
        resolve(false);
        return;
      }
      try {
        chrome.storage.local.get({ [STICKY_STORAGE_KEY]: {} }, (res) => {
          try {
            if (!isContextValid() || chrome.runtime?.lastError || !res) {
              resolve(false);
              return;
            }
            const map = res[STICKY_STORAGE_KEY] && typeof res[STICKY_STORAGE_KEY] === 'object'
              ? { ...res[STICKY_STORAGE_KEY] }
              : {};
            if (Array.isArray(notesArray) && notesArray.length > 0) {
              map[url] = notesArray;
            } else {
              delete map[url];
            }
            chrome.storage.local.set({ [STICKY_STORAGE_KEY]: map }, () => {
              try {
                resolve(isContextValid() && !chrome.runtime?.lastError);
              } catch (_) {
                resolve(false);
              }
            });
          } catch (_) {
            resolve(false);
          }
        });
      } catch (_) {
        resolve(false);
      }
    });
  }

  function injectFonts() {
    if (!document.getElementById('focus-reader-fonts')) {
      const fontLink = document.createElement('link');
      fontLink.id = 'focus-reader-fonts';
      fontLink.rel = 'stylesheet';
      fontLink.href = 'https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;700&family=Lexend:wght@400;500;600&family=Lora:ital,wght@0,400;0,600;1,400&family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&display=swap';
      document.head.appendChild(fontLink);
    }
    if (!document.getElementById('focus-reader-dyslexic')) {
      const style = document.createElement('style');
      style.id = 'focus-reader-dyslexic';
      style.textContent = `
        @font-face {
          font-family: 'OpenDyslexic';
          src: url('${chrome.runtime.getURL('fonts/OpenDyslexic-Regular.woff')}') format('woff');
          font-weight: 400;
          font-style: normal;
          font-display: swap;
        }
        @font-face {
          font-family: 'OpenDyslexic';
          src: url('${chrome.runtime.getURL('fonts/OpenDyslexic-Bold.woff')}') format('woff');
          font-weight: 700;
          font-style: normal;
          font-display: swap;
        }
        @font-face {
          font-family: 'OpenDyslexic';
          src: url('${chrome.runtime.getURL('fonts/OpenDyslexic-Italic.woff')}') format('woff');
          font-weight: 400;
          font-style: italic;
          font-display: swap;
        }
      `;
      document.head.appendChild(style);
    }
  }

  async function enterFocusMode() {
    if (document.getElementById(HOST_ID)) return;
    if (!chrome?.runtime?.id) return;
    if (!window.FocusReaderExtractor || !window.MicrosoftTTSEngine) {
      console.error('Focus Reader: faltan dependencias (extractor o TTS).');
      return;
    }

    prefs = await loadPrefs();
    let extracted = null;
    let ytNoSubtitlesNotice = false;
    if (window.FocusReaderYouTubeExtractor?.isYouTubeWatch?.()) {
      const ytExtracted = await window.FocusReaderYouTubeExtractor.extract(document);
      if (ytExtracted && (ytExtracted.html || ytExtracted.text?.trim())) {
        extracted = ytExtracted;
      } else {
        extracted = window.FocusReaderExtractor.extract(document);
        if (!extracted?.text?.trim()) {
          ytNoSubtitlesNotice = true;
        }
      }
    } else if (window.FocusReaderChurchExtractor?.isChurchStudyPage?.()) {
      const churchExtracted = await window.FocusReaderChurchExtractor.extract(document);
      if (churchExtracted && (churchExtracted.html || churchExtracted.text?.trim())) {
        extracted = churchExtracted;
      } else {
        extracted = window.FocusReaderExtractor.extract(document);
      }
    } else if (window.FocusReaderEcNewsExtractor?.isEcNewsPage?.()) {
      const genericExtracted = window.FocusReaderExtractor.extract(document);
      if (genericExtracted?.isSelection) {
        extracted = genericExtracted;
      } else {
        const ecExtracted = await window.FocusReaderEcNewsExtractor.extract(document);
        if (ecExtracted && (ecExtracted.html || ecExtracted.text?.trim())) {
          extracted = ecExtracted;
        } else {
          extracted = genericExtracted;
        }
      }
    } else if (window.FocusReaderGlobalNewsExtractor?.isGlobalNewsPage?.()) {
      const genericExtracted = window.FocusReaderExtractor.extract(document);
      if (genericExtracted?.isSelection) {
        extracted = genericExtracted;
      } else {
        const globalExtracted = await window.FocusReaderGlobalNewsExtractor.extract(document);
        if (globalExtracted && (globalExtracted.html || globalExtracted.text?.trim())) {
          extracted = globalExtracted;
        } else {
          extracted = genericExtracted;
        }
      }
    } else {
      extracted = window.FocusReaderExtractor.extract(document);
    }
    const pageUrl = window.location.href;
    const saved = !extracted.isSelection ? await loadSavedArticle(pageUrl) : null;

    isSavedArticle = Boolean(saved);
    currentArticle = saved
      ? {
          ...extracted,
          ...saved,
          audioUrl: saved.audioUrl || extracted.audioUrl || '',
          pdfUrl: saved.pdfUrl || extracted.pdfUrl || '',
          authorImage: saved.authorImage || extracted.authorImage || '',
          references: Array.isArray(saved.references) && saved.references.length > 0
            ? saved.references
            : (extracted.references || []),
          isChurchStudy: Boolean(saved.isChurchStudy || extracted.isChurchStudy),
          url: pageUrl,
          isSelection: false
        }
      : { ...extracted, url: pageUrl };

    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';

    hostEl = document.createElement('div');
    hostEl.id = HOST_ID;
    shadow = hostEl.attachShadow({ mode: 'open' });

    injectFonts();

    const cssUrl = chrome.runtime.getURL('content/reader.css');
    const linkEl = document.createElement('link');
    linkEl.rel = 'stylesheet';
    linkEl.href = cssUrl;
    shadow.appendChild(linkEl);

    const bibStyleEl = document.createElement('style');
    bibStyleEl.id = 'fr-bib-styles';
    bibStyleEl.textContent = `
      .fr-refs-tabs {
        display: flex;
        gap: 6px;
        margin: 10px 0 12px;
        padding: 3px;
        border-radius: 10px;
        background: var(--fr-surface-2, rgba(128,128,128,0.1));
        border: 1px solid var(--fr-border, rgba(128,128,128,0.2));
      }
      .fr-refs-tab {
        flex: 1;
        height: 28px;
        border: none;
        border-radius: 7px;
        background: transparent;
        color: var(--fr-muted, #71717a);
        font-size: 12px;
        font-weight: 500;
        font-family: inherit;
        cursor: pointer;
        transition: background-color 140ms ease, color 140ms ease;
      }
      .fr-refs-tab:hover {
        color: var(--fr-text, inherit);
      }
      .fr-refs-tab.active {
        background: var(--fr-surface, #ffffff);
        color: var(--fr-text, inherit);
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
      }
      .fr-bib-panel {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .fr-bib-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      #fr-bib-list {
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .fr-bib-card {
        padding: 10px 12px;
        border-radius: 10px;
        border: 1px solid var(--fr-border, rgba(128,128,128,0.2));
        background: var(--fr-surface-2, rgba(128,128,128,0.06));
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .fr-bib-card-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .fr-bib-key-wrap {
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
      }
      .fr-bib-key {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 11px;
        font-weight: 600;
        color: var(--fr-accent, #1d4ed8);
        word-break: break-all;
      }
      .fr-bib-type {
        font-size: 10px;
        text-transform: uppercase;
        padding: 1px 5px;
        border-radius: 4px;
        background: var(--fr-surface, rgba(255,255,255,0.7));
        border: 1px solid var(--fr-border, rgba(128,128,128,0.2));
        color: var(--fr-muted, #71717a);
      }
      .fr-bib-title {
        font-size: 13px;
        font-weight: 600;
        line-height: 1.35;
      }
      .fr-bib-meta {
        font-size: 12px;
        color: var(--fr-muted, #71717a);
        line-height: 1.4;
      }
      .fr-bib-url {
        font-size: 11px;
        color: var(--fr-accent, #1d4ed8);
        text-decoration: none;
        word-break: break-all;
      }
      .fr-bib-url:hover {
        text-decoration: underline;
      }
      .fr-ref-bib-btn.is-saved {
        background: var(--fr-accent, #1d4ed8);
        color: #ffffff;
        border-color: var(--fr-accent, #1d4ed8);
      }
    `;
    shadow.appendChild(bibStyleEl);

    if (prefs.customCss) {
      const customStyle = document.createElement('style');
      customStyle.id = 'fr-custom-css';
      customStyle.textContent = prefs.customCss;
      shadow.appendChild(customStyle);
    }

    const root = document.createElement('div');
    root.className = 'fr-root';
    root.dataset.theme = prefs.theme;
    root.dataset.font = prefs.font;
    root.dataset.hideImages = String(Boolean(prefs.hideImages));
    root.dataset.align = prefs.textAlign || 'left';
    root.dataset.zen = String(Boolean(prefs.zenMode));
    root.dataset.bgPattern = prefs.bgPattern || 'dots';
    root.style.setProperty('--fr-font-size', `${prefs.fontSize}px`);
    root.style.setProperty('--fr-ref-font-size', `${prefs.refFontSize || 18}px`);
    root.style.setProperty('--fr-line-height', String(prefs.lineHeight || 1.75));
    root.style.setProperty('--fr-letter-spacing', `${prefs.letterSpacing || 0}px`);
    root.style.setProperty('--fr-p-spacing', `${prefs.paragraphSpacing || 1.3}em`);
    root.style.setProperty('--fr-max-width', prefs.width);
    root.style.setProperty('--fr-mark-bg', prefs.highlighterColor || '#fef08a');
    if (prefs.theme === 'custom') {
      applyCustomThemeVars(root);
    }

    root.innerHTML = `
      <div class="fr-progress" id="fr-progress"></div>
      <div class="fr-scroll-indicator" id="fr-scroll-indicator" aria-hidden="true">
        <div class="fr-scroll-track" id="fr-scroll-track" title="Posición en la lectura">
          <div class="fr-scroll-thumb" id="fr-scroll-thumb"></div>
        </div>
        <span class="fr-scroll-pct" id="fr-scroll-pct">0%</span>
      </div>
      <div class="fr-zen-hover-zone" id="fr-zen-hover-zone"></div>
      <div class="fr-dyslexia-ruler" id="fr-dyslexia-ruler"></div>
      <div class="fr-line-focus-top" id="fr-lf-top"></div>
      <div class="fr-line-focus-bottom" id="fr-lf-bottom"></div>

      <header class="fr-toolbar">
        <div class="fr-toolbar-group">
          <span class="fr-nav-brand" id="fr-nav-brand" title="Modo Enfocado · by musicantes" aria-label="Modo Enfocado">
            ${BRAND_ISOTIPO_SVG}
          </span>
          <button class="fr-btn fr-btn-icon" id="fr-outline-toggle" title="Índice del artículo (Outline)" aria-label="Índice">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-font-dec" title="Reducir tamaño de texto">A-</button>
          <button class="fr-btn fr-btn-icon" id="fr-font-inc" title="Aumentar tamaño de texto">A+</button>
          <button class="fr-btn fr-btn-icon" id="fr-width-dec" title="Reducir ancho de lectura" aria-label="Reducir ancho">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8 10 12 6 16Z"/><path d="M18 8 14 12 18 16Z"/><line x1="20" x2="20" y1="5" y2="19"/><line x1="4" x2="4" y1="5" y2="19"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-width-inc" title="Agrandar ancho de lectura" aria-label="Agrandar ancho">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 8 6 12 10 16Z"/><path d="M14 8 18 12 14 16Z"/><line x1="21" x2="21" y1="5" y2="19"/><line x1="3" x2="3" y1="5" y2="19"/></svg>
          </button>
          <select class="fr-select" id="fr-font-family" title="Tipografía">
            <option value="sans">Google Sans</option>
            <option value="lexend">Lexend (Lectura)</option>
            <option value="atkinson">Atkinson Hyperlegible</option>
            <option value="dyslexic">OpenDyslexic</option>
            <option value="literata">Literata (Editorial)</option>
            <option value="lora">Lora (Editorial)</option>
            <option value="serif">Serif</option>
            <option value="mono">Monospace</option>
          </select>
          <select class="fr-select" id="fr-theme" title="Tema">
            <option value="light">Claro</option>
            <option value="paper">Papel</option>
            <option value="sepia">Sepia</option>
            <option value="soft-grey">Gris suave</option>
            <option value="dark">Oscuro</option>
            <option value="night">Noche</option>
            <option value="high-contrast">Alto contraste</option>
            <option value="custom">Personalizado</option>
          </select>
          <select class="fr-select" id="fr-line-focus" title="Enfoque de líneas">
            <option value="0">Enfoque: Off</option>
            <option value="1">Enfoque: 1 línea</option>
            <option value="3">Enfoque: 3 líneas</option>
            <option value="5">Enfoque: 5 líneas</option>
          </select>
        </div>

        <div class="fr-toolbar-group">
          <select class="fr-select" id="fr-tts-rate" title="Velocidad">
            <option value="0.8">0.8x</option>
            <option value="1">1.0x</option>
            <option value="1.2">1.2x</option>
            <option value="1.4">1.4x</option>
            <option value="1.6">1.6x</option>
            <option value="2">2.0x</option>
          </select>
          <button class="fr-btn fr-btn-icon" id="fr-tts-prev" title="Párrafo anterior" aria-label="Párrafo anterior">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" x2="5" y1="19" y2="5"/></svg>
          </button>
          <button class="fr-btn fr-btn-primary fr-btn-icon" id="fr-tts-play" title="Leer en voz alta (Espacio)" aria-label="Leer en voz alta">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-toolbar-mode-toggle" title="Alternar entre Audio oficial y TTS" aria-label="Alternar Audio / TTS" style="display:none;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v3"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-tts-next" title="Siguiente párrafo" aria-label="Siguiente párrafo">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-tts-stop" title="Detener lectura" aria-label="Detener">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>

          <div class="fr-divider"></div>

          <button class="fr-btn fr-btn-icon" id="fr-autoscroll-btn" title="Auto-Scroll" aria-label="Auto-Scroll">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-delete-btn" title="Eliminar elementos molestos" aria-label="Eliminar elementos">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-undo-btn" title="Deshacer eliminación" aria-label="Deshacer" style="display:none;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>
          </button>
          <button class="fr-btn fr-btn-xs" id="fr-export-clean-json" title="Copiar JSON de elementos eliminados" style="display:none;">Copiar JSON</button>
          <button class="fr-btn fr-btn-icon" id="fr-notes-toggle" title="Notas y resaltados" aria-label="Notas">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-refs-toggle" title="Escrituras y referencias" aria-label="Escrituras y referencias" style="display:${currentArticle?.isChurchStudy ? 'inline-flex' : 'none'}">
            ${GOLDEN_PLATES_SVG}
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-new-sticky-btn" title="Nueva nota flotante (Alt+N)" aria-label="Nueva nota flotante">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-search-toggle" title="Buscar múltiples palabras (Ctrl+F)" aria-label="Buscar múltiples palabras">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-translate-page-btn" title="Traducir artículo gratis" aria-label="Traducir artículo">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-save-btn" title="Guardar artículo offline" aria-label="Guardar">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-print-btn" title="Imprimir / Guardar PDF" aria-label="Imprimir">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-official-pdf-btn" title="Abrir PDF oficial en otra pestaña" aria-label="Abrir PDF oficial" style="display:${currentArticle?.pdfUrl ? 'inline-flex' : 'none'}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><path d="M10 13h4"/><path d="M10 17h4"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-fullscreen-btn" title="Pantalla completa" aria-label="Pantalla completa">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-zen-toggle" title="Modo Zen (ocultar barra al desplazarse)" aria-label="Modo Zen">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-settings-toggle" title="Ajustes avanzados" aria-label="Ajustes">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-help-toggle" title="Manual de uso" aria-label="Manual de uso">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
          </button>
          <div class="fr-nav-more-wrap" id="fr-nav-more-wrap" style="display:none;">
            <button class="fr-btn fr-btn-icon" id="fr-nav-more-btn" title="Más herramientas" aria-label="Más herramientas" aria-expanded="false">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
            </button>
            <div class="fr-nav-menu" id="fr-nav-menu" role="menu"></div>
          </div>
        </div>
      </header>

      <!-- Vertical Quick-Tools Side Rail -->
      <nav class="fr-side-rail" id="fr-side-rail" aria-label="Herramientas rápidas">
        <button class="fr-btn fr-btn-icon fr-side-rail-toggle" id="fr-side-rail-toggle" title="Colapsar barra lateral" aria-label="Colapsar barra lateral" aria-expanded="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <div class="fr-rail-divider" aria-hidden="true"></div>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-outline-toggle" title="Índice del artículo" aria-label="Índice del artículo">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-font-dec" title="Reducir tamaño de texto" aria-label="Reducir tamaño de texto">A-</button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-font-inc" title="Aumentar tamaño de texto" aria-label="Aumentar tamaño de texto">A+</button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-width-dec" title="Reducir ancho de lectura" aria-label="Reducir ancho de lectura">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8 10 12 6 16Z"/><path d="M18 8 14 12 18 16Z"/><line x1="20" x2="20" y1="5" y2="19"/><line x1="4" x2="4" y1="5" y2="19"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-width-inc" title="Agrandar ancho de lectura" aria-label="Agrandar ancho de lectura">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10 8 6 12 10 16Z"/><path d="M14 8 18 12 14 16Z"/><line x1="21" x2="21" y1="5" y2="19"/><line x1="3" x2="3" y1="5" y2="19"/></svg>
        </button>
        <div class="fr-rail-divider" aria-hidden="true"></div>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-autoscroll-btn" title="Auto-Scroll" aria-label="Auto-Scroll">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-delete-btn" title="Eliminar elementos molestos" aria-label="Eliminar elementos">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-notes-toggle" title="Notas y resaltados" aria-label="Notas">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-new-sticky-btn" title="Nueva nota flotante (Alt+N)" aria-label="Nueva nota flotante">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z"/><path d="M15 3v4a2 2 0 0 0 2 2h4"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-search-toggle" title="Buscar múltiples palabras (Ctrl+F)" aria-label="Buscar múltiples palabras">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-translate-page-btn" title="Traducir artículo gratis" aria-label="Traducir artículo">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-refs-toggle" title="Escrituras y referencias" aria-label="Escrituras y referencias" style="display:${currentArticle?.isChurchStudy ? 'inline-flex' : 'none'}">
          ${GOLDEN_PLATES_SVG}
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-fullscreen-btn" title="Pantalla completa" aria-label="Pantalla completa">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-settings-toggle" title="Ajustes avanzados" aria-label="Ajustes">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
        </button>
        <button class="fr-btn fr-btn-icon" data-proxy-for="fr-help-toggle" title="Manual de uso" aria-label="Manual de uso">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>
        </button>
      </nav>

      <!-- Outline Sidebar -->
      <aside class="fr-outline" id="fr-outline">
        <div class="fr-outline-header">
          <span>Índice</span>
        </div>
        <ul class="fr-outline-list" id="fr-outline-list"></ul>
      </aside>

      <!-- Notes Drawer -->
      <aside class="fr-notes-drawer" id="fr-notes-drawer">
        <div class="fr-drawer-header">
          <span class="fr-drawer-title">Resaltados y Notas</span>
          <button class="fr-btn fr-btn-xs" id="fr-notes-close">Cerrar</button>
        </div>
        <div class="fr-drawer-actions" style="margin-bottom: 12px;">
          <button class="fr-btn fr-btn-xs" id="fr-notes-new-sticky" title="Crear nota flotante (Alt+N)">Nueva nota</button>
          <button class="fr-btn fr-btn-xs" id="fr-notes-copy-md" title="Copiar resaltados y notas como Markdown">Copiar MD</button>
          <button class="fr-btn fr-btn-xs" id="fr-notes-export-md" title="Exportar resaltados y notas (.md)">Exportar .md</button>
        </div>
        <div class="fr-notes-tabs">
          <button class="fr-notes-tab active" id="fr-notes-tab-page" type="button">Esta página</button>
          <button class="fr-notes-tab" id="fr-notes-tab-all" type="button">Todas las notas</button>
          <button class="fr-notes-tab" id="fr-notes-tab-tags" type="button">Etiquetas</button>
        </div>
        <div class="fr-tags-export-bar" id="fr-tags-export-bar" style="display:none;">
          <div class="fr-tags-filter-chips" id="fr-tags-filter-chips"></div>
          <div class="fr-tags-cite-controls">
            <select class="fr-select fr-select-sm" id="fr-tags-cite-format" title="Formato de cita académica">
              <option value="apa">APA (7.ª ed.)</option>
              <option value="chicago">Chicago (17.ª ed.)</option>
              <option value="mla">MLA (9.ª ed.)</option>
              <option value="bibtex">BibTeX (.bib)</option>
              <option value="ris">RIS (Zotero / Mendeley)</option>
              <option value="markdown">Markdown (IA / Investigación)</option>
            </select>
            <button class="fr-btn fr-btn-xs" id="fr-tags-copy-cite" title="Copiar citas al portapapeles">Copiar</button>
            <button class="fr-btn fr-btn-xs fr-btn-primary" id="fr-tags-export-cite" title="Exportar citas académicas">Exportar</button>
          </div>
          <label class="fr-tags-include-opt">
            <input type="checkbox" id="fr-tags-include-quote" checked />
            <span>Incluir texto resaltado y nota</span>
          </label>
        </div>
        <div class="fr-notes-search-wrap">
          <input type="text" id="fr-notes-search" class="fr-notes-search" placeholder="Buscar notas" autocomplete="off" />
        </div>
        <div id="fr-notes-list"></div>
      </aside>

      <!-- Scriptures & References Drawer -->
      <aside class="fr-refs-drawer" id="fr-refs-drawer">
        <div class="fr-drawer-header">
          <span class="fr-drawer-title">Escrituras y referencias</span>
          <button class="fr-btn fr-btn-xs" id="fr-refs-close">Cerrar</button>
        </div>
        <div class="fr-refs-tabs">
          <button type="button" class="fr-refs-tab active" id="fr-refs-tab-refs">Referencias</button>
          <button type="button" class="fr-refs-tab" id="fr-refs-tab-bib">Bibliografía (<span id="fr-bib-count">0</span>)</button>
        </div>
        <div id="fr-refs-list"></div>
        <div class="fr-bib-panel" id="fr-bib-panel" style="display:none;">
          <div class="fr-bib-actions">
            <button type="button" class="fr-btn fr-btn-xs" id="fr-bib-add-all">Agregar todas</button>
            <button type="button" class="fr-btn fr-btn-xs" id="fr-bib-copy">Copiar BibTeX</button>
            <button type="button" class="fr-btn fr-btn-xs" id="fr-bib-export">Exportar .bib</button>
            <button type="button" class="fr-btn fr-btn-xs" id="fr-bib-clear">Limpiar</button>
          </div>
          <div id="fr-bib-list"></div>
        </div>
      </aside>

      <!-- Sticky Notes Pro Layer -->
      <div class="fr-sticky-layer" id="fr-sticky-layer"></div>

      <!-- X-Ray Context Drawer (Multi-Search) -->
      <aside class="fr-xray-drawer" id="fr-xray-drawer">
        <div class="fr-drawer-header">
          <span class="fr-drawer-title">Panel Rayos-X (Contexto)</span>
          <button class="fr-btn fr-btn-xs" id="fr-xray-close">Cerrar</button>
        </div>
        <div id="fr-xray-list"></div>
      </aside>

      <!-- Scrollbar Match Markers -->
      <div class="fr-search-markers" id="fr-search-markers" aria-hidden="true"></div>

      <!-- Multi-Keyword Search Bar (Highlighty-style) -->
      <div class="fr-search-bar" id="fr-search-bar">
        <div class="fr-search-row">
          <div class="fr-search-input-wrap">
            <input type="text" id="fr-search-input" class="fr-search-input" placeholder="Buscar palabras" autocomplete="off" />
            <button class="fr-btn fr-btn-xs" id="fr-search-add" title="Agregar palabra a la lista"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg></button>
          </div>
          <span class="fr-search-count" id="fr-search-count">0/0</span>
          <button class="fr-btn fr-btn-icon fr-btn-sm" id="fr-search-prev" title="Coincidencia anterior (Shift+Enter)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg></button>
          <button class="fr-btn fr-btn-icon fr-btn-sm" id="fr-search-next" title="Siguiente coincidencia (Enter)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/></svg></button>
          <div class="fr-divider"></div>
          <button class="fr-btn fr-btn-xs fr-search-opt" id="fr-search-case" title="Distinguir mayúsculas y minúsculas">Aa</button>
          <button class="fr-btn fr-btn-xs fr-search-opt" id="fr-search-diacritics" title="Ignorar tildes y diacríticos (á = a)">á=a</button>
          <button class="fr-btn fr-btn-xs fr-search-opt" id="fr-search-whole" title="Solo palabras completas">\b</button>
          <select class="fr-select fr-select-sm" id="fr-search-style" title="Estilo de resaltado">
            <option value="background">Fondo</option>
            <option value="underline">Subrayado</option>
            <option value="wavy">Ondulado</option>
            <option value="dotted">Punteado</option>
            <option value="double">Doble</option>
            <option value="overline">Superior</option>
            <option value="strikethrough">Tachado</option>
          </select>
          <button class="fr-btn fr-btn-icon fr-btn-sm" id="fr-search-randomize" title="Aleatorizar colores" aria-label="Aleatorizar colores">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>
          </button>
          <button class="fr-btn fr-btn-xs" id="fr-search-xray" title="Ver todas las coincidencias con contexto (Rayos-X)">Rayos-X</button>
          <button class="fr-btn fr-btn-xs" id="fr-search-lists-btn" title="Listas guardadas, importar y exportar">Listas</button>
          <button class="fr-btn fr-btn-xs" id="fr-search-clear" title="Limpiar todas las palabras">Limpiar</button>
          <button class="fr-btn fr-btn-icon fr-btn-sm" id="fr-search-close" title="Cerrar buscador (Esc)"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button>
        </div>
        <div class="fr-search-chips" id="fr-search-chips"></div>
        <div class="fr-search-lists-panel" id="fr-search-lists-panel">
          <div class="fr-search-lists-actions">
            <input type="text" id="fr-search-list-name" class="fr-search-list-input" placeholder="Nombre de la lista" />
            <button class="fr-btn fr-btn-xs fr-btn-primary" id="fr-search-save-list">Guardar lista</button>
            <button class="fr-btn fr-btn-xs" id="fr-search-import-btn">Importar (.txt/.csv)</button>
            <button class="fr-btn fr-btn-xs" id="fr-search-export-btn">Exportar (.txt)</button>
            <input type="file" id="fr-search-import-file" accept=".txt,.csv,.json" style="display:none;" />
          </div>
          <div class="fr-search-saved-lists" id="fr-search-saved-lists"></div>
        </div>
      </div>

      <!-- Settings Popover -->
      <div class="fr-modal-backdrop" id="fr-settings-backdrop"></div>
      <div class="fr-popover" id="fr-settings-popover" role="dialog" aria-modal="true" aria-label="Ajustes avanzados">
        <div class="fr-settings-header">
          <span class="fr-settings-title">${BRAND_ISOTIPO_SVG}<span>Ajustes avanzados</span></span>
          <div class="fr-settings-header-actions">
            <button class="fr-btn fr-btn-xs" id="fr-open-options">Página de opciones</button>
            <button class="fr-btn fr-btn-xs" id="fr-settings-close">Cerrar</button>
          </div>
        </div>
        <div class="fr-settings-grid">
          <div class="fr-settings-col">
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Tipografía y formato</div>
              <div class="fr-popover-row">
                <span>Interlineado (<strong id="fr-lh-val">${prefs.lineHeight}</strong>)</span>
                <input type="range" id="fr-lh-range" min="1.2" max="2.4" step="0.05" value="${prefs.lineHeight}" />
              </div>
              <div class="fr-popover-row">
                <span>Espaciado letras (<strong id="fr-ls-val">${prefs.letterSpacing}px</strong>)</span>
                <input type="range" id="fr-ls-range" min="0" max="4" step="0.25" value="${prefs.letterSpacing}" />
              </div>
              <div class="fr-popover-row">
                <span>Espacio párrafos (<strong id="fr-p-spacing-val">${prefs.paragraphSpacing || 1.3}em</strong>)</span>
                <input type="range" id="fr-p-spacing-range" min="0.8" max="2.5" step="0.1" value="${prefs.paragraphSpacing || 1.3}" />
              </div>
              <div class="fr-popover-row">
                <span>Alineación</span>
                <select class="fr-select" id="fr-text-align">
                  <option value="left">Izquierda</option>
                  <option value="justify">Justificado</option>
                  <option value="center">Centrado</option>
                </select>
              </div>
              <div class="fr-popover-row">
                <span>Fondo de lectura</span>
                <select class="fr-select" id="fr-bg-pattern">
                  <option value="dots">Puntitos</option>
                  <option value="lined">Líneas (ajustadas al texto)</option>
                  <option value="grid">Cuadrado (cuadrícula)</option>
                  <option value="notebook">Cuaderno (líneas + margen)</option>
                  <option value="none">Limpio (sin patrón)</option>
                </select>
              </div>
              <div class="fr-popover-row">
                <span>Velocidad Auto-Scroll (<strong id="fr-as-val">${prefs.autoScrollSpeed}</strong>)</span>
                <input type="range" id="fr-as-range" min="15" max="150" step="5" value="${prefs.autoScrollSpeed}" />
              </div>
            </div>
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Color y tema</div>
              <div class="fr-popover-row">
                <span>Color resaltador</span>
                <input type="color" id="fr-hl-color" value="${prefs.highlighterColor}" />
              </div>
              <div class="fr-popover-row fr-custom-theme-row" id="fr-custom-theme-row" style="display:${prefs.theme === 'custom' ? 'flex' : 'none'};flex-direction:column;align-items:stretch;gap:6px;">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span>Tema personalizado</span>
                  <span class="fr-badge" id="fr-custom-contrast-badge"></span>
                </div>
                <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;">
                  <label style="font-size:12px;">Fondo <input type="color" id="fr-custom-bg" value="${prefs.customBg || '#fcfcfa'}" /></label>
                  <label style="font-size:12px;">Texto <input type="color" id="fr-custom-text" value="${prefs.customText || '#18181b'}" /></label>
                  <label style="font-size:12px;">Acento <input type="color" id="fr-custom-accent" value="${prefs.customAccent || '#1d4ed8'}" /></label>
                </div>
              </div>
            </div>
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Voz neuronal</div>
              <div class="fr-popover-row fr-popover-col">
                <label for="fr-tts-engine">Motor de voz</label>
                <select class="fr-select" id="fr-tts-engine" title="Motor de lectura">
                  <option value="webspeech">Local (Microsoft / Google)</option>
                  <option value="azure">Microsoft Azure Neural</option>
                  <option value="google">Google Cloud Neural2 / Chirp</option>
                </select>
              </div>
              <div class="fr-popover-row fr-popover-col">
                <label for="fr-tts-voice">Voz</label>
                <select class="fr-select" id="fr-tts-voice" title="Voz de lectura"></select>
              </div>
              <div class="fr-popover-row fr-popover-col">
                <label for="fr-player-style">Estilo de reproductor</label>
                <select class="fr-select" id="fr-player-style" title="Estilo de reproductor">
                  <option value="classic">Clásico (Dock compacto)</option>
                  <option value="waveform-card">Waveform Card (con portada)</option>
                </select>
              </div>
            </div>
          </div>
          <div class="fr-settings-col">
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Ayudas de lectura</div>
              <div class="fr-popover-row">
                <label for="fr-hide-images">Ocultar imágenes</label>
                <input type="checkbox" class="fr-switch" id="fr-hide-images" ${prefs.hideImages ? 'checked' : ''} />
              </div>
              <div class="fr-popover-row">
                <label for="fr-dyslexia-ruler-cb">Regla de lectura</label>
                <input type="checkbox" class="fr-switch" id="fr-dyslexia-ruler-cb" ${prefs.dyslexiaRuler ? 'checked' : ''} />
              </div>
              <div class="fr-popover-row">
                <label for="fr-follow-tts-focus-cb">Seguir lectura con enfoque de líneas</label>
                <input type="checkbox" class="fr-switch" id="fr-follow-tts-focus-cb" ${prefs.followTtsLineFocus !== false ? 'checked' : ''} />
              </div>
              <div class="fr-popover-row">
                <label for="fr-bionic-cb">Lectura biónica</label>
                <input type="checkbox" class="fr-switch" id="fr-bionic-cb" ${prefs.bionicReading ? 'checked' : ''} />
              </div>
              <div class="fr-popover-row">
                <label for="fr-zen-cb">Modo Zen (ocultar barra)</label>
                <input type="checkbox" class="fr-switch" id="fr-zen-cb" ${prefs.zenMode ? 'checked' : ''} />
              </div>
            </div>
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Traducción</div>
              <div class="fr-popover-row">
                <span>Traducir a</span>
                <select class="fr-select" id="fr-translate-lang">
                  <option value="es">Español</option>
                  <option value="en">English</option>
                  <option value="fr">Français</option>
                  <option value="de">Deutsch</option>
                  <option value="pt">Português</option>
                  <option value="it">Italiano</option>
                </select>
              </div>
              <div class="fr-popover-row">
                <span>Motor traducción</span>
                <select class="fr-select" id="fr-translate-provider">
                  <option value="google">Google Translate (Gratis)</option>
                  <option value="chrome">Chrome Local (Offline)</option>
                  <option value="mymemory">MyMemory (Open API)</option>
                  <option value="libretranslate">LibreTranslate (Open Source)</option>
                </select>
              </div>
              <div class="fr-popover-row">
                <label for="fr-auto-translate-en">Auto-traducir páginas en inglés</label>
                <input type="checkbox" class="fr-switch" id="fr-auto-translate-en" ${prefs.autoTranslateEnglish ? 'checked' : ''} />
              </div>
            </div>
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Créditos · Equipo Musicantes</div>
              <div class="fr-credits-grid">
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-paul.webp'))}" alt="Paul Velasco" loading="lazy" />
                  <figcaption><strong>Paul Velasco</strong><span>diseño y dirección</span></figcaption>
                </figure>
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-diana.webp'))}" alt="Diana Guzmán" loading="lazy" />
                  <figcaption><strong>Diana Guzmán</strong><span>contabilidad</span></figcaption>
                </figure>
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-chiqui.webp'))}" alt="Chiqui y Moly" loading="lazy" />
                  <figcaption><strong>Chiqui y Moly</strong><span>apoyo emocional</span></figcaption>
                </figure>
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-ian-ethan.webp'))}" alt="Ian e Ethan" loading="lazy" />
                  <figcaption><strong>Ian e Ethan</strong><span>desarrollo y marketing</span></figcaption>
                </figure>
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-agentes.webp'))}" alt="Agentes de inteligencia" loading="lazy" />
                  <figcaption><strong>Agentes de inteligencia</strong><span>apoyo técnico</span></figcaption>
                </figure>
              </div>
            </div>
          </div>
        </div>
        <div class="fr-settings-footer">
          <span>Hecho con</span>
          <svg class="fr-heartbeat-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-label="amor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
          <span>en</span>
          <span class="fr-flag-badge" tabindex="0" aria-label="Guayaquil, Ecuador">
            <svg class="fr-gye-flag" width="22" height="15" viewBox="0 0 22 15" aria-hidden="true">
              <rect width="22" height="3" y="0" fill="#38bdf8"/>
              <rect width="22" height="3" y="3" fill="#ffffff"/>
              <rect width="22" height="3" y="6" fill="#38bdf8"/>
              <rect width="22" height="3" y="9" fill="#ffffff"/>
              <rect width="22" height="3" y="12" fill="#38bdf8"/>
              <polygon points="6,6.4 6.3,7.2 7.1,7.2 6.5,7.7 6.7,8.5 6,8 5.3,8.5 5.5,7.7 4.9,7.2 5.7,7.2" fill="#ffffff"/>
              <polygon points="11,6.4 11.3,7.2 12.1,7.2 11.5,7.7 11.7,8.5 11,8 10.3,8.5 10.5,7.7 9.9,7.2 10.7,7.2" fill="#ffffff"/>
              <polygon points="16,6.4 16.3,7.2 17.1,7.2 16.5,7.7 16.7,8.5 16,8 15.3,8.5 15.5,7.7 14.9,7.2 15.7,7.2" fill="#ffffff"/>
            </svg>
            <span class="fr-flag-tooltip">Guayaquil, Ecuador</span>
          </span>
        </div>
      </div>

      <!-- Help Manual Modal -->
      <div class="fr-modal-backdrop" id="fr-help-backdrop"></div>
      <div class="fr-popover fr-help-modal" id="fr-help-modal" role="dialog" aria-modal="true" aria-label="Manual de uso">
        <div class="fr-settings-header">
          <span class="fr-settings-title">${BRAND_ISOTIPO_SVG}<span>Manual de uso</span></span>
          <div class="fr-settings-header-actions">
            <button class="fr-btn fr-btn-xs" id="fr-help-close">Cerrar</button>
          </div>
        </div>
        <div class="fr-settings-grid">
          <div class="fr-settings-col">
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Notas flotantes (Sticky Notes)</div>
              <div class="fr-help-list">
                <div class="fr-help-item">
                  <span>Crear nota desde el icono o atajo</span>
                  <span class="fr-kbd">Alt+N</span>
                </div>
                <div class="fr-help-item">
                  <span><strong>Arrastrar y redimensionar</strong> libremente desde cabecera o esquina</span>
                </div>
                <div class="fr-help-item">
                  <span><strong>Markdown en vivo:</strong> <code>**negrita**</code>, <code>- [ ] tareas</code>, <code>\`código\`</code> y enlaces</span>
                </div>
                <div class="fr-help-item">
                  <span>Controles rápidos de <strong>privacidad</strong> (difuminar), <strong>minimizar</strong> y <strong>color</strong></span>
                </div>
                <div class="fr-help-item">
                  <span>Gestionar en <strong>Todas las notas</strong> y exportar en formato <code>.md</code></span>
                </div>
              </div>
            </div>
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Lectura en voz alta y Enfoque</div>
              <div class="fr-help-list">
                <div class="fr-help-item">
                  <span>Abrir Waveform Player con <strong>Leer</strong> o</span>
                  <span class="fr-kbd">Espacio</span>
                </div>
                <div class="fr-help-item">
                  <span><strong>Arrastrar la onda</strong> del reproductor para saltar de párrafo</span>
                </div>
                <div class="fr-help-item">
                  <span>Activar <strong>Enfoque de líneas</strong> (1 / 3 / 5) para seguir la lectura línea por línea</span>
                </div>
              </div>
            </div>
          </div>
          <div class="fr-settings-col">
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Búsqueda y Resaltado</div>
              <div class="fr-help-list">
                <div class="fr-help-item">
                  <span>Buscar múltiples palabras con colores distintos</span>
                  <span class="fr-kbd">Ctrl+F</span>
                </div>
                <div class="fr-help-item">
                  <span>Ver contexto en el panel <strong>Rayos-X</strong> y marcadores en la barra lateral</span>
                </div>
                <div class="fr-help-item">
                  <span><strong>Seleccionar texto</strong> del artículo para resaltar o adjuntar nota</span>
                </div>
              </div>
            </div>
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Atajos de teclado</div>
              <div class="fr-help-list">
                <div class="fr-help-item">
                  <span>Abrir o salir de Modo Enfocado</span>
                  <span class="fr-kbd">Alt+R</span>
                </div>
                <div class="fr-help-item">
                  <span>Nueva nota flotante</span>
                  <span class="fr-kbd">Alt+N</span>
                </div>
                <div class="fr-help-item">
                  <span>Buscar múltiples palabras</span>
                  <span class="fr-kbd">Ctrl+F</span>
                </div>
                <div class="fr-help-item">
                  <span>Leer o pausar voz</span>
                  <span class="fr-kbd">Espacio</span>
                </div>
                <div class="fr-help-item">
                  <span>Siguiente coincidencia</span>
                  <span class="fr-kbd">F3</span>
                </div>
                <div class="fr-help-item">
                  <span>Cerrar panel abierto o salir</span>
                  <span class="fr-kbd">Esc</span>
                </div>
              </div>
            </div>
            <div class="fr-settings-group">
              <div class="fr-settings-group-title">Créditos · Equipo Musicantes</div>
              <div class="fr-credits-grid">
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-paul.webp'))}" alt="Paul Velasco" loading="lazy" />
                  <figcaption><strong>Paul Velasco</strong><span>diseño y dirección</span></figcaption>
                </figure>
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-diana.webp'))}" alt="Diana Guzmán" loading="lazy" />
                  <figcaption><strong>Diana Guzmán</strong><span>contabilidad</span></figcaption>
                </figure>
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-chiqui.webp'))}" alt="Chiqui y Moly" loading="lazy" />
                  <figcaption><strong>Chiqui y Moly</strong><span>apoyo emocional</span></figcaption>
                </figure>
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-ian-ethan.webp'))}" alt="Ian e Ethan" loading="lazy" />
                  <figcaption><strong>Ian e Ethan</strong><span>desarrollo y marketing</span></figcaption>
                </figure>
                <figure class="fr-credit-card">
                  <img src="${escapeHtml(chrome.runtime.getURL('icons/team/equipo-agentes.webp'))}" alt="Agentes de inteligencia" loading="lazy" />
                  <figcaption><strong>Agentes de inteligencia</strong><span>apoyo técnico</span></figcaption>
                </figure>
              </div>
            </div>
          </div>
        </div>
        <div class="fr-settings-footer">
          <span>Hecho con</span>
          <svg class="fr-heartbeat-icon" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-label="amor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
          <span>en</span>
          <span class="fr-flag-badge" tabindex="0" aria-label="Guayaquil, Ecuador">
            <svg class="fr-gye-flag" width="22" height="15" viewBox="0 0 22 15" aria-hidden="true">
              <rect width="22" height="3" y="0" fill="#38bdf8"/>
              <rect width="22" height="3" y="3" fill="#ffffff"/>
              <rect width="22" height="3" y="6" fill="#38bdf8"/>
              <rect width="22" height="3" y="9" fill="#ffffff"/>
              <rect width="22" height="3" y="12" fill="#38bdf8"/>
              <polygon points="6,6.4 6.3,7.2 7.1,7.2 6.5,7.7 6.7,8.5 6,8 5.3,8.5 5.5,7.7 4.9,7.2 5.7,7.2" fill="#ffffff"/>
              <polygon points="11,6.4 11.3,7.2 12.1,7.2 11.5,7.7 11.7,8.5 11,8 10.3,8.5 10.5,7.7 9.9,7.2 10.7,7.2" fill="#ffffff"/>
              <polygon points="16,6.4 16.3,7.2 17.1,7.2 16.5,7.7 16.7,8.5 16,8 15.3,8.5 15.5,7.7 14.9,7.2 15.7,7.2" fill="#ffffff"/>
            </svg>
            <span class="fr-flag-tooltip">Guayaquil, Ecuador</span>
          </span>
        </div>
      </div>

      <!-- Single Scripture / Reference Modal -->
      <div class="fr-modal-backdrop" id="fr-ref-backdrop"></div>
      <div class="fr-popover fr-ref-modal" id="fr-ref-modal" role="dialog" aria-modal="true" aria-label="Referencia">
        <div class="fr-settings-header">
          <span class="fr-settings-title" id="fr-ref-modal-title">Referencia</span>
          <div class="fr-settings-header-actions">
            <button class="fr-btn fr-btn-xs" id="fr-ref-font-dec" title="Reducir tamaño de texto">A-</button>
            <button class="fr-btn fr-btn-xs" id="fr-ref-font-inc" title="Aumentar tamaño de texto">A+</button>
            <button class="fr-btn fr-btn-xs" id="fr-ref-modal-close">Cerrar</button>
          </div>
        </div>
        <div class="fr-ref-modal-body" id="fr-ref-modal-body"></div>
      </div>

      <!-- Floating Selection Toolbar -->
      <div class="fr-sel-toolbar" id="fr-sel-toolbar">
        <div class="fr-sel-actions">
          <div class="fr-color-swatches" id="fr-sel-swatches" title="Elegir color de resaltado">
            <button class="fr-swatch" data-color="#fef08a" style="background:#fef08a;" title="Amarillo" aria-label="Amarillo"></button>
            <button class="fr-swatch" data-color="#bbf7d0" style="background:#bbf7d0;" title="Verde" aria-label="Verde"></button>
            <button class="fr-swatch" data-color="#bae6fd" style="background:#bae6fd;" title="Azul" aria-label="Azul"></button>
            <button class="fr-swatch" data-color="#fbcfe8" style="background:#fbcfe8;" title="Rosa" aria-label="Rosa"></button>
            <button class="fr-swatch" data-color="#fed7aa" style="background:#fed7aa;" title="Naranja" aria-label="Naranja"></button>
            <button class="fr-swatch" data-color="#e9d5ff" style="background:#e9d5ff;" title="Morado" aria-label="Morado"></button>
          </div>
          <button class="fr-btn fr-btn-xs" id="fr-sel-highlight" title="Resaltar selección">Resaltar</button>
          <button class="fr-btn fr-btn-xs" id="fr-sel-note-btn" title="Resaltar con nota">Nota</button>
          <button class="fr-btn fr-btn-xs" id="fr-sel-search" title="Buscar en Google">Buscar</button>
          <button class="fr-btn fr-btn-xs" id="fr-sel-translate" title="Traducir">Traducir</button>
        </div>
        <div class="fr-sel-note-box" id="fr-sel-note-box">
          <textarea id="fr-sel-note-input" placeholder="Agregar nota"></textarea>
          <input type="text" id="fr-sel-tag-input" class="fr-sel-tag-input" list="fr-sel-tag-suggestions" placeholder="Etiquetas (ej: fe, estudio)" autocomplete="off" />
          <datalist id="fr-sel-tag-suggestions"></datalist>
          <button class="fr-btn fr-btn-xs fr-btn-primary" id="fr-sel-note-save">Guardar nota</button>
        </div>
      </div>

      <!-- Existing Mark Note Popover -->
      <div class="fr-note-popover" id="fr-note-popover">
        <textarea id="fr-note-edit-input" placeholder="Editar nota"></textarea>
        <input type="text" id="fr-note-edit-tags" class="fr-sel-tag-input" list="fr-sel-tag-suggestions" placeholder="Etiquetas (ej: fe, estudio)" autocomplete="off" />
        <div style="display:flex; gap:6px; justify-content:flex-end;">
          <button class="fr-btn fr-btn-xs" id="fr-note-remove-mark">Quitar resaltado</button>
          <button class="fr-btn fr-btn-xs fr-btn-primary" id="fr-note-save-edit">Guardar</button>
        </div>
      </div>

      <main class="fr-container">
        <button class="fr-btn fr-btn-icon fr-floating-close" id="fr-close" title="Salir del modo lectura (Esc)" aria-label="Salir">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
        <div class="fr-meta">
          ${currentArticle.kicker ? `<span class="fr-badge">${escapeHtml(currentArticle.kicker)}</span>` : ''}
          <span class="fr-site">${escapeHtml(currentArticle.siteName || 'Lectura enfocada')}</span>
          <span class="fr-dot">·</span>
          <span>${currentArticle.readingTimeMinutes} min</span>
          <span class="fr-dot">·</span>
          <span>${currentArticle.wordCount} palabras</span>
          ${currentArticle.isSelection ? '<span class="fr-badge">Selección</span>' : ''}
          ${currentArticle.lang === 'en' ? '<span class="fr-badge" id="fr-lang-badge"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg> Inglés</span>' : ''}
          <span class="fr-badge" id="fr-saved-badge" style="display:${isSavedArticle ? 'inline-flex' : 'none'};">Guardado offline</span>
        </div>
        <h1 class="fr-title">${escapeHtml(currentArticle.title)}</h1>
        ${(currentArticle.byline || currentArticle.authorImage)
          ? `<div class="fr-byline" style="display: flex; align-items: center; gap: 12px;">${currentArticle.authorImage ? `<img class="fr-author-avatar" src="${escapeHtml(currentArticle.authorImage)}" alt="" />` : ''}${currentArticle.byline ? `<span>${escapeHtml(currentArticle.byline)}</span>` : ''}</div>`
          : '<div class="fr-byline"></div>'}
        ${currentArticle.lead ? `<p class="fr-lead">${escapeHtml(currentArticle.lead)}</p>` : ''}
        <div class="fr-tags-bar" id="fr-tags-bar"></div>
        <article class="fr-article" id="fr-article"></article>
      </main>

      <div class="fr-audio-dock" id="fr-audio-dock" data-player-style="${escapeHtml(prefs.playerStyle || 'classic')}" aria-label="Reproductor de lectura">
        <button class="fr-btn fr-btn-icon fr-dock-minimize-top" id="fr-dock-minimize" title="Contraer reproductor" aria-label="Contraer reproductor">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <div class="fr-dock-top">
          <div class="fr-dock-cover-wrap">
            <img class="fr-dock-cover" id="fr-dock-cover" alt="" />
          </div>
          <div class="fr-dock-info">
            <span class="fr-dock-title" id="fr-dock-title"></span>
            <span class="fr-dock-voice" id="fr-dock-voice-label">Voz del sistema</span>
          </div>
          <span class="fr-dock-meta" id="fr-dock-meta">0 / 0 · ~0 min</span>
        </div>
        <div class="fr-dock-scrubber" id="fr-dock-scrubber" title="Saltar a párrafo">
          <div class="fr-dock-tooltip" id="fr-dock-tooltip"></div>
          <div class="fr-waveform" id="fr-dock-waveform"></div>
        </div>
        <div class="fr-dock-controls">
          <button class="fr-btn fr-btn-icon" id="fr-dock-prev" title="Párrafo anterior" aria-label="Párrafo anterior">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="19 20 9 12 19 4 19 20"/><line x1="5" x2="5" y1="19" y2="5"/></svg>
          </button>
          <button class="fr-btn fr-btn-primary fr-dock-play-btn" id="fr-dock-play" title="Reproducir / Pausar (Espacio)" aria-label="Reproducir">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-dock-next" title="Siguiente párrafo" aria-label="Siguiente párrafo">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/></svg>
          </button>
          <div class="fr-divider"></div>
          <select class="fr-select" id="fr-dock-rate" title="Velocidad">
            <option value="0.8">0.8x</option>
            <option value="1">1.0x</option>
            <option value="1.2">1.2x</option>
            <option value="1.4">1.4x</option>
            <option value="1.6">1.6x</option>
            <option value="2">2.0x</option>
          </select>
          <button class="fr-btn" id="fr-dock-mode-toggle" title="Alternar entre Audio oficial y TTS" style="display:none;padding:2px 8px;font-size:11px;height:24px;border-radius:6px;background:rgba(255,255,255,0.1);color:#f4f4f5;border:1px solid rgba(255,255,255,0.16);cursor:pointer;">Audio</button>
          <button class="fr-btn fr-btn-icon" id="fr-dock-sync-btn" title="Calibrar sincronización en el párrafo actual" aria-label="Calibrar sincronización en el párrafo actual" style="display:none;width:24px;height:24px;padding:0;">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-dock-style-btn" title="Cambiar estilo de reproductor" aria-label="Cambiar estilo de reproductor">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-dock-voice-btn" title="Voz y motor" aria-label="Voz y motor">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/></svg>
          </button>
          <button class="fr-btn fr-btn-icon" id="fr-dock-stop" title="Detener lectura" aria-label="Detener">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
          </button>
        </div>
      </div>

      <button type="button" class="fr-audio-orb" id="fr-audio-orb" title="Expandir reproductor de audio" aria-label="Expandir reproductor de audio">
        <svg class="fr-orb-ring" viewBox="0 0 56 56" aria-hidden="true">
          <circle class="fr-orb-track" cx="28" cy="28" r="24" />
          <circle class="fr-orb-progress" id="fr-orb-progress" cx="28" cy="28" r="24" />
        </svg>
        <span class="fr-orb-icon" id="fr-orb-icon" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/></svg>
        </span>
      </button>

      <div class="fr-promo-corner" id="fr-promo-corner">
        <aside class="fr-promo-popup" id="fr-promo-popup" aria-label="Proyectos Musicantes">
          <div class="fr-promo-madeby">
            <span>Hecho con</span>
            <svg class="fr-heartbeat-icon" width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-label="amor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
            <span>en Guayaquil</span>
            <svg class="fr-gye-flag" width="16" height="11" viewBox="0 0 22 15" aria-hidden="true">
              <rect width="22" height="3" y="0" fill="#38bdf8"/>
              <rect width="22" height="3" y="3" fill="#ffffff"/>
              <rect width="22" height="3" y="6" fill="#38bdf8"/>
              <rect width="22" height="3" y="9" fill="#ffffff"/>
              <rect width="22" height="3" y="12" fill="#38bdf8"/>
              <polygon points="6,6.4 6.3,7.2 7.1,7.2 6.5,7.7 6.7,8.5 6,8 5.3,8.5 5.5,7.7 4.9,7.2 5.7,7.2" fill="#ffffff"/>
              <polygon points="11,6.4 11.3,7.2 12.1,7.2 11.5,7.7 11.7,8.5 11,8 10.3,8.5 10.5,7.7 9.9,7.2 10.7,7.2" fill="#ffffff"/>
              <polygon points="16,6.4 16.3,7.2 17.1,7.2 16.5,7.7 16.7,8.5 16,8 15.3,8.5 15.5,7.7 14.9,7.2 15.7,7.2" fill="#ffffff"/>
            </svg>
          </div>
          <p class="fr-promo-msg">Esperamos que te guste. Si quieres saber más sobre nosotros, visítanos en nuestros demás proyectos</p>
          <div class="fr-promo-links">
            <a href="https://www.musicantesec.com/" target="_blank" rel="noopener noreferrer">Musicantes</a>
            <a href="https://www.velartec.com/" target="_blank" rel="noopener noreferrer">Velartec</a>
            <a href="https://www.musicantesec.com/puentes-sonoros/" target="_blank" rel="noopener noreferrer">Puentes Sonoros</a>
            <a href="https://miorejita.musicantesec.com/" target="_blank" rel="noopener noreferrer">Ñuka Rinri</a>
            <a href="https://armonilabs.musicantesec.com/" target="_blank" rel="noopener noreferrer">Armony Labs</a>
          </div>
        </aside>
        <button type="button" class="fr-promo-pulsar" id="fr-promo-pulsar" aria-label="Proyectos Musicantes">
          <span class="fr-promo-pulsar-ring" aria-hidden="true"></span>
          <img src="${escapeHtml(chrome.runtime.getURL('icons/musicantes-isotipo.png'))}" alt="Musicantes" />
        </button>
      </div>

      <div class="fr-toast" id="fr-toast" role="status" aria-live="polite">
        <span id="fr-toast-msg"></span>
        <button class="fr-btn" id="fr-toast-close">Cerrar</button>
      </div>
    `;

    shadow.appendChild(root);
    const articleEl = shadow.getElementById('fr-article');
    articleEl.innerHTML = currentArticle.html || (ytNoSubtitlesNotice
      ? '<p>Este video no tiene subtítulos disponibles para transcribir.</p>'
      : '<p>No se encontró contenido principal legible en esta página.</p>');
    initCarousels(articleEl);

    articleEl.addEventListener('click', (e) => {
      const tsLink = e.target?.closest?.('a.fr-yt-ts');
      if (!tsLink) return;
      const video = document.querySelector('video');
      if (!video) return;
      e.preventDefault();
      video.currentTime = Number(tsLink.dataset.ytSec || 0);
      showToast(`Video en ${tsLink.textContent}`);
    });

    document.documentElement.appendChild(hostEl);
    if (ytNoSubtitlesNotice) {
      showToast('Este video no tiene subtítulos disponibles para transcribir');
    }

    initControls(root, articleEl);
    initPromoPopup(root);
    initOutline(root, articleEl, currentArticle.outline);
    initLineFocus(root);
    initDeleteMode(root, articleEl);
    initAutoScroll(root);
    initSelectionToolbar(root, articleEl);
    initNotesDrawer(root, articleEl);
    initRefsDrawer(root, articleEl);
    initStickyNotes(root, articleEl);
    initSaveAndExport(root, articleEl);
    initTags(root, articleEl);
    initTTS(root, articleEl, currentArticle.lang);
    initPageTranslator(root, articleEl);
    initMultiSearch(root, articleEl);
    sideRailObserver = initSideRail(root);
    toolbarResizeObserver = initResponsiveToolbar(root);
    bindShortcuts();
  }

  function initCarousels(articleEl) {
    if (!articleEl) return;
    const carousels = articleEl.querySelectorAll('.fr-carousel');
    const prevSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>';
    const nextSvg = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

    carousels.forEach((carousel) => {
      const track = carousel.querySelector('.fr-carousel-track');
      const slides = Array.from(carousel.querySelectorAll('.fr-carousel-slide'));
      const prevBtn = carousel.querySelector('.fr-carousel-prev');
      const nextBtn = carousel.querySelector('.fr-carousel-next');
      const dotsWrap = carousel.querySelector('.fr-carousel-dots');
      const counterEl = carousel.querySelector('.fr-carousel-counter');
      if (!track || slides.length === 0) return;

      if (prevBtn) prevBtn.innerHTML = prevSvg;
      if (nextBtn) nextBtn.innerHTML = nextSvg;

      const hasCaptions = slides.some((slide) => Boolean(slide.dataset?.caption));
      let captionEl = carousel.querySelector('.fr-carousel-caption');
      if (hasCaptions && !captionEl) {
        captionEl = document.createElement('div');
        captionEl.className = 'fr-carousel-caption';
        const footer = carousel.querySelector('.fr-carousel-footer');
        if (footer && footer.parentNode === carousel) {
          carousel.insertBefore(captionEl, footer);
        } else if (track.parentNode) {
          track.parentNode.insertBefore(captionEl, track.nextSibling);
        } else {
          carousel.appendChild(captionEl);
        }
      }

      const dots = [];
      if (dotsWrap) {
        dotsWrap.innerHTML = '';
        slides.forEach((_, idx) => {
          const dot = document.createElement('button');
          dot.type = 'button';
          dot.className = 'fr-carousel-dot';
          dot.setAttribute('aria-label', `Ir a foto ${idx + 1}`);
          dot.addEventListener('click', () => goTo(idx));
          dotsWrap.appendChild(dot);
          dots.push(dot);
        });
      }

      const currentIndex = () => {
        const w = track.clientWidth;
        if (!w) return 0;
        return Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / w)));
      };

      const updateUI = (idx) => {
        dots.forEach((dot, i) => {
          dot.classList.toggle('active', i === idx);
          dot.setAttribute('aria-current', i === idx ? 'true' : 'false');
        });
        if (counterEl) {
          counterEl.textContent = `${idx + 1} / ${slides.length}`;
        }
        if (captionEl) {
          const captionText = slides[idx]?.dataset?.caption || '';
          captionEl.textContent = captionText;
          captionEl.hidden = !captionText;
        }
        if (prevBtn) prevBtn.disabled = idx <= 0;
        if (nextBtn) nextBtn.disabled = idx >= slides.length - 1;
      };

      const goTo = (idx) => {
        const target = Math.max(0, Math.min(slides.length - 1, idx));
        track.scrollTo({ left: target * track.clientWidth, behavior: 'smooth' });
      };

      if (prevBtn) {
        prevBtn.addEventListener('click', () => goTo(currentIndex() - 1));
      }
      if (nextBtn) {
        nextBtn.addEventListener('click', () => goTo(currentIndex() + 1));
      }

      let rafId = 0;
      track.addEventListener('scroll', () => {
        if (rafId) return;
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          updateUI(currentIndex());
        });
      }, { passive: true });

      updateUI(0);
    });
  }

  function stopRefAudio() {
    if (refAudio) {
      const prevBtn = refAudio._btn;
      refAudio.pause();
      refAudio.onloadedmetadata = null;
      refAudio.ontimeupdate = null;
      refAudio.onplay = null;
      refAudio.onpause = null;
      refAudio.onended = null;
      refAudio.onerror = null;
      refAudio.src = '';
      refAudio = null;
      if (prevBtn) {
        const labelEl = prevBtn.querySelector('span');
        if (labelEl) labelEl.textContent = 'Escuchar';
      }
    }
    if (refTts) {
      try {
        refTts.stop();
      } catch (_) {}
      refTts = null;
    }
    if (refTtsBtn) {
      const labelEl = refTtsBtn.querySelector('span');
      if (labelEl) labelEl.textContent = 'Escuchar';
      refTtsBtn = null;
    }
    if (shadow) {
      shadow.querySelectorAll('.fr-ref-audio-btn span').forEach((span) => {
        span.textContent = 'Escuchar';
      });
    }
  }

  function speakReferenceWithTts(text, btn) {
    const cleanText = String(text || '').replace(/\s+/g, ' ').trim();
    if (!cleanText || !window.MicrosoftTTSEngine) return;

    const setBtnLabel = (targetBtn, label) => {
      if (!targetBtn) return;
      const span = targetBtn.querySelector('span');
      if (span) span.textContent = label;
    };

    if (refTts && refTtsBtn === btn && refTts.isPlaying) {
      stopRefAudio();
      setBtnLabel(btn, 'Escuchar');
      return;
    }

    stopRefAudio();
    if (officialAudio && !officialAudio.paused) officialAudio.pause();
    if (tts && tts.isPlaying && !tts.isPaused) tts.pause();

    let playbackStarted = false;

    refTts = new window.MicrosoftTTSEngine({
      engine: prefs.ttsEngine,
      lang: currentArticle?.lang || 'es',
      rate: prefs.ttsRate || 1.0,
      voiceName: prefs.ttsVoice || '',
      azureKey: prefs.azureKey || '',
      azureRegion: prefs.azureRegion || 'eastus',
      azureVoice: prefs.azureVoice || 'es-CO-SalomeNeural',
      googleKey: prefs.googleKey || '',
      googleVoice: prefs.googleVoice || 'es-US-Neural2-A',
      onError: (msg) => {
        showToast(msg);
        if (refTtsBtn === btn) {
          setBtnLabel(btn, 'Escuchar');
          refTtsBtn = null;
        }
      },
      onStateChange: ({ isPlaying }) => {
        if (playbackStarted && !isPlaying && refTtsBtn === btn) {
          setBtnLabel(btn, 'Escuchar');
          refTtsBtn = null;
        }
      },
      onEnd: () => {
        if (refTtsBtn === btn) {
          setBtnLabel(btn, 'Escuchar');
          refTtsBtn = null;
        }
      }
    });

    refTts.setBlocks([{ textContent: cleanText }]);
    refTtsBtn = btn;
    setBtnLabel(btn, 'Detener');
    playbackStarted = true;
    refTts.play(0);
  }

  function exitFocusMode() {
    stopAutoScroll();
    searchApi = null;
    stickyApi = null;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = null;
    }
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (officialAudio) {
      officialAudio.pause();
      officialAudio.ontimeupdate = null;
      officialAudio.onended = null;
      officialAudio.onplay = null;
      officialAudio.onpause = null;
      officialAudio.onerror = null;
      officialAudio.onloadedmetadata = null;
      officialAudio.src = '';
      officialAudio = null;
    }
    stopRefAudio();
    audioPlaybackMode = 'tts';
    togglePlaybackFn = null;
    if (tts) {
      tts.stop();
      tts = null;
    }
    if (sideRailObserver) {
      sideRailObserver.disconnect();
      sideRailObserver = null;
    }
    if (toolbarResizeObserver) {
      toolbarResizeObserver.disconnect();
      toolbarResizeObserver = null;
    }
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
      shadow = null;
    }
    deleteMode = false;
    deletedStack.length = 0;
    stickyNotes = [];
    stickyTopZ = 1;
    stickyRoot = null;
    stickyArticleEl = null;
    notesDrawerTab = 'page';
    notesSearchQuery = '';
    document.documentElement.style.overflow = previousOverflow;
    window.removeEventListener('keydown', onKeyDown, true);
  }

  function toggleFocusMode() {
    if (document.getElementById(HOST_ID)) {
      exitFocusMode();
    } else {
      enterFocusMode();
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    if (!shadow) return;
    const toast = shadow.getElementById('fr-toast');
    const msgEl = shadow.getElementById('fr-toast-msg');
    msgEl.textContent = msg;
    toast.classList.add('visible');
  }

  function parseHexRgb(hex) {
    const clean = String(hex || '').replace('#', '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [252, 252, 250];
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }

  function mixHex(hexA, hexB, weightB) {
    const [r1, g1, b1] = parseHexRgb(hexA);
    const [r2, g2, b2] = parseHexRgb(hexB);
    const w = Math.min(1, Math.max(0, weightB));
    const toHex = (n) => Math.round(n).toString(16).padStart(2, '0');
    return `#${toHex(r1 + (r2 - r1) * w)}${toHex(g1 + (g2 - g1) * w)}${toHex(b1 + (b2 - b1) * w)}`;
  }

  function getWcagContrastRatio(hexA, hexB) {
    const relLum = (hex) => {
      const rgb = parseHexRgb(hex).map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    };
    const l1 = relLum(hexA);
    const l2 = relLum(hexB);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function applyCustomThemeVars(root) {
    const bg = prefs.customBg || '#fcfcfa';
    const text = prefs.customText || '#18181b';
    const accent = prefs.customAccent || '#1d4ed8';
    root.style.setProperty('--fr-bg', bg);
    root.style.setProperty('--fr-surface', mixHex(bg, text, 0.06));
    root.style.setProperty('--fr-text', text);
    root.style.setProperty('--fr-text-secondary', mixHex(text, bg, 0.35));
    root.style.setProperty('--fr-accent', accent);
  }

  function clearCustomThemeVars(root) {
    ['--fr-bg', '--fr-surface', '--fr-text', '--fr-text-secondary', '--fr-accent'].forEach((prop) => {
      root.style.removeProperty(prop);
    });
  }

  function updateContrastBadge() {
    const badge = shadow?.getElementById('fr-custom-contrast-badge');
    if (!badge) return;
    const ratio = getWcagContrastRatio(prefs.customBg || '#fcfcfa', prefs.customText || '#18181b');
    const level = ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'Bajo';
    badge.textContent = `${ratio.toFixed(1)}:1 (${level})`;
  }

  function applyBionicReading(articleEl, enabled) {
    if (!articleEl) return;
    if (!enabled) {
      const spans = articleEl.querySelectorAll('span.fr-bionic-b');
      const parents = new Set();
      spans.forEach((span) => {
        if (span.parentNode) parents.add(span.parentNode);
        span.replaceWith(document.createTextNode(span.textContent || ''));
      });
      parents.forEach((p) => p.normalize());
      return;
    }

    const skipTags = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'KBD', 'SAMP', 'TEXTAREA', 'INPUT']);
    const walker = document.createTreeWalker(articleEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        let el = node.parentElement;
        while (el && el !== articleEl) {
          if (skipTags.has(el.tagName) || el.classList.contains('fr-bionic-b')) {
            return NodeFilter.FILTER_REJECT;
          }
          el = el.parentElement;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodes = [];
    let current;
    while ((current = walker.nextNode())) {
      textNodes.push(current);
    }

    const wordRegex = /[\p{L}\p{N}]+/gu;
    textNodes.forEach((node) => {
      const text = node.nodeValue;
      let lastIndex = 0;
      let match;
      let hasMatch = false;
      const frag = document.createDocumentFragment();

      wordRegex.lastIndex = 0;
      while ((match = wordRegex.exec(text)) !== null) {
        hasMatch = true;
        if (match.index > lastIndex) {
          frag.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
        }
        const word = match[0];
        const splitAt = word.length <= 2 ? 1 : Math.ceil(word.length * 0.45);
        const boldPart = document.createElement('span');
        boldPart.className = 'fr-bionic-b';
        boldPart.textContent = word.slice(0, splitAt);
        frag.appendChild(boldPart);
        if (splitAt < word.length) {
          frag.appendChild(document.createTextNode(word.slice(splitAt)));
        }
        lastIndex = match.index + word.length;
      }

      if (!hasMatch) return;
      if (lastIndex < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIndex)));
      }
      node.parentNode?.replaceChild(frag, node);
    });
  }

  function initControls(root, articleEl) {
    const progressEl = shadow.getElementById('fr-progress');
    const scrollTrack = shadow.getElementById('fr-scroll-track');
    const scrollThumb = shadow.getElementById('fr-scroll-thumb');
    const scrollPctEl = shadow.getElementById('fr-scroll-pct');
    const toolbarEl = shadow.querySelector('.fr-toolbar');
    const zenHoverZone = shadow.getElementById('fr-zen-hover-zone');
    const rulerEl = shadow.getElementById('fr-dyslexia-ruler');
    let lastScrollTop = 0;

    function updateScrollIndicator() {
      const scrollable = root.scrollHeight - root.clientHeight;
      const ratio = scrollable > 0 ? Math.min(1, Math.max(0, root.scrollTop / scrollable)) : 0;
      const pct = Math.round(ratio * 100);
      if (progressEl) {
        progressEl.style.width = pct + '%';
      }
      if (scrollPctEl) {
        scrollPctEl.textContent = pct + '%';
      }
      if (scrollTrack && scrollThumb) {
        const thumbH = scrollThumb.offsetHeight || 48;
        const trackH = scrollTrack.clientHeight || 220;
        const topPx = Math.round(ratio * Math.max(0, trackH - thumbH));
        scrollThumb.style.transform = 'translateY(' + topPx + 'px)';
      }
    }

    updateScrollIndicator();

    if (scrollTrack) {
      scrollTrack.addEventListener('click', (e) => {
        const rect = scrollTrack.getBoundingClientRect();
        const clickRatio = rect.height > 0 ? Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)) : 0;
        const scrollable = Math.max(0, root.scrollHeight - root.clientHeight);
        root.scrollTo({ top: clickRatio * scrollable, behavior: 'smooth' });
      });
    }

    window.addEventListener('resize', updateScrollIndicator);

    root.addEventListener('scroll', () => {
      const scrollTop = root.scrollTop;
      updateScrollIndicator();

      if (prefs.zenMode && toolbarEl) {
        if (scrollTop > lastScrollTop && scrollTop > 80) {
          toolbarEl.classList.add('fr-toolbar-hidden');
        } else if (scrollTop < lastScrollTop) {
          toolbarEl.classList.remove('fr-toolbar-hidden');
        }
      }
      lastScrollTop = scrollTop;

      if (tts?.isPlaying && !tts?.isPaused && prefs.lineFocus > 0 && prefs.followTtsLineFocus !== false) {
        const targetEl = activeBlockEl || articleEl.querySelector('.fr-reading-active');
        if (targetEl) syncLineFocusToElement(targetEl, activeTtsCharOffset);
      }
    });

    if (zenHoverZone && toolbarEl) {
      zenHoverZone.addEventListener('mouseenter', () => {
        if (prefs.zenMode) toolbarEl.classList.remove('fr-toolbar-hidden');
      });
      toolbarEl.addEventListener('mouseenter', () => {
        if (prefs.zenMode) toolbarEl.classList.remove('fr-toolbar-hidden');
      });
    }

    shadow.getElementById('fr-close').addEventListener('click', exitFocusMode);
    shadow.getElementById('fr-toast-close').addEventListener('click', () => {
      shadow.getElementById('fr-toast').classList.remove('visible');
    });

    shadow.getElementById('fr-open-options').addEventListener('click', () => {
      try {
        chrome.runtime?.sendMessage?.({ action: 'open-options' }, () => {
          void chrome.runtime?.lastError;
        });
      } catch (_) {}
    });

    // Font size
    shadow.getElementById('fr-font-dec').addEventListener('click', () => {
      const next = Math.max(14, prefs.fontSize - 1);
      root.style.setProperty('--fr-font-size', `${next}px`);
      savePrefs({ fontSize: next });
      updateLineFocusOverlay();
      updateScrollIndicator();
    });
    shadow.getElementById('fr-font-inc').addEventListener('click', () => {
      const next = Math.min(30, prefs.fontSize + 1);
      root.style.setProperty('--fr-font-size', `${next}px`);
      savePrefs({ fontSize: next });
      updateLineFocusOverlay();
      updateScrollIndicator();
    });

    // Font family
    const fontSelect = shadow.getElementById('fr-font-family');
    fontSelect.value = prefs.font;
    fontSelect.addEventListener('change', (e) => {
      root.dataset.font = e.target.value;
      savePrefs({ font: e.target.value });
    });

    // Theme
    const themeSelect = shadow.getElementById('fr-theme');
    const customThemeRow = shadow.getElementById('fr-custom-theme-row');
    themeSelect.value = prefs.theme;
    updateContrastBadge();
    themeSelect.addEventListener('change', (e) => {
      const nextTheme = e.target.value;
      root.dataset.theme = nextTheme;
      savePrefs({ theme: nextTheme });
      if (customThemeRow) {
        customThemeRow.style.display = nextTheme === 'custom' ? 'flex' : 'none';
      }
      if (nextTheme === 'custom') {
        applyCustomThemeVars(root);
        updateContrastBadge();
      } else {
        clearCustomThemeVars(root);
      }
    });

    const customBgInput = shadow.getElementById('fr-custom-bg');
    const customTextInput = shadow.getElementById('fr-custom-text');
    const customAccentInput = shadow.getElementById('fr-custom-accent');
    const handleCustomColorChange = () => {
      savePrefs({
        customBg: customBgInput.value,
        customText: customTextInput.value,
        customAccent: customAccentInput.value
      });
      if (prefs.theme === 'custom') {
        applyCustomThemeVars(root);
      }
      updateContrastBadge();
    };
    customBgInput?.addEventListener('input', handleCustomColorChange);
    customTextInput?.addEventListener('input', handleCustomColorChange);
    customAccentInput?.addEventListener('input', handleCustomColorChange);

    // Width controls
    const getWidthPx = () => parseInt(prefs.width, 10) || 680;
    shadow.getElementById('fr-width-dec').addEventListener('click', () => {
      const next = Math.max(480, getWidthPx() - 60);
      const val = `${next}px`;
      root.style.setProperty('--fr-max-width', val);
      savePrefs({ width: val });
    });
    shadow.getElementById('fr-width-inc').addEventListener('click', () => {
      const next = Math.min(1280, getWidthPx() + 60);
      const val = `${next}px`;
      root.style.setProperty('--fr-max-width', val);
      savePrefs({ width: val });
    });

    // New sticky note toolbar button
    const newStickyToolbarBtn = shadow.getElementById('fr-new-sticky-btn');
    newStickyToolbarBtn?.addEventListener('click', () => {
      stickyApi?.create();
    });

    // Settings popover
    const settingsBtn = shadow.getElementById('fr-settings-toggle');
    const popover = shadow.getElementById('fr-settings-popover');
    const settingsBackdrop = shadow.getElementById('fr-settings-backdrop');
    const settingsCloseBtn = shadow.getElementById('fr-settings-close');
    const helpBtn = shadow.getElementById('fr-help-toggle');
    const helpModal = shadow.getElementById('fr-help-modal');
    const helpBackdrop = shadow.getElementById('fr-help-backdrop');
    const helpCloseBtn = shadow.getElementById('fr-help-close');
    const closeSettingsModal = () => {
      popover.classList.remove('open');
      settingsBackdrop?.classList.remove('open');
      settingsBtn.classList.remove('active');
    };
    const closeHelpModal = () => {
      helpModal?.classList.remove('open');
      helpBackdrop?.classList.remove('open');
      helpBtn?.classList.remove('active');
    };
    settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeHelpModal();
      const open = popover.classList.toggle('open');
      settingsBackdrop?.classList.toggle('open', open);
      settingsBtn.classList.toggle('active', open);
    });
    settingsCloseBtn?.addEventListener('click', closeSettingsModal);
    settingsBackdrop?.addEventListener('click', closeSettingsModal);
    helpBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeSettingsModal();
      const open = helpModal?.classList.toggle('open');
      helpBackdrop?.classList.toggle('open', open);
      helpBtn.classList.toggle('active', open);
    });
    helpCloseBtn?.addEventListener('click', closeHelpModal);
    helpBackdrop?.addEventListener('click', closeHelpModal);
    root.addEventListener('click', (e) => {
      if (popover.classList.contains('open') && !popover.contains(e.target) && e.target !== settingsBtn) {
        closeSettingsModal();
      }
      if (helpModal?.classList.contains('open') && !helpModal.contains(e.target) && e.target !== helpBtn) {
        closeHelpModal();
      }
    });

    shadow.getElementById('fr-lh-range').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      shadow.getElementById('fr-lh-val').textContent = val;
      root.style.setProperty('--fr-line-height', String(val));
      savePrefs({ lineHeight: val });
      updateLineFocusOverlay();
    });

    shadow.getElementById('fr-ls-range').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      shadow.getElementById('fr-ls-val').textContent = `${val}px`;
      root.style.setProperty('--fr-letter-spacing', `${val}px`);
      savePrefs({ letterSpacing: val });
    });

    shadow.getElementById('fr-p-spacing-range').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      shadow.getElementById('fr-p-spacing-val').textContent = `${val}em`;
      root.style.setProperty('--fr-p-spacing', `${val}em`);
      savePrefs({ paragraphSpacing: val });
    });

    const textAlignSelect = shadow.getElementById('fr-text-align');
    textAlignSelect.value = prefs.textAlign || 'left';
    textAlignSelect.addEventListener('change', (e) => {
      root.dataset.align = e.target.value;
      savePrefs({ textAlign: e.target.value });
    });

    const bgPatternSelect = shadow.getElementById('fr-bg-pattern');
    if (bgPatternSelect) {
      bgPatternSelect.value = prefs.bgPattern || 'dots';
      bgPatternSelect.addEventListener('change', (e) => {
        const val = e.target.value;
        root.dataset.bgPattern = val;
        savePrefs({ bgPattern: val });
      });
    }

    shadow.getElementById('fr-as-range').addEventListener('input', (e) => {
      const val = Number(e.target.value);
      shadow.getElementById('fr-as-val').textContent = String(val);
      savePrefs({ autoScrollSpeed: val });
    });

    shadow.getElementById('fr-hl-color').addEventListener('input', (e) => {
      const val = e.target.value;
      root.style.setProperty('--fr-mark-bg', val);
      savePrefs({ highlighterColor: val });
    });

    shadow.getElementById('fr-hide-images').addEventListener('change', (e) => {
      const checked = e.target.checked;
      root.dataset.hideImages = String(checked);
      savePrefs({ hideImages: checked });
    });

    // Dyslexia ruler
    const rulerCb = shadow.getElementById('fr-dyslexia-ruler-cb');
    const syncRuler = (enabled) => {
      if (!rulerEl) return;
      rulerEl.classList.toggle('active', enabled);
      root.dataset.dyslexiaRuler = String(enabled);
    };
    syncRuler(Boolean(prefs.dyslexiaRuler));
    rulerCb?.addEventListener('change', (e) => {
      const checked = e.target.checked;
      syncRuler(checked);
      savePrefs({ dyslexiaRuler: checked });
    });
    root.addEventListener('mousemove', (e) => {
      if (prefs.dyslexiaRuler && rulerEl) {
        rulerEl.style.top = `${e.clientY}px`;
      }
    });

    // Follow TTS with line focus
    const followTtsFocusCb = shadow.getElementById('fr-follow-tts-focus-cb');
    if (followTtsFocusCb) {
      followTtsFocusCb.checked = prefs.followTtsLineFocus !== false;
      followTtsFocusCb.addEventListener('change', (e) => {
        const checked = e.target.checked;
        savePrefs({ followTtsLineFocus: checked });
        if (checked && prefs.lineFocus > 0 && tts?.isPlaying && activeBlockEl) {
          syncLineFocusToElement(activeBlockEl);
        }
      });
    }

    // Bionic reading
    const bionicCb = shadow.getElementById('fr-bionic-cb');
    if (prefs.bionicReading) {
      applyBionicReading(articleEl, true);
    }
    bionicCb?.addEventListener('change', (e) => {
      const checked = e.target.checked;
      applyBionicReading(articleEl, checked);
      savePrefs({ bionicReading: checked });
    });

    // Zen mode
    const zenToggleBtn = shadow.getElementById('fr-zen-toggle');
    const zenCb = shadow.getElementById('fr-zen-cb');
    const setZenMode = (enabled) => {
      root.dataset.zen = String(enabled);
      zenToggleBtn?.classList.toggle('active', enabled);
      if (zenCb) zenCb.checked = enabled;
      if (!enabled && toolbarEl) {
        toolbarEl.classList.remove('fr-toolbar-hidden');
      }
      savePrefs({ zenMode: enabled });
    };
    zenToggleBtn?.classList.toggle('active', Boolean(prefs.zenMode));
    zenToggleBtn?.addEventListener('click', () => setZenMode(!prefs.zenMode));
    zenCb?.addEventListener('change', (e) => setZenMode(e.target.checked));

    const translateSelect = shadow.getElementById('fr-translate-lang');
    translateSelect.value = prefs.translateLang || 'es';
    translateSelect.addEventListener('change', (e) => {
      savePrefs({ translateLang: e.target.value });
    });

    const providerSelect = shadow.getElementById('fr-translate-provider');
    providerSelect.value = prefs.translateProvider || 'google';
    providerSelect.addEventListener('change', (e) => {
      savePrefs({ translateProvider: e.target.value });
    });

    shadow.getElementById('fr-auto-translate-en').addEventListener('change', (e) => {
      savePrefs({ autoTranslateEnglish: e.target.checked });
    });
  }

  function initPromoPopup(root) {
    // Hover/focus behavior handled via CSS on .fr-promo-corner
  }

  function initOutline(root, articleEl, outlineData) {
    const outlineEl = shadow.getElementById('fr-outline');
    const listEl = shadow.getElementById('fr-outline-list');
    const toggleBtn = shadow.getElementById('fr-outline-toggle');

    const items = Array.isArray(outlineData) && outlineData.length > 0
      ? outlineData
      : Array.from(articleEl.querySelectorAll('h1, h2, h3, h4')).map((h, i) => {
          if (!h.id) h.id = `sec-${i + 1}`;
          return { id: h.id, text: h.textContent.trim(), level: Number(h.tagName.slice(1)) };
        });

    if (items.length === 0) {
      listEl.innerHTML = '<li style="font-size:12px;color:var(--fr-muted);padding:4px 8px;">Sin encabezados</li>';
    } else {
      listEl.innerHTML = items
        .map((item) => `<li data-level="${item.level}"><a href="#${escapeHtml(item.id)}" data-target="${escapeHtml(item.id)}">${escapeHtml(item.text)}</a></li>`)
        .join('');
    }

    listEl.addEventListener('click', (e) => {
      const link = e.target?.closest?.('a[data-target]');
      if (!link) return;
      e.preventDefault();
      const target = shadow.getElementById(link.dataset.target);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        listEl.querySelectorAll('a').forEach((a) => a.classList.remove('active'));
        link.classList.add('active');
      }
    });

    const setOutlineOpen = (open) => {
      outlineEl.classList.toggle('open', open);
      toggleBtn.classList.toggle('active', open);
      savePrefs({ showOutline: open });
    };

    if (prefs.showOutline && window.innerWidth > 1180) {
      setOutlineOpen(true);
    }

    toggleBtn.addEventListener('click', () => {
      setOutlineOpen(!outlineEl.classList.contains('open'));
    });
  }

  function updateLineFocusOverlay() {
    if (!shadow) return;
    const topMask = shadow.getElementById('fr-lf-top');
    const bottomMask = shadow.getElementById('fr-lf-bottom');
    const lines = Number(prefs.lineFocus) || 0;

    if (lines === 0) {
      topMask.classList.remove('active');
      bottomMask.classList.remove('active');
      return;
    }

    const linePx = Math.round(prefs.fontSize * (prefs.lineHeight || 1.75));
    const bandHeight = lines * linePx + 14;
    const toolbarHeight = 56;
    const halfBand = bandHeight / 2;

    const bandTop = Math.max(toolbarHeight, Math.min(window.innerHeight - bandHeight, lineFocusY - halfBand));
    const bandBottom = bandTop + bandHeight;

    topMask.classList.add('active');
    bottomMask.classList.add('active');
    topMask.style.top = `${toolbarHeight}px`;
    topMask.style.height = `${Math.max(0, bandTop - toolbarHeight)}px`;
    bottomMask.style.height = `${Math.max(0, window.innerHeight - bandBottom)}px`;
  }

  function getCaretRectAtCharOffset(blockEl, charOffset) {
    if (!blockEl || charOffset < 0) return null;
    const walker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.parentElement?.closest('.fr-postit')) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    let acc = 0;
    let node;
    while ((node = walker.nextNode())) {
      const len = node.nodeValue ? node.nodeValue.length : 0;
      if (acc + len >= charOffset) {
        const range = document.createRange();
        const offset = Math.max(0, Math.min(charOffset - acc, len));
        range.setStart(node, offset);
        range.collapse(true);
        const rect = range.getBoundingClientRect();
        if (rect && rect.height > 0) return rect;
        return null;
      }
      acc += len;
    }
    return null;
  }

  function syncLineFocusToElement(el, charOffset = activeTtsCharOffset) {
    if (!el || !(Number(prefs.lineFocus) > 0) || prefs.followTtsLineFocus === false) return;
    const linePx = Math.round(prefs.fontSize * (prefs.lineHeight || 1.75));
    let targetY = null;

    if (charOffset > 0) {
      const caretRect = getCaretRectAtCharOffset(el, charOffset);
      if (caretRect && caretRect.height > 0) {
        targetY = Math.round(caretRect.top + caretRect.height / 2);
      }
    }

    if (targetY === null) {
      const elRect = el.getBoundingClientRect();
      if (!elRect || (elRect.width === 0 && elRect.height === 0)) return;
      targetY = Math.round(elRect.top + Math.min(linePx / 2, elRect.height / 2));
    }

    if (targetY < 88 || targetY > window.innerHeight - 120) {
      const root = shadow?.querySelector('.fr-root');
      const now = Date.now();
      if (root && now - lastLineFocusScrollAt >= 400) {
        lastLineFocusScrollAt = now;
        root.scrollBy({
          top: targetY - Math.round(window.innerHeight * 0.42),
          behavior: 'smooth'
        });
      }
    }

    lineFocusY = Math.max(72, Math.min(window.innerHeight - 60, targetY));
    updateLineFocusOverlay();
  }

  function initLineFocus(root) {
    const lfSelect = shadow.getElementById('fr-line-focus');
    lfSelect.value = String(prefs.lineFocus || 0);
    updateLineFocusOverlay();

    lfSelect.addEventListener('change', (e) => {
      const val = Number(e.target.value);
      savePrefs({ lineFocus: val });
      updateLineFocusOverlay();
      if (val > 0 && prefs.followTtsLineFocus !== false && tts?.isPlaying && activeBlockEl) {
        syncLineFocusToElement(activeBlockEl);
      }
    });

    root.addEventListener('mousemove', (e) => {
      if (!prefs.lineFocus) return;
      const isTtsActive = Boolean(tts && tts.isPlaying && !tts.isPaused);
      const isOfficialActive = Boolean(audioPlaybackMode === 'audio' && officialAudio && !officialAudio.paused && !officialAudio.ended);
      if ((isTtsActive || isOfficialActive) && prefs.followTtsLineFocus !== false) return;
      lineFocusY = e.clientY;
      updateLineFocusOverlay();
    });
  }

  function setDeleteMode(root, active) {
    deleteMode = active;
    root.classList.toggle('fr-delete-mode', active);
    const btn = shadow.getElementById('fr-delete-btn');
    if (btn) btn.classList.toggle('active', active);
    if (!active && hoveredDeleteEl) {
      hoveredDeleteEl.classList.remove('fr-delete-hover');
      hoveredDeleteEl = null;
    }
  }

  function describeDeletedElement(target, articleEl) {
    return {
      tag: target.tagName ? target.tagName.toLowerCase() : '',
      id: target.id || '',
      classes: Array.from(target.classList || []).filter((c) => !c.startsWith('fr-delete')),
      textSample: (target.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160),
      links: Array.from(target.querySelectorAll('a[href]')).slice(0, 5).map((a) => a.getAttribute('href')),
      htmlSample: (target.outerHTML || '').slice(0, 360)
    };
  }

  function initDeleteMode(root, articleEl) {
    const deleteBtn = shadow.getElementById('fr-delete-btn');
    const undoBtn = shadow.getElementById('fr-undo-btn');
    const exportCleanBtn = shadow.getElementById('fr-export-clean-json');

    deleteBtn.addEventListener('click', () => {
      setDeleteMode(root, !deleteMode);
      if (deleteMode) {
        showToast('Modo limpieza activo: haz clic en cualquier elemento para eliminarlo (Esc para salir)');
      }
    });

    articleEl.addEventListener('mouseover', (e) => {
      if (!deleteMode) return;
      const target = e.target;
      if (!target || target === articleEl) return;
      if (hoveredDeleteEl && hoveredDeleteEl !== target) {
        hoveredDeleteEl.classList.remove('fr-delete-hover');
      }
      hoveredDeleteEl = target;
      hoveredDeleteEl.classList.add('fr-delete-hover');
    });

    articleEl.addEventListener('click', (e) => {
      if (!deleteMode) return;
      const target = e.target;
      if (!target || target === articleEl) return;
      e.preventDefault();
      e.stopPropagation();

      target.classList.remove('fr-delete-hover');
      deletedStack.push({
        parent: target.parentNode,
        nextSibling: target.nextSibling,
        el: target,
        meta: describeDeletedElement(target, articleEl)
      });
      target.remove();
      hoveredDeleteEl = null;
      undoBtn.style.display = 'inline-flex';
      if (exportCleanBtn) exportCleanBtn.style.display = 'inline-flex';
      if (isSavedArticle) autoSaveIfPersisted(articleEl);
    }, true);

    undoBtn.addEventListener('click', () => {
      const entry = deletedStack.pop();
      if (entry && entry.parent) {
        entry.parent.insertBefore(entry.el, entry.nextSibling);
        if (isSavedArticle) autoSaveIfPersisted(articleEl);
      }
      if (deletedStack.length === 0) {
        undoBtn.style.display = 'none';
        if (exportCleanBtn) exportCleanBtn.style.display = 'none';
      }
    });

    if (exportCleanBtn) {
      exportCleanBtn.addEventListener('click', async () => {
        const payload = {
          domain: window.location.hostname,
          url: window.location.href,
          extractor: currentArticle?.isEcNews ? 'ec-news' : currentArticle?.isGlobalNews ? 'global-news' : currentArticle?.isChurchStudy ? 'church' : 'generic',
          removedCount: deletedStack.length,
          removedElements: deletedStack.map((item) => item.meta).filter(Boolean)
        };
        const jsonText = JSON.stringify(payload, null, 2);
        try {
          await navigator.clipboard.writeText(jsonText);
          showToast('JSON de elementos eliminados copiado al portapapeles');
        } catch {
          const ta = document.createElement('textarea');
          ta.value = jsonText;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          showToast('JSON de elementos eliminados copiado al portapapeles');
        }
      });
    }
  }

  function stopAutoScroll() {
    if (autoScrollRaf) {
      cancelAnimationFrame(autoScrollRaf);
      autoScrollRaf = null;
    }
    autoScrollLastTs = 0;
    const btn = shadow?.getElementById('fr-autoscroll-btn');
    if (btn) btn.classList.remove('active');
  }

  function initAutoScroll(root) {
    const btn = shadow.getElementById('fr-autoscroll-btn');

    const step = (ts) => {
      if (!autoScrollLastTs) autoScrollLastTs = ts;
      const dt = (ts - autoScrollLastTs) / 1000;
      autoScrollLastTs = ts;

      const speed = Number(prefs.autoScrollSpeed) || 45;
      root.scrollTop += speed * dt;

      if (root.scrollTop + root.clientHeight >= root.scrollHeight - 2) {
        stopAutoScroll();
        return;
      }
      autoScrollRaf = requestAnimationFrame(step);
    };

    btn.addEventListener('click', () => {
      if (autoScrollRaf) {
        stopAutoScroll();
      } else {
        btn.classList.add('active');
        autoScrollLastTs = 0;
        autoScrollRaf = requestAnimationFrame(step);
      }
    });

    root.addEventListener('wheel', () => {
      if (autoScrollRaf) stopAutoScroll();
    }, { passive: true });
  }

  function syncPostitForMark(mark, articleEl) {
    const noteId = mark.dataset.noteId;
    const existing = articleEl.querySelector(`.fr-postit[data-for-note="${noteId}"]`);
    const noteText = (mark.dataset.note || '').trim();
    if (!noteText) {
      if (existing) existing.remove();
      return;
    }
    const postit = existing || document.createElement('span');
    postit.className = 'fr-postit';
    postit.dataset.forNote = noteId;
    postit.setAttribute('contenteditable', 'false');
    postit.title = 'Clic para editar o quitar Post-it';
    postit.textContent = noteText;
    if (mark.dataset.color) {
      postit.style.backgroundColor = mark.dataset.color;
    }
    if (!existing && mark.parentNode) {
      mark.parentNode.insertBefore(postit, mark.nextSibling);
    }
  }

  function removeMarkAndPostit(mark, articleEl) {
    const noteId = mark.dataset.noteId;
    articleEl.querySelectorAll(`.fr-postit[data-for-note="${noteId}"]`).forEach((p) => p.remove());
    articleEl.querySelectorAll(`mark.fr-mark[data-note-id="${noteId}"]`).forEach((m) => {
      const parent = m.parentNode;
      while (m.firstChild) parent.insertBefore(m.firstChild, m);
      m.remove();
    });
    removeTaggedHighlight(noteId);
  }

  function wrapRangeWithMark(range, noteText, articleEl, customColor = null, tags = []) {
    const noteId = `fr-note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const color = customColor || prefs.highlighterColor || '#fef08a';
    const parsedTags = Array.isArray(tags) ? parseHighlightTags(tags.join(',')) : parseHighlightTags(tags);

    const createMark = () => {
      const m = document.createElement('mark');
      m.className = 'fr-mark';
      m.dataset.noteId = noteId;
      m.dataset.color = color;
      m.style.backgroundColor = color;
      if (noteText) {
        m.dataset.note = noteText;
        m.dataset.hasNote = 'true';
        m.title = noteText;
      }
      if (parsedTags.length > 0) {
        m.dataset.tags = parsedTags.join(',');
      }
      return m;
    };

    // Collect intersecting text nodes so multi-paragraph highlights wrap each text node cleanly
    const rootNode = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentNode
      : range.commonAncestorContainer;

    const textNodes = [];
    const walker = document.createTreeWalker(rootNode, NodeFilter.SHOW_TEXT, null);
    let node = walker.nextNode();
    while (node) {
      if (node.nodeValue && node.nodeValue.trim().length > 0 && range.intersectsNode(node)) {
        if (!node.parentElement?.closest('.fr-postit')) {
          textNodes.push(node);
        }
      }
      node = walker.nextNode();
    }

    let lastMark = null;
    if (textNodes.length > 0) {
      for (const tn of textNodes) {
        const subRange = document.createRange();
        const startOff = tn === range.startContainer ? range.startOffset : 0;
        const endOff = tn === range.endContainer ? range.endOffset : tn.nodeValue.length;
        if (startOff >= endOff) continue;
        subRange.setStart(tn, startOff);
        subRange.setEnd(tn, endOff);
        const m = createMark();
        subRange.surroundContents(m);
        lastMark = m;
      }
    } else {
      const m = createMark();
      try {
        range.surroundContents(m);
      } catch (_) {
        const frag = range.extractContents();
        m.appendChild(frag);
        range.insertNode(m);
      }
      lastMark = m;
    }

    if (lastMark) {
      syncPostitForMark(lastMark, articleEl);
    }
    if (parsedTags.length > 0) {
      const quoteText = Array.from(articleEl.querySelectorAll(`mark.fr-mark[data-note-id="${noteId}"]`))
        .map((m) => m.textContent.trim())
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      upsertTaggedHighlight(noteId, {
        quote: quoteText,
        note: noteText,
        tags: parsedTags,
        color
      }).then(() => renderNotesList(articleEl));
    }
    renderNotesList(articleEl);
    if (isSavedArticle) autoSaveIfPersisted(articleEl);
    return noteId;
  }

  function initSelectionToolbar(root, articleEl) {
    const selToolbar = shadow.getElementById('fr-sel-toolbar');
    const noteBox = shadow.getElementById('fr-sel-note-box');
    const noteInput = shadow.getElementById('fr-sel-note-input');
    const tagInput = shadow.getElementById('fr-sel-tag-input');
    const tagSuggestionsEl = shadow.getElementById('fr-sel-tag-suggestions');
    const notePopover = shadow.getElementById('fr-note-popover');
    const noteEditInput = shadow.getElementById('fr-note-edit-input');
    const noteEditTagsInput = shadow.getElementById('fr-note-edit-tags');

    const refreshTagSuggestions = async () => {
      if (!tagSuggestionsEl) return;
      const map = await loadTaggedHighlights();
      const allTags = new Set();
      Object.values(map).forEach((entry) => {
        if (Array.isArray(entry?.tags)) entry.tags.forEach((t) => allTags.add(t));
      });
      tagSuggestionsEl.innerHTML = '';
      Array.from(allTags).sort().forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t;
        tagSuggestionsEl.appendChild(opt);
      });
    };

    function hidePopovers() {
      selToolbar.classList.remove('open');
      noteBox.classList.remove('open');
      notePopover.classList.remove('open');
    }

    articleEl.addEventListener('mouseup', (e) => {
      if (deleteMode) return;
      if (e.target?.closest?.('mark.fr-mark') || e.target?.closest?.('.fr-postit')) return;

      const sel = shadow.getSelection ? shadow.getSelection() : window.getSelection();
      if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
        selToolbar.classList.remove('open');
        noteBox.classList.remove('open');
        return;
      }

      const text = sel.toString().trim();
      if (!text) return;

      const range = sel.getRangeAt(0);
      if (!articleEl.contains(range.commonAncestorContainer)) return;

      savedSelectionRange = range.cloneRange();
      savedSelectionText = text;
      const rect = range.getBoundingClientRect();

      selToolbar.classList.add('open');
      noteBox.classList.remove('open');
      noteInput.value = '';
      if (tagInput) tagInput.value = '';

      const tbWidth = selToolbar.offsetWidth || 240;
      const left = Math.max(12, Math.min(window.innerWidth - tbWidth - 12, rect.left + rect.width / 2 - tbWidth / 2));
      const top = Math.max(64, rect.top - 48);
      selToolbar.style.left = `${left}px`;
      selToolbar.style.top = `${top}px`;
    });

    root.addEventListener('mousedown', (e) => {
      if (!selToolbar.contains(e.target) && !notePopover.contains(e.target) && !e.target?.closest?.('mark.fr-mark') && !e.target?.closest?.('.fr-postit')) {
        hidePopovers();
      }
    });

    const swatchesEl = shadow.getElementById('fr-sel-swatches');
    function syncActiveSwatch() {
      const active = (prefs.highlighterColor || '#fef08a').toLowerCase();
      swatchesEl.querySelectorAll('.fr-swatch').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.color.toLowerCase() === active);
      });
    }
    syncActiveSwatch();

    swatchesEl.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('.fr-swatch');
      if (!btn) return;
      const color = btn.dataset.color;
      root.style.setProperty('--fr-mark-bg', color);
      savePrefs({ highlighterColor: color });
      const hlInput = shadow.getElementById('fr-hl-color');
      if (hlInput) hlInput.value = color;
      syncActiveSwatch();
      if (savedSelectionRange && !noteBox.classList.contains('open')) {
        wrapRangeWithMark(savedSelectionRange, '', articleEl, color);
        (shadow.getSelection ? shadow.getSelection() : window.getSelection())?.removeAllRanges();
        hidePopovers();
      }
    });

    shadow.getElementById('fr-sel-highlight').addEventListener('click', () => {
      if (!savedSelectionRange) return;
      wrapRangeWithMark(savedSelectionRange, '', articleEl, prefs.highlighterColor);
      (shadow.getSelection ? shadow.getSelection() : window.getSelection())?.removeAllRanges();
      hidePopovers();
    });

    shadow.getElementById('fr-sel-note-btn').addEventListener('click', () => {
      noteBox.classList.toggle('open');
      if (noteBox.classList.contains('open')) {
        refreshTagSuggestions();
        noteInput.focus();
      }
    });

    shadow.getElementById('fr-sel-note-save').addEventListener('click', () => {
      if (!savedSelectionRange) return;
      const tags = parseHighlightTags(tagInput?.value || '');
      wrapRangeWithMark(savedSelectionRange, noteInput.value.trim(), articleEl, prefs.highlighterColor, tags);
      (shadow.getSelection ? shadow.getSelection() : window.getSelection())?.removeAllRanges();
      hidePopovers();
      if (tags.length > 0) {
        showToast(`Guardado en Etiquetas (${tags.map((t) => `#${t}`).join(', ')})`);
      }
    });

    shadow.getElementById('fr-sel-search').addEventListener('click', () => {
      if (!savedSelectionText) return;
      window.open(`https://www.google.com/search?q=${encodeURIComponent(savedSelectionText)}`, '_blank', 'noopener');
      hidePopovers();
    });

    shadow.getElementById('fr-sel-translate').addEventListener('click', () => {
      if (!savedSelectionText) return;
      const tl = prefs.translateLang || 'es';
      window.open(`https://translate.google.com/?sl=auto&tl=${encodeURIComponent(tl)}&text=${encodeURIComponent(savedSelectionText)}`, '_blank', 'noopener');
      hidePopovers();
    });

    // Click existing highlight mark or post-it to edit/remove
    articleEl.addEventListener('click', (e) => {
      if (deleteMode) return;
      const postit = e.target?.closest?.('.fr-postit');
      const forNote = postit?.dataset?.forNote;
      const escForNote = forNote && typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(forNote) : forNote;
      const mark = e.target?.closest?.('mark.fr-mark') || (escForNote ? articleEl.querySelector(`mark.fr-mark[data-note-id="${escForNote}"]`) : null);
      if (!mark) return;
      e.stopPropagation();

      activeNoteMarkId = mark.dataset.noteId;
      noteEditInput.value = mark.dataset.note || '';
      if (noteEditTagsInput) {
        noteEditTagsInput.value = parseHighlightTags(mark.dataset.tags || '').join(', ');
      }
      refreshTagSuggestions();
      const rect = (postit || mark).getBoundingClientRect();
      notePopover.classList.add('open');
      notePopover.style.left = `${Math.max(12, Math.min(window.innerWidth - 280, rect.left))}px`;
      notePopover.style.top = `${Math.min(window.innerHeight - 150, rect.bottom + 8)}px`;
    });

    shadow.getElementById('fr-note-save-edit').addEventListener('click', () => {
      if (!activeNoteMarkId) return;
      const marks = articleEl.querySelectorAll(`mark.fr-mark[data-note-id="${activeNoteMarkId}"]`);
      if (marks.length > 0) {
        const val = noteEditInput.value.trim();
        const tags = parseHighlightTags(noteEditTagsInput?.value || '');
        marks.forEach((mark) => {
          mark.dataset.note = val;
          if (val) {
            mark.dataset.hasNote = 'true';
            mark.title = val;
          } else {
            delete mark.dataset.hasNote;
            mark.removeAttribute('title');
          }
          if (tags.length > 0) {
            mark.dataset.tags = tags.join(',');
          } else {
            delete mark.dataset.tags;
          }
        });
        syncPostitForMark(marks[marks.length - 1], articleEl);
        const quoteText = Array.from(marks).map((m) => m.textContent.trim()).join(' ').replace(/\s+/g, ' ').trim();
        upsertTaggedHighlight(activeNoteMarkId, {
          quote: quoteText,
          note: val,
          tags,
          color: marks[0].dataset.color || prefs.highlighterColor
        }).then(() => renderNotesList(articleEl));
        renderNotesList(articleEl);
        if (isSavedArticle) autoSaveIfPersisted(articleEl);
      }
      notePopover.classList.remove('open');
    });

    shadow.getElementById('fr-note-remove-mark').addEventListener('click', () => {
      if (!activeNoteMarkId) return;
      const mark = articleEl.querySelector(`mark.fr-mark[data-note-id="${activeNoteMarkId}"]`);
      if (mark) {
        removeMarkAndPostit(mark, articleEl);
        renderNotesList(articleEl);
        if (isSavedArticle) autoSaveIfPersisted(articleEl);
      }
      notePopover.classList.remove('open');
    });
  }

  function collectGroupedNotes(articleEl) {
    const marks = articleEl.querySelectorAll('mark.fr-mark');
    const grouped = new Map();
    marks.forEach((mark) => {
      const noteId = mark.dataset.noteId;
      if (!grouped.has(noteId)) {
        grouped.set(noteId, {
          firstMark: mark,
          quotes: [],
          note: mark.dataset.note || '',
          tags: parseHighlightTags(mark.dataset.tags || ''),
          color: mark.dataset.color || prefs.highlighterColor || '#fef08a'
        });
      }
      grouped.get(noteId).quotes.push(mark.textContent.trim());
    });
    return grouped;
  }

  const STICKY_SVG = {
    edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/></svg>',
    eye: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeOff: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/></svg>',
    minus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
    x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
    externalLink: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>'
  };

  function formatInlineMarkdown(escapedStr) {
    const codeTokens = [];
    let out = String(escapedStr || '').replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${code}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    out = out.replace(/\*\*(.+?)\*\*|__(.+?)__/g, (_, a, b) => `<strong>${a ?? b}</strong>`);
    out = out.replace(/~~(.+?)~~/g, '<s>$1</s>');
    out = out.replace(/(^|[^\w*])\*([^*]+?)\*(?!\*)|(^|[^\w_])_([^_]+?)_(?!_)/g, (m, p1, i1, p2, i2) => {
      if (i1 !== undefined) return `${p1}<em>${i1}</em>`;
      return `${p2}<em>${i2}</em>`;
    });

    return out.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || '');
  }

  function renderStickyMarkdown(rawText) {
    const text = String(rawText || '');
    if (!text.trim()) {
      return '<span class="fr-sticky-empty">Escribe una nota en Markdown</span>';
    }

    const escaped = escapeHtml(text);
    const lines = escaped.split(/\r?\n/);
    const html = [];
    let openList = null;

    const closeList = () => {
      if (openList) {
        html.push(`</${openList}>`);
        openList = null;
      }
    };

    lines.forEach((line, lineIdx) => {
      const trimmed = line.trim();
      if (!trimmed) {
        closeList();
        return;
      }

      const taskMatch = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
      if (taskMatch) {
        closeList();
        const checked = taskMatch[1].toLowerCase() === 'x';
        const inlineMd = formatInlineMarkdown(taskMatch[2]);
        html.push(`<label class="fr-sticky-task-row"><input type="checkbox" class="fr-sticky-task" data-line-idx="${lineIdx}" ${checked ? 'checked' : ''} /><span>${inlineMd}</span></label>`);
        return;
      }

      const hMatch = line.match(/^\s*(#{1,3})\s+(.*)$/);
      if (hMatch) {
        closeList();
        const level = hMatch[1].length;
        html.push(`<h${level}>${formatInlineMarkdown(hMatch[2])}</h${level}>`);
        return;
      }

      const ulMatch = line.match(/^\s*[-*]\s+(.*)$/);
      if (ulMatch) {
        if (openList !== 'ul') {
          closeList();
          openList = 'ul';
          html.push('<ul>');
        }
        html.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
        return;
      }

      const olMatch = line.match(/^\s*\d+\.\s+(.*)$/);
      if (olMatch) {
        if (openList !== 'ol') {
          closeList();
          openList = 'ol';
          html.push('<ol>');
        }
        html.push(`<li>${formatInlineMarkdown(olMatch[1])}</li>`);
        return;
      }

      const bqMatch = line.match(/^\s*&gt;\s?(.*)$/);
      if (bqMatch) {
        closeList();
        html.push(`<blockquote>${formatInlineMarkdown(bqMatch[1])}</blockquote>`);
        return;
      }

      closeList();
      html.push(`<p>${formatInlineMarkdown(line)}</p>`);
    });

    closeList();
    return html.join('');
  }

  function getStickyPageUrl() {
    return currentArticle?.url || window.location.href;
  }

  function clampStickyCoords(x, y, width, height, minimized) {
    const w = Math.max(210, Number(width) || 260);
    const h = minimized ? 40 : Math.max(140, Number(height) || 210);
    const containerW = stickyRoot?.clientWidth || window.innerWidth;
    const containerH = Math.max(window.innerHeight, stickyRoot?.scrollHeight || window.innerHeight);
    const maxX = Math.max(8, containerW - w - 8);
    const maxY = Math.max(64, containerH - h - 16);
    return {
      x: Math.max(8, Math.min(maxX, Math.round(Number(x) || 24))),
      y: Math.max(64, Math.min(maxY, Math.round(Number(y) || 84)))
    };
  }

  function focusStickyNote(noteId) {
    if (!shadow) return;
    const noteEl = shadow.querySelector(`.fr-sticky-note[data-sticky-id="${noteId}"]`);
    const note = stickyNotes.find((n) => n.id === noteId);
    if (!noteEl || !note) return;

    noteEl.style.zIndex = String(++stickyTopZ);
    if (note.minimized) {
      note.minimized = false;
      noteEl.classList.remove('is-minimized');
      const minBtn = noteEl.querySelector('[data-sticky-action="minimize"]');
      if (minBtn) {
        minBtn.innerHTML = STICKY_SVG.minus;
        minBtn.title = 'Minimizar';
      }
      saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes);
    }
    noteEl.classList.add('is-editing');
    const editBtn = noteEl.querySelector('[data-sticky-action="toggle-edit"]');
    if (editBtn) {
      editBtn.classList.add('active');
      editBtn.innerHTML = STICKY_SVG.eye;
      editBtn.title = 'Vista previa Markdown';
    }
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    noteEl.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    noteEl.querySelector('.fr-sticky-body')?.focus();
  }

  function renderStickyNote(note) {
    const layer = shadow?.getElementById('fr-sticky-layer');
    if (!layer) return null;

    const existing = layer.querySelector(`.fr-sticky-note[data-sticky-id="${note.id}"]`);
    if (existing) existing.remove();

    const color = STICKY_COLORS.includes(note.color) ? note.color : 'yellow';
    note.color = color;

    const width = Math.max(210, Number(note.width) || 260);
    const height = Math.max(140, Number(note.height) || 210);
    const clamped = clampStickyCoords(note.x, note.y, width, height, note.minimized);
    note.x = clamped.x;
    note.y = clamped.y;
    note.width = width;
    note.height = height;

    const isInitiallyEditing = !String(note.text || '').trim();

    const noteEl = document.createElement('div');
    noteEl.className = 'fr-sticky-note';
    if (note.minimized) noteEl.classList.add('is-minimized');
    if (note.blurred) noteEl.classList.add('is-blurred');
    if (isInitiallyEditing) noteEl.classList.add('is-editing');
    noteEl.dataset.stickyId = note.id;
    noteEl.dataset.color = color;
    noteEl.style.left = `${note.x}px`;
    noteEl.style.top = `${note.y}px`;
    noteEl.style.width = `${note.width}px`;
    noteEl.style.height = `${note.height}px`;
    noteEl.style.zIndex = String(++stickyTopZ);

    noteEl.innerHTML = `
      <div class="fr-sticky-header">
        <div class="fr-sticky-header-left">
          <button type="button" class="fr-sticky-color-dot" data-sticky-action="color" title="Cambiar color" style="--fr-sticky-dot-color:${STICKY_COLOR_DOTS[color]};"></button>
          <span class="fr-sticky-title">Nota</span>
        </div>
        <div class="fr-sticky-actions">
          <button type="button" class="fr-sticky-btn${isInitiallyEditing ? ' active' : ''}" data-sticky-action="toggle-edit" title="${isInitiallyEditing ? 'Vista previa Markdown' : 'Editar Markdown'}">${isInitiallyEditing ? STICKY_SVG.eye : STICKY_SVG.edit}</button>
          <button type="button" class="fr-sticky-btn${note.blurred ? ' active' : ''}" data-sticky-action="blur" title="${note.blurred ? 'Mostrar contenido' : 'Difuminar por privacidad'}">${note.blurred ? STICKY_SVG.eyeOff : STICKY_SVG.eye}</button>
          <button type="button" class="fr-sticky-btn" data-sticky-action="minimize" title="${note.minimized ? 'Expandir' : 'Minimizar'}">${note.minimized ? STICKY_SVG.plus : STICKY_SVG.minus}</button>
          <button type="button" class="fr-sticky-btn" data-sticky-action="delete" title="Eliminar nota">${STICKY_SVG.x}</button>
        </div>
      </div>
      <textarea class="fr-sticky-body" placeholder="Escribe una nota"></textarea>
      <div class="fr-sticky-preview"></div>
      <div class="fr-sticky-footer">
        <span class="fr-sticky-status"></span>
      </div>
    `;

    const headerEl = noteEl.querySelector('.fr-sticky-header');
    const colorBtn = noteEl.querySelector('[data-sticky-action="color"]');
    const editBtn = noteEl.querySelector('[data-sticky-action="toggle-edit"]');
    const blurBtn = noteEl.querySelector('[data-sticky-action="blur"]');
    const minBtn = noteEl.querySelector('[data-sticky-action="minimize"]');
    const delBtn = noteEl.querySelector('[data-sticky-action="delete"]');
    const bodyEl = noteEl.querySelector('.fr-sticky-body');
    const previewEl = noteEl.querySelector('.fr-sticky-preview');
    const statusEl = noteEl.querySelector('.fr-sticky-status');

    bodyEl.value = note.text || '';
    previewEl.innerHTML = renderStickyMarkdown(note.text || '');

    const setEditingMode = (editing, shouldFocus = false) => {
      noteEl.classList.toggle('is-editing', editing);
      editBtn.classList.toggle('active', editing);
      editBtn.innerHTML = editing ? STICKY_SVG.eye : STICKY_SVG.edit;
      editBtn.title = editing ? 'Vista previa Markdown' : 'Editar Markdown';
      if (!editing) {
        previewEl.innerHTML = renderStickyMarkdown(bodyEl.value);
      } else if (shouldFocus) {
        bodyEl.focus();
      }
    };

    noteEl.addEventListener('pointerdown', () => {
      noteEl.style.zIndex = String(++stickyTopZ);
    });

    // Pointer Events 1:1 drag on header
    let dragState = null;
    headerEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      e.preventDefault();
      try {
        headerEl.setPointerCapture(e.pointerId);
      } catch (_) {}
      dragState = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: note.x,
        origY: note.y,
        moved: false
      };
    });

    headerEl.addEventListener('pointermove', (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;
      if (!dragState.moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      dragState.moved = true;
      const curW = noteEl.offsetWidth || note.width;
      const curH = note.minimized ? 40 : (noteEl.offsetHeight || note.height);
      const pos = clampStickyCoords(dragState.origX + dx, dragState.origY + dy, curW, curH, note.minimized);
      note.x = pos.x;
      note.y = pos.y;
      noteEl.style.left = `${pos.x}px`;
      noteEl.style.top = `${pos.y}px`;
    });

    const finishDrag = (e) => {
      if (!dragState || e.pointerId !== dragState.pointerId) return;
      const wasMoved = dragState.moved;
      dragState = null;
      try {
        if (headerEl.hasPointerCapture(e.pointerId)) {
          headerEl.releasePointerCapture(e.pointerId);
        }
      } catch (_) {}
      if (wasMoved) {
        note.updatedAt = Date.now();
        saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes);
      }
    };
    headerEl.addEventListener('pointerup', finishDrag);
    headerEl.addEventListener('pointercancel', finishDrag);

    // Save resize on pointerup / mouseup
    const checkResizePersist = () => {
      if (note.minimized) return;
      const newW = Math.round(noteEl.offsetWidth);
      const newH = Math.round(noteEl.offsetHeight);
      if (newW >= 210 && newH >= 140 && (Math.abs(newW - note.width) >= 2 || Math.abs(newH - note.height) >= 2)) {
        note.width = newW;
        note.height = newH;
        note.updatedAt = Date.now();
        saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes);
      }
    };
    noteEl.addEventListener('pointerup', checkResizePersist);
    noteEl.addEventListener('mouseup', checkResizePersist);

    // Header actions
    editBtn.addEventListener('click', () => {
      const nextEditing = !noteEl.classList.contains('is-editing');
      setEditingMode(nextEditing, nextEditing);
    });

    colorBtn.addEventListener('click', () => {
      const idx = STICKY_COLORS.indexOf(note.color);
      const nextColor = STICKY_COLORS[(idx + 1) % STICKY_COLORS.length];
      note.color = nextColor;
      note.updatedAt = Date.now();
      noteEl.dataset.color = nextColor;
      colorBtn.style.setProperty('--fr-sticky-dot-color', STICKY_COLOR_DOTS[nextColor]);
      saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes);
      if (stickyArticleEl) renderNotesList(stickyArticleEl);
    });

    blurBtn.addEventListener('click', () => {
      note.blurred = !note.blurred;
      note.updatedAt = Date.now();
      noteEl.classList.toggle('is-blurred', note.blurred);
      blurBtn.classList.toggle('active', note.blurred);
      blurBtn.innerHTML = note.blurred ? STICKY_SVG.eyeOff : STICKY_SVG.eye;
      blurBtn.title = note.blurred ? 'Mostrar contenido' : 'Difuminar por privacidad';
      saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes);
    });

    minBtn.addEventListener('click', () => {
      note.minimized = !note.minimized;
      note.updatedAt = Date.now();
      noteEl.classList.toggle('is-minimized', note.minimized);
      minBtn.innerHTML = note.minimized ? STICKY_SVG.plus : STICKY_SVG.minus;
      minBtn.title = note.minimized ? 'Expandir' : 'Minimizar';
      saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes);
    });

    delBtn.addEventListener('click', () => {
      stickyNotes = stickyNotes.filter((n) => n.id !== note.id);
      noteEl.remove();
      saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes).then(() => {
        if (stickyArticleEl) renderNotesList(stickyArticleEl);
      });
    });

    // Debounced 350ms auto-save on input
    let saveTimer = null;
    bodyEl.addEventListener('input', () => {
      note.text = bodyEl.value;
      note.updatedAt = Date.now();
      statusEl.textContent = 'Guardando...';
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes).then((ok) => {
          statusEl.textContent = ok ? 'Guardado' : '';
          if (stickyArticleEl) renderNotesList(stickyArticleEl);
        });
      }, 350);
    });

    bodyEl.addEventListener('blur', () => {
      setTimeout(() => {
        if (!noteEl.isConnected) return;
        const activeEl = shadow?.activeElement || document.activeElement;
        if (activeEl && noteEl.contains(activeEl)) return;
        previewEl.innerHTML = renderStickyMarkdown(bodyEl.value);
        if (bodyEl.value.trim()) {
          setEditingMode(false);
        }
      }, 80);
    });

    previewEl.addEventListener('click', (e) => {
      if (e.target.closest('a, .fr-sticky-task, .fr-sticky-task-row')) return;
      setEditingMode(true, true);
    });

    previewEl.addEventListener('change', (e) => {
      const checkbox = e.target.closest('.fr-sticky-task');
      if (!checkbox) return;
      const lineIdx = Number(checkbox.dataset.lineIdx);
      const lines = String(note.text || '').split(/\r?\n/);
      if (!Number.isInteger(lineIdx) || lineIdx < 0 || lineIdx >= lines.length) return;
      lines[lineIdx] = lines[lineIdx].replace(/^(\s*[-*]\s+)\[[ xX]\]/, `$1[${checkbox.checked ? 'x' : ' '}]`);
      note.text = lines.join('\n');
      note.updatedAt = Date.now();
      bodyEl.value = note.text;
      previewEl.innerHTML = renderStickyMarkdown(note.text);
      statusEl.textContent = 'Guardando...';
      saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes).then((ok) => {
        statusEl.textContent = ok ? 'Guardado' : '';
        if (stickyArticleEl) renderNotesList(stickyArticleEl);
      });
    });

    layer.appendChild(noteEl);
    return noteEl;
  }

  function createStickyNote(initialText = '') {
    if (!shadow) return null;
    const cascade = (stickyNotes.length % 6) * 26;
    const width = 260;
    const height = 210;
    const startX = Math.max(24, window.innerWidth - width - 36 - cascade);
    const scrollTop = stickyRoot?.scrollTop || 0;
    const startY = Math.max(72, scrollTop + 84 + cascade);
    const pos = clampStickyCoords(startX, startY, width, height, false);

    const note = {
      id: `sn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text: initialText,
      color: 'yellow',
      x: pos.x,
      y: pos.y,
      width,
      height,
      minimized: false,
      blurred: false,
      url: getStickyPageUrl(),
      title: currentArticle?.title || document.title || 'Sin título',
      updatedAt: Date.now()
    };

    stickyNotes.push(note);
    const el = renderStickyNote(note);
    saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes).then(() => {
      if (stickyArticleEl) renderNotesList(stickyArticleEl);
    });
    el?.querySelector('.fr-sticky-body')?.focus();
    return note;
  }

  async function initStickyNotes(root, articleEl) {
    stickyRoot = root;
    stickyArticleEl = articleEl;
    stickyApi = {
      create: (initialText = '') => createStickyNote(initialText)
    };
    const pageUrl = getStickyPageUrl();
    const allMap = await loadAllStickyNotes();
    const savedList = Array.isArray(allMap[pageUrl]) ? allMap[pageUrl] : [];
    stickyNotes = savedList.map((item) => ({ ...item }));
    stickyNotes.forEach((note) => renderStickyNote(note));
    renderNotesList(articleEl);
  }

  function buildNotesMarkdown(articleEl) {
    const grouped = collectGroupedNotes(articleEl);
    const meta = buildCurrentArticleCitationMeta();
    const lines = [`# ${meta.title}`, ''];
    if (meta.author) lines.push(`- **Autor:** ${meta.author}`);
    if (meta.siteName) lines.push(`- **Sitio:** ${meta.siteName}`);
    lines.push(`- **Fuente:** ${meta.url}`);
    lines.push(`- **Fecha de acceso:** ${meta.accessedAt}`);
    lines.push(`- **Cita (APA):** ${formatAcademicCitation(meta, 'apa')}`, '');

    if (grouped.size === 0 && stickyNotes.length === 0) {
      lines.push('_Sin resaltados ni notas._');
      return lines.join('\n');
    }

    if (grouped.size > 0) {
      lines.push('## Resaltados y Notas', '');
      grouped.forEach((entry) => {
        const quote = entry.quotes.join(' ').replace(/\s+/g, ' ').trim();
        lines.push(`> "${quote}"`);
        if (entry.note) {
          lines.push('', `- **Nota:** ${entry.note.trim()}`);
        }
        if (Array.isArray(entry.tags) && entry.tags.length > 0) {
          lines.push(`- **Etiquetas:** ${entry.tags.map((t) => `#${t}`).join(', ')}`);
        }
        lines.push('');
      });
    }

    if (stickyNotes.length > 0) {
      lines.push('## Notas flotantes', '');
      stickyNotes.forEach((note, idx) => {
        const body = (note.text || '').trim() || '(Nota vacía)';
        lines.push(`${idx + 1}. ${body.replace(/\n+/g, ' ')}`);
      });
      lines.push('');
    }

    return lines.join('\n').trim() + '\n';
  }

  async function buildAllNotesMarkdown() {
    const [taggedMap, stickyMap] = await Promise.all([loadTaggedHighlights(), loadAllStickyNotes()]);
    const query = notesSearchQuery.trim().toLowerCase();
    const byUrl = new Map();

    const ensureSource = (url, meta = {}) => {
      const key = String(url || 'sin-url').trim();
      if (!byUrl.has(key)) {
        byUrl.set(key, {
          meta: {
            title: meta.title || formatStickyDomain(key) || 'Fuente',
            author: meta.author || '',
            siteName: meta.siteName || formatStickyDomain(key),
            url: key,
            year: meta.year || String(new Date().getFullYear()),
            accessedAt: meta.accessedAt || new Date().toISOString().slice(0, 10)
          },
          highlights: [],
          stickies: []
        });
      }
      return byUrl.get(key);
    };

    Object.values(taggedMap).forEach((entry) => {
      const matchesQuery = !query ||
        (entry.quote || '').toLowerCase().includes(query) ||
        (entry.note || '').toLowerCase().includes(query) ||
        (entry.title || '').toLowerCase().includes(query) ||
        (entry.author || '').toLowerCase().includes(query) ||
        (Array.isArray(entry.tags) && entry.tags.some((t) => t.includes(query)));
      if (!matchesQuery) return;
      ensureSource(entry.url, entry).highlights.push(entry);
    });

    Object.entries(stickyMap).forEach(([url, arr]) => {
      if (!Array.isArray(arr)) return;
      arr.forEach((note) => {
        const noteUrl = note.url || url;
        const matchesQuery = !query ||
          (note.text || '').toLowerCase().includes(query) ||
          (note.title || '').toLowerCase().includes(query) ||
          noteUrl.toLowerCase().includes(query);
        if (!matchesQuery) return;
        ensureSource(noteUrl, { title: note.title }).stickies.push(note);
      });
    });

    const today = new Date().toISOString().slice(0, 10);
    const lines = ['# Todas las Notas y Resaltados', '', `- **Exportado:** ${today}`, `- **Fuentes:** ${byUrl.size}`, ''];

    if (byUrl.size === 0) {
      lines.push('_Sin notas ni resaltados guardados._');
      return lines.join('\n');
    }

    let idx = 1;
    byUrl.forEach(({ meta, highlights, stickies }) => {
      lines.push(`## ${idx}. ${meta.title}`, '');
      lines.push(`- **Cita (APA):** ${formatAcademicCitation(meta, 'apa')}`);
      if (meta.author) lines.push(`- **Autor:** ${meta.author}`);
      if (meta.url) lines.push(`- **Fuente:** ${meta.url}`);
      lines.push('');

      if (highlights.length > 0) {
        highlights.forEach((entry) => {
          const quote = String(entry.quote || '').replace(/\s+/g, ' ').trim();
          if (quote) lines.push(`> "${quote}"`);
          if (entry.note) lines.push('', `- **Nota:** ${String(entry.note).trim()}`);
          if (Array.isArray(entry.tags) && entry.tags.length > 0) {
            lines.push(`- **Etiquetas:** ${entry.tags.map((t) => `#${t}`).join(', ')}`);
          }
          lines.push('');
        });
      }

      if (stickies.length > 0) {
        lines.push('**Notas flotantes:**', '');
        stickies.forEach((note, sIdx) => {
          const body = String(note.text || '').trim() || '(Nota vacía)';
          lines.push(`${sIdx + 1}. ${body.replace(/\n+/g, ' ')}`);
        });
        lines.push('');
      }
      idx += 1;
    });

    return lines.join('\n').trim() + '\n';
  }

  function formatStickyDomain(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch (_) {
      return url || '';
    }
  }

  function getFilteredTaggedEntries(entries) {
    const query = notesSearchQuery.trim().toLowerCase();
    return entries.filter((item) => {
      const tags = Array.isArray(item.tags) ? item.tags : [];
      if (activeHighlightTagFilter && !tags.includes(activeHighlightTagFilter)) {
        return false;
      }
      if (!query) return true;
      return (
        (item.quote || '').toLowerCase().includes(query) ||
        (item.note || '').toLowerCase().includes(query) ||
        (item.title || '').toLowerCase().includes(query) ||
        (item.author || '').toLowerCase().includes(query) ||
        tags.some((t) => t.includes(query))
      );
    });
  }

  async function renderNotesList(articleEl) {
    const listEl = shadow?.getElementById('fr-notes-list');
    const tagsExportBar = shadow?.getElementById('fr-tags-export-bar');
    if (!listEl) return;

    if (tagsExportBar) {
      tagsExportBar.style.display = notesDrawerTab === 'tags' ? 'flex' : 'none';
    }

    const query = notesSearchQuery.trim().toLowerCase();

    if (notesDrawerTab === 'tags') {
      const map = await loadTaggedHighlights();
      const allEntries = Object.values(map).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const tagCounts = new Map();
      allEntries.forEach((entry) => {
        (Array.isArray(entry.tags) ? entry.tags : []).forEach((t) => {
          tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
        });
      });
      if (activeHighlightTagFilter && !tagCounts.has(activeHighlightTagFilter)) {
        activeHighlightTagFilter = null;
      }

      const chipsEl = shadow?.getElementById('fr-tags-filter-chips');
      if (chipsEl) {
        chipsEl.innerHTML = '';
        if (allEntries.length > 0) {
          const mkChip = (label, tagVal) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = activeHighlightTagFilter === tagVal ? 'fr-tag-chip-btn active' : 'fr-tag-chip-btn';
            btn.textContent = label;
            btn.addEventListener('click', () => {
              activeHighlightTagFilter = tagVal;
              renderNotesList(articleEl);
            });
            return btn;
          };
          chipsEl.appendChild(mkChip(`Todas (${allEntries.length})`, null));
          Array.from(tagCounts.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .forEach(([tag, count]) => {
              chipsEl.appendChild(mkChip(`#${tag} (${count})`, tag));
            });
        }
      }

      const filtered = getFilteredTaggedEntries(allEntries);
      if (filtered.length === 0) {
        listEl.innerHTML = `<p class="fr-notes-empty">${allEntries.length === 0 ? 'Aún no tienes resaltados con etiquetas. Selecciona texto, pulsa "Nota" y escribe una etiqueta (ej: fe, estudio).' : 'No hay resaltados etiquetados con este filtro.'}</p>`;
        return;
      }

      const citeFormat = shadow?.getElementById('fr-tags-cite-format')?.value || 'apa';
      listEl.innerHTML = '';
      filtered.forEach((entry) => {
        const card = document.createElement('div');
        card.className = 'fr-note-card fr-note-card--tagged';
        const tagsHtml = (Array.isArray(entry.tags) ? entry.tags : [])
          .map((t) => `<span class="fr-note-tag-pill">#${escapeHtml(t)}</span>`)
          .join('');
        const noteHtml = entry.note ? `<div class="fr-note-text">${escapeHtml(entry.note)}</div>` : '';
        const domain = formatStickyDomain(entry.url);
        const citationPreview = formatAcademicCitation(entry, citeFormat);
        card.innerHTML = `
          <div class="fr-note-tags-row">${tagsHtml}</div>
          <blockquote class="fr-note-quote" style="border-left-color:${escapeHtml(entry.color || '#fef08a')};">${escapeHtml(entry.quote)}</blockquote>
          ${noteHtml}
          <div class="fr-note-cite-preview" title="${escapeHtml(citationPreview)}">${escapeHtml(entry.title || domain)} · ${escapeHtml(entry.year || '')}</div>
          <div class="fr-note-actions">
            <button class="fr-btn fr-btn-xs" data-action="copy-cite">Copiar cita</button>
            <button class="fr-btn fr-btn-xs" data-action="open-url">Abrir</button>
            <button class="fr-btn fr-btn-xs" data-action="delete-tagged">Quitar</button>
          </div>
        `;
        card.querySelector('[data-action="copy-cite"]').addEventListener('click', () => {
          const fmt = shadow?.getElementById('fr-tags-cite-format')?.value || 'apa';
          const inc = shadow?.getElementById('fr-tags-include-quote')?.checked !== false;
          const out = formatTaggedHighlightsExport([entry], fmt, inc);
          navigator.clipboard?.writeText(out).then(() => showToast(`Cita ${fmt.toUpperCase()} copiada`));
        });
        card.querySelector('[data-action="open-url"]').addEventListener('click', () => {
          if (entry.url) window.open(entry.url, '_blank', 'noopener,noreferrer');
        });
        card.querySelector('[data-action="delete-tagged"]').addEventListener('click', async () => {
          await removeTaggedHighlight(entry.id);
          const mark = articleEl.querySelector(`mark.fr-mark[data-note-id="${entry.id}"]`);
          if (mark) {
            articleEl.querySelectorAll(`mark.fr-mark[data-note-id="${entry.id}"]`).forEach((m) => {
              delete m.dataset.tags;
            });
            if (isSavedArticle) autoSaveIfPersisted(articleEl);
          }
          renderNotesList(articleEl);
        });
        listEl.appendChild(card);
      });
      return;
    }

    if (notesDrawerTab === 'all') {
      const allMap = await loadAllStickyNotes();
      const allEntries = [];
      Object.entries(allMap).forEach(([url, arr]) => {
        if (!Array.isArray(arr)) return;
        arr.forEach((note) => {
          allEntries.push({ ...note, url: note.url || url });
        });
      });

      allEntries.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

      const filtered = query
        ? allEntries.filter((n) =>
            (n.text || '').toLowerCase().includes(query) ||
            (n.title || '').toLowerCase().includes(query) ||
            (n.url || '').toLowerCase().includes(query)
          )
        : allEntries;

      if (filtered.length === 0) {
        listEl.innerHTML = `<p class="fr-notes-empty">${query ? 'No hay notas que coincidan con la búsqueda.' : 'No tienes notas flotantes guardadas en ninguna página.'}</p>`;
        return;
      }

      listEl.innerHTML = '';
      filtered.forEach((note) => {
        const color = STICKY_COLORS.includes(note.color) ? note.color : 'yellow';
        const domain = formatStickyDomain(note.url);
        const excerpt = (note.text || '').trim() || '(Nota vacía)';
        const card = document.createElement('div');
        card.className = 'fr-note-card';
        card.innerHTML = `
          <div class="fr-note-card-meta">
            <span class="fr-note-swatch" style="background:${STICKY_COLOR_DOTS[color]};"></span>
            <span class="fr-note-card-domain" title="${escapeHtml(note.title || note.url)}">${escapeHtml(note.title || domain)} · ${escapeHtml(domain)}</span>
          </div>
          <div class="fr-note-text">${escapeHtml(excerpt.length > 180 ? excerpt.slice(0, 180) + '…' : excerpt)}</div>
          <div class="fr-note-actions">
            <button class="fr-btn fr-btn-xs" data-action="open-url" title="Abrir página en nueva pestaña">${STICKY_SVG.externalLink}<span>Abrir</span></button>
            <button class="fr-btn fr-btn-xs" data-action="delete-global">Quitar</button>
          </div>
        `;

        card.querySelector('[data-action="open-url"]').addEventListener('click', () => {
          if (note.url) window.open(note.url, '_blank', 'noopener,noreferrer');
        });

        card.querySelector('[data-action="delete-global"]').addEventListener('click', async () => {
          const freshMap = await loadAllStickyNotes();
          const list = Array.isArray(freshMap[note.url]) ? freshMap[note.url] : [];
          const nextList = list.filter((item) => item.id !== note.id);
          await saveStickyNotesForUrl(note.url, nextList);
          if (note.url === getStickyPageUrl()) {
            stickyNotes = stickyNotes.filter((item) => item.id !== note.id);
            shadow?.querySelector(`.fr-sticky-note[data-sticky-id="${note.id}"]`)?.remove();
          }
          renderNotesList(articleEl);
        });

        listEl.appendChild(card);
      });
      return;
    }

    // Tab: 'page'
    const grouped = collectGroupedNotes(articleEl);
    const filteredHighlights = [];
    grouped.forEach((entry, noteId) => {
      const quote = entry.quotes.join(' ');
      const noteText = entry.note || '';
      if (!query || quote.toLowerCase().includes(query) || noteText.toLowerCase().includes(query)) {
        filteredHighlights.push({ entry, noteId, quote, noteText });
      }
    });

    const filteredStickies = stickyNotes.filter((n) =>
      !query || (n.text || '').toLowerCase().includes(query)
    );

    if (filteredHighlights.length === 0 && filteredStickies.length === 0) {
      listEl.innerHTML = `<p class="fr-notes-empty">${query ? 'No hay resultados en esta página.' : 'Selecciona texto del artículo para resaltarlo o pulsa "Nueva nota" (Alt+N) para crear una nota flotante.'}</p>`;
      return;
    }

    listEl.innerHTML = '';

    if (filteredStickies.length > 0) {
      const stickyHeading = document.createElement('div');
      stickyHeading.className = 'fr-notes-section-title';
      stickyHeading.textContent = `Notas flotantes (${filteredStickies.length})`;
      listEl.appendChild(stickyHeading);

      filteredStickies.forEach((note) => {
        const color = STICKY_COLORS.includes(note.color) ? note.color : 'yellow';
        const excerpt = (note.text || '').trim() || '(Nota vacía)';
        const card = document.createElement('div');
        card.className = 'fr-note-card fr-note-card--sticky';
        card.innerHTML = `
          <div class="fr-note-card-meta">
            <span class="fr-note-swatch" style="background:${STICKY_COLOR_DOTS[color]};"></span>
            <span class="fr-note-card-domain">Clic para enfocar</span>
          </div>
          <div class="fr-note-text">${escapeHtml(excerpt.length > 180 ? excerpt.slice(0, 180) + '…' : excerpt)}</div>
          <div class="fr-note-actions">
            <button class="fr-btn fr-btn-xs" data-action="delete-sticky">Quitar</button>
          </div>
        `;

        card.addEventListener('click', (e) => {
          if (e.target.closest('[data-action="delete-sticky"]')) return;
          focusStickyNote(note.id);
        });

        card.querySelector('[data-action="delete-sticky"]').addEventListener('click', (e) => {
          e.stopPropagation();
          stickyNotes = stickyNotes.filter((n) => n.id !== note.id);
          shadow?.querySelector(`.fr-sticky-note[data-sticky-id="${note.id}"]`)?.remove();
          saveStickyNotesForUrl(getStickyPageUrl(), stickyNotes).then(() => {
            renderNotesList(articleEl);
          });
        });

        listEl.appendChild(card);
      });
    }

    if (filteredHighlights.length > 0) {
      const hlHeading = document.createElement('div');
      hlHeading.className = 'fr-notes-section-title';
      hlHeading.textContent = `Resaltados (${filteredHighlights.length})`;
      listEl.appendChild(hlHeading);

      filteredHighlights.forEach(({ entry, noteId, quote, noteText }) => {
        const mark = entry.firstMark;
        const isChurchSource = mark?.dataset?.source === 'church';
        const noteMarkup = noteText
          ? `<div class="fr-note-text">${escapeHtml(noteText)}</div>`
          : (isChurchSource ? `<div class="fr-note-text" style="color:var(--fr-muted);font-size:12px;">Resaltado de tu cuenta</div>` : '');
        const tagsMarkup = Array.isArray(entry.tags) && entry.tags.length > 0
          ? `<div class="fr-note-tags-row">${entry.tags.map((t) => `<span class="fr-note-tag-pill">#${escapeHtml(t)}</span>`).join('')}</div>`
          : '';
        const card = document.createElement('div');
        card.className = 'fr-note-card';
        card.innerHTML = `
          ${tagsMarkup}
          <blockquote class="fr-note-quote" style="border-left-color:${escapeHtml(entry.color)};">${escapeHtml(quote)}</blockquote>
          ${noteMarkup}
          <div class="fr-note-actions">
            <button class="fr-btn fr-btn-xs" data-action="copy">Copiar</button>
            <button class="fr-btn fr-btn-xs" data-action="delete">Quitar</button>
          </div>
        `;

        card.querySelector('.fr-note-quote').addEventListener('click', () => {
          mark.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });

        card.querySelector('[data-action="copy"]').addEventListener('click', () => {
          const payload = noteText ? `"${quote}"\nNota: ${noteText}` : quote;
          navigator.clipboard?.writeText(payload).then(() => showToast('Copiado al portapapeles'));
        });

        card.querySelector('[data-action="delete"]').addEventListener('click', () => {
          const targetMark = articleEl.querySelector(`mark.fr-mark[data-note-id="${noteId}"]`);
          if (targetMark) {
            removeMarkAndPostit(targetMark, articleEl);
            renderNotesList(articleEl);
            if (isSavedArticle) autoSaveIfPersisted(articleEl);
          }
        });

        listEl.appendChild(card);
      });
    }
  }

  function initNotesDrawer(root, articleEl) {
    const drawer = shadow.getElementById('fr-notes-drawer');
    const toggleBtn = shadow.getElementById('fr-notes-toggle');
    const closeBtn = shadow.getElementById('fr-notes-close');
    const newStickyBtn = shadow.getElementById('fr-notes-new-sticky');
    const copyMdBtn = shadow.getElementById('fr-notes-copy-md');
    const exportMdBtn = shadow.getElementById('fr-notes-export-md');
    const tabPageBtn = shadow.getElementById('fr-notes-tab-page');
    const tabAllBtn = shadow.getElementById('fr-notes-tab-all');
    const tabTagsBtn = shadow.getElementById('fr-notes-tab-tags');
    const citeFormatSelect = shadow.getElementById('fr-tags-cite-format');
    const includeQuoteCheck = shadow.getElementById('fr-tags-include-quote');
    const copyCiteBtn = shadow.getElementById('fr-tags-copy-cite');
    const exportCiteBtn = shadow.getElementById('fr-tags-export-cite');
    const searchInput = shadow.getElementById('fr-notes-search');

    const setNotesTab = (tabName) => {
      notesDrawerTab = tabName;
      tabPageBtn?.classList.toggle('active', tabName === 'page');
      tabAllBtn?.classList.toggle('active', tabName === 'all');
      tabTagsBtn?.classList.toggle('active', tabName === 'tags');
      renderNotesList(articleEl);
    };

    renderNotesList(articleEl);

    toggleBtn.addEventListener('click', () => {
      const open = drawer.classList.toggle('open');
      toggleBtn.classList.toggle('active', open);
      if (open) {
        shadow.getElementById('fr-refs-drawer')?.classList.remove('open');
        shadow.getElementById('fr-refs-toggle')?.classList.remove('active');
        renderNotesList(articleEl);
      }
    });

    closeBtn.addEventListener('click', () => {
      drawer.classList.remove('open');
      toggleBtn.classList.remove('active');
    });

    newStickyBtn?.addEventListener('click', () => {
      createStickyNote();
    });

    tabPageBtn?.addEventListener('click', () => setNotesTab('page'));
    tabAllBtn?.addEventListener('click', () => setNotesTab('all'));
    tabTagsBtn?.addEventListener('click', () => setNotesTab('tags'));

    citeFormatSelect?.addEventListener('change', () => {
      if (notesDrawerTab === 'tags') renderNotesList(articleEl);
    });

    const getTaggedEntriesForExport = async () => {
      const map = await loadTaggedHighlights();
      const allEntries = Object.values(map).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      return getFilteredTaggedEntries(allEntries);
    };

    copyCiteBtn?.addEventListener('click', async () => {
      const entries = await getTaggedEntriesForExport();
      if (entries.length === 0) {
        showToast('No hay resaltados etiquetados para copiar');
        return;
      }
      const fmt = citeFormatSelect?.value || 'apa';
      const inc = includeQuoteCheck?.checked !== false;
      const text = formatTaggedHighlightsExport(entries, fmt, inc);
      navigator.clipboard?.writeText(text).then(() => {
        showToast(fmt === 'markdown' ? 'Markdown copiado al portapapeles' : `Citas ${fmt.toUpperCase()} copiadas al portapapeles`);
      });
    });

    exportCiteBtn?.addEventListener('click', async () => {
      const entries = await getTaggedEntriesForExport();
      if (entries.length === 0) {
        showToast('No hay resaltados etiquetados para exportar');
        return;
      }
      const fmt = citeFormatSelect?.value || 'apa';
      const inc = includeQuoteCheck?.checked !== false;
      const text = formatTaggedHighlightsExport(entries, fmt, inc);
      const ext = fmt === 'bibtex' ? 'bib' : fmt === 'ris' ? 'ris' : fmt === 'markdown' ? 'md' : 'txt';
      const mime = fmt === 'bibtex'
        ? 'application/x-bibtex;charset=utf-8'
        : fmt === 'markdown'
          ? 'text/markdown;charset=utf-8'
          : 'text/plain;charset=utf-8';
      const tagSlug = activeHighlightTagFilter ? `-${activeHighlightTagFilter}` : '';
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fmt === 'markdown' ? `investigacion${tagSlug}.md` : `citas-${fmt}${tagSlug}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast(`Exportado en formato ${fmt.toUpperCase()}`);
    });

    searchInput?.addEventListener('input', () => {
      notesSearchQuery = searchInput.value;
      renderNotesList(articleEl);
    });

    const getActiveTabMarkdown = async () => {
      if (notesDrawerTab === 'tags') {
        const entries = await getTaggedEntriesForExport();
        const inc = includeQuoteCheck?.checked !== false;
        return formatTaggedHighlightsMarkdown(entries, inc) || '# Notas y Citas de Investigación\n\n_Sin resaltados etiquetados._\n';
      }
      if (notesDrawerTab === 'all') {
        return buildAllNotesMarkdown();
      }
      return buildNotesMarkdown(articleEl);
    };

    copyMdBtn?.addEventListener('click', async () => {
      const md = await getActiveTabMarkdown();
      navigator.clipboard?.writeText(md).then(() => {
        showToast('Resaltados y notas copiados en Markdown');
      });
    });

    exportMdBtn?.addEventListener('click', async () => {
      const md = await getActiveTabMarkdown();
      const baseTitle = notesDrawerTab === 'tags'
        ? `investigacion${activeHighlightTagFilter ? '-' + activeHighlightTagFilter : ''}`
        : notesDrawerTab === 'all'
          ? 'todas-las-notas'
          : (currentArticle?.title || 'notas-lectura');
      const slug = baseTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60) || 'notas-lectura';
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = notesDrawerTab === 'page' ? `${slug}-notas.md` : `${slug}.md`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Archivo Markdown exportado');
    });
  }

  function sanitizeRefHtml(rawHtml) {
    if (!rawHtml) return '';
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html');
    const container = doc.body.firstElementChild;
    if (!container) return '';
    const allowed = new Set(['A', 'EM', 'STRONG', 'I', 'B', 'SPAN', 'SUP', 'SUB', 'BR', 'P']);
    const cleanNode = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        return document.createTextNode(node.textContent || '');
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return null;
      const tag = node.tagName.toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT') return null;
      if (!allowed.has(tag)) {
        const frag = document.createDocumentFragment();
        for (const child of node.childNodes) {
          const cleaned = cleanNode(child);
          if (cleaned) frag.appendChild(cleaned);
        }
        return frag;
      }
      const el = document.createElement(tag.toLowerCase());
      if (tag === 'A') {
        const href = node.getAttribute('href') || '';
        if (href && !/^\s*javascript:/i.test(href)) {
          try {
            const resolved = new URL(href, window.location.origin).href;
            el.setAttribute('href', resolved);
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
          } catch {
            // ignore invalid url
          }
        }
      }
      for (const child of node.childNodes) {
        const cleaned = cleanNode(child);
        if (cleaned) el.appendChild(cleaned);
      }
      return el;
    };
    const out = document.createElement('div');
    for (const child of container.childNodes) {
      const cleaned = cleanNode(child);
      if (cleaned) out.appendChild(cleaned);
    }
    return out.innerHTML;
  }

  function parseScriptureTargetIds(href) {
    const ids = [];
    try {
      const url = new URL(href, window.location.origin);
      const rawSpecs = [];
      const idParam = url.searchParams.get('id');
      if (idParam) rawSpecs.push(idParam);
      if (url.hash) rawSpecs.push(url.hash.replace(/^#/, ''));
      for (const spec of rawSpecs) {
        const parts = spec.split(',');
        for (const part of parts) {
          const trimmed = part.trim();
          const rangeMatch = trimmed.match(/^([a-zA-Z]*)(\d+)-\1?(\d+)$/);
          if (rangeMatch) {
            const prefix = rangeMatch[1] || 'p';
            const start = Number(rangeMatch[2]);
            const end = Number(rangeMatch[3]);
            if (Number.isFinite(start) && Number.isFinite(end) && end >= start && end - start <= 40) {
              for (let n = start; n <= end; n++) ids.push(`${prefix}${n}`);
            }
          } else if (/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
            ids.push(trimmed);
          }
        }
      }
    } catch {
      // ignore invalid URL
    }
    return Array.from(new Set(ids));
  }

  function extractScriptureVersesFromHtml(htmlText, href) {
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');
    const targetIds = parseScriptureTargetIds(href);
    const matched = [];
    const seen = new Set();

    for (const id of targetIds) {
      const el = doc.getElementById(id) || doc.querySelector(`[data-aid="${CSS.escape(id)}"]`);
      if (el && !seen.has(el)) {
        seen.add(el);
        matched.push(el);
      }
    }

    if (matched.length === 0) {
      const highlighted = doc.querySelectorAll('.highlight, .study-note-highlight');
      highlighted.forEach((el) => {
        if (!seen.has(el)) {
          seen.add(el);
          matched.push(el);
        }
      });
    }

    if (matched.length === 0) {
      const fallback = doc.querySelectorAll('.body-block p.verse, .body-block p, .study-summary p');
      for (let i = 0; i < Math.min(4, fallback.length); i++) {
        matched.push(fallback[i]);
      }
    }

    return matched
      .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
  }

  function initSideRail(root) {
    const rail = shadow.getElementById('fr-side-rail');
    const railToggle = shadow.getElementById('fr-side-rail-toggle');
    if (!rail) return null;

    const proxyBtns = Array.from(rail.querySelectorAll('[data-proxy-for]'));
    const syncActive = (origBtn, proxyBtn) => {
      proxyBtn.classList.toggle('active', origBtn.classList.contains('active'));
    };

    const syncToolbarRedundancy = () => {
      const isNarrow = typeof window !== 'undefined' && window.innerWidth <= 900;
      const isCollapsed = rail.classList.contains('is-collapsed');
      const railExpanded = !isNarrow && !isCollapsed;
      const outlineOpen = Boolean(shadow.getElementById('fr-outline')?.classList?.contains('open'));
      proxyBtns.forEach((proxyBtn) => {
        proxyBtn.tabIndex = isCollapsed ? -1 : 0;
        proxyBtn.setAttribute('aria-hidden', String(isCollapsed));
        const targetId = proxyBtn.dataset.proxyFor;
        const origBtn = shadow.getElementById(targetId);
        if (origBtn) {
          const shouldHide = railExpanded && !(outlineOpen && targetId === 'fr-outline-toggle');
          origBtn.classList.toggle('fr-rail-synced-hidden', shouldHide);
          origBtn.tabIndex = shouldHide ? -1 : 0;
          origBtn.setAttribute('aria-hidden', String(shouldHide));
        }
      });
      if (railToggle) {
        railToggle.setAttribute('aria-expanded', String(!isCollapsed));
        railToggle.title = isCollapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral';
        railToggle.setAttribute('aria-label', railToggle.title);
      }
      window.dispatchEvent(new Event('resize'));
    };

    railToggle?.addEventListener('click', (e) => {
      e.stopPropagation();
      rail.classList.toggle('is-collapsed');
      syncToolbarRedundancy();
    });

    window.addEventListener('resize', () => {
      const isNarrow = window.innerWidth <= 900;
      const isCollapsed = rail.classList.contains('is-collapsed');
      const railExpanded = !isNarrow && !isCollapsed;
      const outlineOpen = Boolean(shadow.getElementById('fr-outline')?.classList?.contains('open'));
      proxyBtns.forEach((proxyBtn) => {
        proxyBtn.tabIndex = isCollapsed ? -1 : 0;
        proxyBtn.setAttribute('aria-hidden', String(isCollapsed));
        const targetId = proxyBtn.dataset.proxyFor;
        const origBtn = shadow.getElementById(targetId);
        if (origBtn) {
          const shouldHide = railExpanded && !(outlineOpen && targetId === 'fr-outline-toggle');
          origBtn.classList.toggle('fr-rail-synced-hidden', shouldHide);
          origBtn.tabIndex = shouldHide ? -1 : 0;
          origBtn.setAttribute('aria-hidden', String(shouldHide));
        }
      });
    });

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.target?.id === 'fr-outline') {
          syncToolbarRedundancy();
          continue;
        }
        const origBtn = m.target;
        const proxyBtn = rail.querySelector(`[data-proxy-for="${origBtn.id}"]`);
        if (proxyBtn) syncActive(origBtn, proxyBtn);
      }
    });

    const outlineEl = shadow.getElementById('fr-outline');
    if (outlineEl) {
      observer.observe(outlineEl, { attributes: true, attributeFilter: ['class'] });
    }

    proxyBtns.forEach((proxyBtn) => {
      const targetId = proxyBtn.dataset.proxyFor;
      const origBtn = shadow.getElementById(targetId);
      if (!origBtn) return;

      syncActive(origBtn, proxyBtn);
      observer.observe(origBtn, { attributes: true, attributeFilter: ['class'] });

      proxyBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        shadow.getElementById(targetId)?.click();
      });
    });

    syncToolbarRedundancy();
    return observer;
  }

  function initResponsiveToolbar(root) {
    const toolbar = shadow.querySelector('.fr-toolbar');
    const moreWrap = shadow.getElementById('fr-nav-more-wrap');
    const moreBtn = shadow.getElementById('fr-nav-more-btn');
    const menu = shadow.getElementById('fr-nav-menu');
    if (!toolbar || !moreWrap || !moreBtn || !menu) return null;

    // Ordered from first-to-collapse (wide selects & side-rail duplicates first) to last-to-collapse
    const COLLAPSE_ORDER = [
      { id: 'fr-line-focus', label: 'Enfoque' },
      { id: 'fr-theme', label: 'Tema' },
      { id: 'fr-font-family', label: 'Tipografía' },
      { id: 'fr-tts-rate', label: 'Velocidad' },
      { id: 'fr-width-inc', label: 'Agrandar ancho', keepMenuOpen: true },
      { id: 'fr-width-dec', label: 'Reducir ancho', keepMenuOpen: true },
      { id: 'fr-font-inc', label: 'Aumentar texto', keepMenuOpen: true },
      { id: 'fr-font-dec', label: 'Reducir texto', keepMenuOpen: true },
      { id: 'fr-outline-toggle', label: 'Índice del artículo' },
      { id: 'fr-help-toggle', label: 'Manual de uso' },
      { id: 'fr-zen-toggle', label: 'Modo Zen' },
      { id: 'fr-fullscreen-btn', label: 'Pantalla completa' },
      { id: 'fr-print-btn', label: 'Imprimir / PDF' },
      { id: 'fr-official-pdf-btn', label: 'PDF oficial' },
      { id: 'fr-save-btn', label: 'Guardar offline' },
      { id: 'fr-translate-page-btn', label: 'Traducir artículo' },
      { id: 'fr-search-toggle', label: 'Buscar palabras' },
      { id: 'fr-new-sticky-btn', label: 'Nueva nota flotante' },
      { id: 'fr-refs-toggle', label: 'Escrituras y referencias' },
      { id: 'fr-notes-toggle', label: 'Notas y resaltados' },
      { id: 'fr-delete-btn', label: 'Eliminar elementos' },
      { id: 'fr-autoscroll-btn', label: 'Auto-Scroll' },
      { id: 'fr-tts-stop', label: 'Detener lectura' },
      { id: 'fr-tts-next', label: 'Siguiente párrafo' },
      { id: 'fr-tts-prev', label: 'Párrafo anterior' },
      { id: 'fr-settings-toggle', label: 'Ajustes avanzados' }
    ];

    const closeMenu = () => {
      menu.classList.remove('open');
      moreBtn.setAttribute('aria-expanded', 'false');
    };

    const renderMenu = (collapsedItems) => {
      menu.innerHTML = '';
      if (collapsedItems.length === 0) {
        closeMenu();
        return;
      }

      const selects = collapsedItems.filter((item) => item.el.tagName === 'SELECT');
      const buttons = collapsedItems.filter((item) => item.el.tagName !== 'SELECT');

      selects.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'fr-nav-menu-select-row';
        const lbl = document.createElement('span');
        lbl.textContent = item.label;
        const clonedSelect = item.el.cloneNode(true);
        clonedSelect.id = '';
        clonedSelect.className = 'fr-select';
        clonedSelect.value = item.el.value;
        clonedSelect.addEventListener('change', (e) => {
          item.el.value = e.target.value;
          item.el.dispatchEvent(new Event('change', { bubbles: true }));
        });
        row.appendChild(lbl);
        row.appendChild(clonedSelect);
        menu.appendChild(row);
      });

      if (selects.length > 0 && buttons.length > 0) {
        const div = document.createElement('div');
        div.className = 'fr-nav-menu-divider';
        menu.appendChild(div);
      }

      buttons.forEach((item) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'fr-nav-menu-item';
        if (item.el.classList.contains('active')) {
          btn.classList.add('active');
        }
        const svg = item.el.querySelector('svg');
        if (svg) {
          btn.appendChild(svg.cloneNode(true));
        } else {
          const badge = document.createElement('span');
          badge.style.cssText = 'width:16px;text-align:center;font-weight:600;font-size:12px;';
          badge.textContent = (item.el.textContent || '').trim().slice(0, 3);
          btn.appendChild(badge);
        }
        const txt = document.createElement('span');
        txt.textContent = item.label;
        btn.appendChild(txt);
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          item.el.click();
          btn.classList.toggle('active', item.el.classList.contains('active'));
          if (!item.keepMenuOpen) {
            closeMenu();
          }
        });
        menu.appendChild(btn);
      });
    };

    const layoutToolbar = () => {
      const items = COLLAPSE_ORDER
        .map((spec) => ({ ...spec, el: shadow.getElementById(spec.id) }))
        .filter((spec) => spec.el && spec.el.style.display !== 'none' && !spec.el.classList.contains('fr-rail-synced-hidden'));

      const dividers = Array.from(toolbar.querySelectorAll('.fr-divider'));
      dividers.forEach((d) => d.classList.remove('fr-nav-collapsed'));
      items.forEach((item) => item.el.classList.remove('fr-nav-collapsed'));
      moreWrap.style.display = 'none';

      const collapsed = [];
      let idx = 0;
      while (toolbar.scrollWidth > toolbar.clientWidth + 1 && idx < items.length) {
        if (collapsed.length === 0) {
          moreWrap.style.display = 'inline-flex';
        }
        items[idx].el.classList.add('fr-nav-collapsed');
        collapsed.push(items[idx]);
        idx++;
      }

      dividers.forEach((divEl) => {
        let hasVisibleAfter = false;
        let sib = divEl.nextElementSibling;
        while (sib) {
          if (!sib.classList.contains('fr-nav-collapsed') && !sib.classList.contains('fr-rail-synced-hidden') && sib.style.display !== 'none' && sib !== moreWrap) {
            hasVisibleAfter = true;
            break;
          }
          sib = sib.nextElementSibling;
        }
        if (!hasVisibleAfter) divEl.classList.add('fr-nav-collapsed');
      });

      if (collapsed.length === 0) {
        moreWrap.style.display = 'none';
      }
      renderMenu(collapsed);
    };

    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = !menu.classList.contains('open');
      menu.classList.toggle('open', willOpen);
      moreBtn.setAttribute('aria-expanded', String(willOpen));
    });

    root.addEventListener('click', (e) => {
      if (!moreWrap.contains(e.target)) {
        closeMenu();
      }
    });

    let rafId = 0;
    const scheduleLayout = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        layoutToolbar();
      });
    };

    const ro = new ResizeObserver(scheduleLayout);
    ro.observe(toolbar);
    window.addEventListener('resize', scheduleLayout);
    scheduleLayout();

    return {
      disconnect() {
        if (rafId) cancelAnimationFrame(rafId);
        ro.disconnect();
        window.removeEventListener('resize', scheduleLayout);
      }
    };
  }

  function getScriptureLinks(ref, safeHtml) {
    const isLoadable = (href) => /\/study\/(scriptures|music|manual\/hymns|liahona|ftsoy|friend|ensign|new-era|general-conference)\//i.test(String(href || ''));
    const links = Array.isArray(ref?.links)
      ? ref.links.filter((l) => l && typeof l.href === 'string' && isLoadable(l.href))
      : [];

    if (links.length === 0 && safeHtml) {
      const tmp = document.createElement('div');
      tmp.innerHTML = safeHtml;
      tmp.querySelectorAll('a[href*="/study/"]').forEach((a) => {
        if (isLoadable(a.href)) {
          const text = (a.textContent || '').trim();
          links.push({ href: a.href, label: text, text });
        }
      });
    }
    return links;
  }

  function getScriptureVisualHtml(href, fallbackText = '') {
    const rawHref = String(href || '');
    const rawText = String(fallbackText || '');
    let file = 'icons/scripture-quad.png';
    if (
      /\/(music|manual\/hymns)\//i.test(rawHref)
      || (!rawHref && /\b(himnos?|hymns?|hinos?|cantiques?|lieder|inni)\b/i.test(rawText))
    ) {
      file = 'icons/scripture-hymns.png';
    } else if (
      /\/(liahona|ftsoy|friend|ensign|new-era|general-conference)\//i.test(rawHref)
      || (!rawHref && /liahona|ensign|friend|new\s*era|conferencia|conference|conferência|conférence|konferenz|discurso|address|devotional|seminario|seminar|elder|élder|presidente|president|hermana|sister|irmã|soeur/i.test(rawText))
    ) {
      file = 'icons/scripture-magazines.png';
    } else if (/\/bofm\//i.test(rawHref)) {
      file = 'icons/scripture-plates.png';
    } else if (/\/(ot|nt)\//i.test(rawHref)) {
      file = 'icons/scripture-scroll.png';
    }
    const url = isContextValid() ? chrome.runtime.getURL(file) : '';
    return url
      ? `<img class="fr-scripture-img" src="${escapeHtml(url)}" alt="" />`
      : GOLDEN_PLATES_SVG_22;
  }

  function getScriptureCollectionLabel(href, fallbackText = '') {
    const rawHref = String(href || '');
    const rawText = String(fallbackText || '');
    if (
      /\/(music|manual\/hymns)\//i.test(rawHref)
      || (!rawHref && /\b(himnos?|hymns?|hinos?|cantiques?|lieder|inni)\b/i.test(rawText))
    ) return 'Himnos';
    if (
      !rawHref
      && /liahona|ensign|friend|new\s*era|conferencia|conference|conferência|conférence|konferenz|discurso|address|devotional|seminario|seminar|elder|élder|presidente|president|hermana|sister|irmã|soeur/i.test(rawText)
    ) return 'Revistas y discursos';
    if (/\/liahona\//i.test(rawHref)) return 'Liahona';
    if (/\/ftsoy\//i.test(rawHref)) return 'Para la Fortaleza de la Juventud';
    if (/\/friend\//i.test(rawHref)) return 'El Amigo';
    if (/\/(ensign|new-era)\//i.test(rawHref)) return 'Revistas';
    if (/\/general-conference\//i.test(rawHref)) return 'Conferencia General';
    if (/\/bofm\//i.test(rawHref)) return 'Libro de Mormón';
    if (/\/(ot|nt)\//i.test(rawHref)) return 'Biblia';
    if (/\/dc-testament\//i.test(rawHref)) return 'Doctrina y Convenios';
    if (/\/pgp\//i.test(rawHref)) return 'Perla de Gran Precio';
    if (!rawHref) return 'Revistas';
    return 'Escrituras';
  }

  function extractScriptureAudioAndOffset(html, targetIds, doc = null, href = '') {
    let audioUrl = '';
    let startRatio = 0;
    let endRatio = 1;
    const isHymn = /\/(music|manual\/hymns)\//i.test(String(href || ''));

    const pickAudioUrl = (candidates) => {
      if (!candidates || candidates.length === 0) return '';
      if (!isHymn) return candidates[0];
      return (
        candidates.find((u) => /vocal/i.test(u) && /-es\.mp3/i.test(u))
        || candidates.find((u) => /vocal/i.test(u))
        || candidates.find((u) => /-es\.mp3/i.test(u))
        || candidates[0]
      );
    };

    if (typeof html === 'string' && html) {
      const mp3Candidates = [];
      const addMatches = (text, regex) => {
        if (!text) return;
        const matches = text.match(regex);
        if (matches) {
          for (const m of matches) {
            if (m && !mp3Candidates.includes(m)) mp3Candidates.push(m);
          }
        }
      };

      const stateMatch = /window\.__INITIAL_STATE__\s*=\s*(["'])([A-Za-z0-9+/=]+)\1/.exec(html);
      if (stateMatch && stateMatch[2]) {
        try {
          const bin = atob(stateMatch[2]);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const jsonStr = new TextDecoder('utf-8').decode(bytes);
          const parsed = JSON.parse(jsonStr);
          const contentStore = parsed?.reader?.contentStore;
          const mp3GlobalRegex = /https?:\/\/[^"\\\s]+\.mp3(?:\?[^"\\\s]*)?/gi;

          if (contentStore && typeof contentStore === 'object') {
            for (const key of Object.keys(contentStore)) {
              const scopedStr = JSON.stringify(contentStore[key]);
              addMatches(scopedStr, mp3GlobalRegex);
              if (!isHymn && mp3Candidates.length > 0) break;
            }
          }
          if (mp3Candidates.length === 0 || isHymn) {
            addMatches(jsonStr, mp3GlobalRegex);
          }
        } catch (_) {
          // ignore malformed __INITIAL_STATE__
        }
      }

      if (mp3Candidates.length === 0 || isHymn) {
        addMatches(html, /https?:\/\/[^"'\s<>\\]+\.mp3(?:\?[^"'\s<>\\]*)?/gi);
      }

      audioUrl = pickAudioUrl(mp3Candidates);
    }

    if (isHymn) {
      return { audioUrl, startRatio: 0, endRatio: 1 };
    }

    if (Array.isArray(targetIds) && targetIds.length > 0 && (doc || html)) {
      try {
        const parsedDoc = doc || new DOMParser().parseFromString(html, 'text/html');
        const normalizedTargets = new Set(
          targetIds.map((id) => String(id || '').replace(/^#/, '').trim()).filter(Boolean)
        );
        const verses = Array.from(parsedDoc.querySelectorAll('.body-block p[id], .body p[id], article p[id]'));

        let firstIdx = -1;
        let lastIdx = -1;
        verses.forEach((v, idx) => {
          const vId = (v.id || '').replace(/^#/, '').trim();
          if (vId && normalizedTargets.has(vId)) {
            if (firstIdx === -1) firstIdx = idx;
            lastIdx = idx;
          }
        });

        if (firstIdx !== -1 && lastIdx !== -1 && verses.length > 0) {
          let beforeChars = 0;
          let rangeChars = 0;
          let totalChars = 0;
          verses.forEach((v, idx) => {
            const len = (v.textContent || '').trim().length + 14;
            totalChars += len;
            if (idx < firstIdx) {
              beforeChars += len;
            } else if (idx <= lastIdx) {
              rangeChars += len;
            }
          });
          if (totalChars > 0) {
            startRatio = firstIdx > 0 ? beforeChars / totalChars : 0;
            endRatio = Math.min(1, (beforeChars + rangeChars) / totalChars + 0.012);
          }
        }
      } catch (_) {
        startRatio = 0;
        endRatio = 1;
      }
    }

    return { audioUrl, startRatio, endRatio };
  }

  async function loadScriptureIntoBox(href, containerEl, refTitle = '') {
    const box = document.createElement('div');
    box.className = 'fr-ref-verse-box';
    box.dataset.href = href;
    box.textContent = 'Cargando versículo...';
    containerEl.appendChild(box);

    try {
      const fetchHtmlWithFallback = async (targetUrl) => {
        try {
          const res = await fetch(targetUrl, { credentials: 'same-origin' });
          if (res.ok) return await res.text();
        } catch (_) {
          // fallback to background fetch
        }
        if (isContextValid() && chrome?.runtime?.sendMessage) {
          const bgRes = await new Promise((resolve) => {
            chrome.runtime.sendMessage({ action: 'fetch-url', url: targetUrl }, (resp) => {
              void chrome.runtime?.lastError;
              resolve(resp);
            });
          });
          if (bgRes?.ok && typeof bgRes.text === 'string') {
            return bgRes.text;
          }
        }
        throw new Error('No se pudo obtener la referencia');
      };

      const [htmlText, favMap, bibEntries] = await Promise.all([
        fetchHtmlWithFallback(href),
        loadFavoriteRefs(),
        loadBibliography()
      ]);
      const doc = new DOMParser().parseFromString(htmlText, 'text/html');
      let verses = extractScriptureVersesFromHtml(htmlText, href);

      if (verses.length === 0) {
        try {
          const refUrl = new URL(href, window.location.origin);
          if (/churchofjesuschrist\.org$/i.test(refUrl.hostname) && refUrl.pathname.startsWith('/study/')) {
            const uri = refUrl.pathname.replace(/^\/study/, '').replace(/\/+$/, '');
            const apiLang = refUrl.searchParams.get('lang') || 'spa';
            if (uri) {
              const apiOrigin = /^beta\./i.test(refUrl.hostname) ? 'https://www.churchofjesuschrist.org' : refUrl.origin;
              const apiUrl = `${apiOrigin}/study/api/v3/language-pages/type/content?lang=${encodeURIComponent(apiLang)}&uri=${encodeURIComponent(uri)}`;
              const apiText = await fetchHtmlWithFallback(apiUrl);
              const apiJson = JSON.parse(apiText);
              const bodyHtml = apiJson?.content?.body || '';
              if (bodyHtml) {
                verses = extractScriptureVersesFromHtml(`<div class="body-block">${bodyHtml}</div>`, href);
              }
            }
          }
        } catch (_) {
          // ignore API fallback errors
        }
      }

      let resolvedTitle = String(refTitle || '').trim();
      if (!resolvedTitle) {
        const docTitle = doc.querySelector('h1, title')?.textContent?.replace(/\s+/g, ' ').trim();
        resolvedTitle = docTitle || 'Escritura';
      }

      const favKey = href || resolvedTitle;
      const isFav = Boolean(favMap && favMap[favKey]);
      const versesText = (verses.length > 0 ? verses.join(' ') : resolvedTitle).trim();
      const bibRefData = { title: resolvedTitle, text: versesText, href };
      const bibId = buildBibRefId(bibRefData);
      const isSavedBib = Array.isArray(bibEntries) && bibEntries.some((e) => e && e.id === bibId);

      const versesHtml = verses.length === 0
        ? '<p>No se encontraron versículos resaltados en la página.</p>'
        : verses.map((vText) => `<p>${escapeHtml(vText)}</p>`).join('');

      const audioBtnHtml = versesText
        ? `<button type="button" class="fr-btn fr-btn-xs fr-ref-audio-btn"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg><span>Escuchar</span></button>`
        : '';
      const bibBtnHtml = `<button type="button" class="fr-btn fr-btn-xs fr-ref-bib-btn${isSavedBib ? ' is-saved' : ''}" data-bib-id="${escapeHtml(bibId)}">${isSavedBib ? 'En bibliografía' : '+ Bibliografía'}</button>`;

      box.innerHTML = `
        <div class="fr-ref-op2">
          <div class="fr-ref-op2-main">
            <div class="fr-ref-op2-text">${versesHtml}</div>
            <div class="fr-ref-op2-meta">
              <span class="fr-ref-plates-badge">${getScriptureVisualHtml(href)}</span>
              <div class="fr-ref-op2-meta-text">
                <span class="fr-ref-op2-title">${escapeHtml(resolvedTitle)}</span>
                <span class="fr-ref-op2-sub">${escapeHtml(getScriptureCollectionLabel(href))} · Referencia</span>
              </div>
              ${audioBtnHtml}
              ${bibBtnHtml}
            </div>
          </div>
          <div class="fr-ref-op2-rail">
            <span class="fr-ref-op2-dot" aria-hidden="true"></span>
            <button type="button" class="fr-ref-op2-heart${isFav ? ' is-favorited' : ''}" title="${isFav ? 'Quitar de favoritas' : 'Marcar como favorita'}" aria-label="Favorita"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></button>
            <span class="fr-ref-op2-dot" aria-hidden="true"></span>
            <span class="fr-ref-op2-dot" aria-hidden="true"></span>
          </div>
        </div>`;

      const heartBtn = box.querySelector('.fr-ref-op2-heart');
      heartBtn?.addEventListener('click', async () => {
        const nextFav = await toggleFavoriteRef(favKey);
        heartBtn.classList.toggle('is-favorited', nextFav);
        heartBtn.title = nextFav ? 'Quitar de favoritas' : 'Marcar como favorita';
      });

      const audioBtn = box.querySelector('.fr-ref-audio-btn');
      if (audioBtn && versesText) {
        audioBtn.addEventListener('click', () => {
          speakReferenceWithTts(versesText, audioBtn);
        });
      }

      const bibBtn = box.querySelector('.fr-ref-bib-btn');
      bibBtn?.addEventListener('click', async () => {
        const { added } = await toggleBibliographyEntry(bibRefData);
        bibBtn.classList.toggle('is-saved', added);
        bibBtn.textContent = added ? 'En bibliografía' : '+ Bibliografía';
        showToast(added ? 'Referencia agregada a la bibliografía' : 'Referencia quitada de la bibliografía');
      });

      return true;
    } catch {
      box.className = 'fr-ref-verse-box fr-ref-verse-error';
      box.textContent = 'No se pudo cargar el versículo.';
      return false;
    }
  }

  function initRefsDrawer(root, articleEl) {
    const drawer = shadow.getElementById('fr-refs-drawer');
    const toggleBtn = shadow.getElementById('fr-refs-toggle');
    const closeBtn = shadow.getElementById('fr-refs-close');
    const listEl = shadow.getElementById('fr-refs-list');
    const tabRefsBtn = shadow.getElementById('fr-refs-tab-refs');
    const tabBibBtn = shadow.getElementById('fr-refs-tab-bib');
    const bibCountEl = shadow.getElementById('fr-bib-count');
    const bibPanelEl = shadow.getElementById('fr-bib-panel');
    const bibListEl = shadow.getElementById('fr-bib-list');
    const bibAddAllBtn = shadow.getElementById('fr-bib-add-all');
    const bibCopyBtn = shadow.getElementById('fr-bib-copy');
    const bibExportBtn = shadow.getElementById('fr-bib-export');
    const bibClearBtn = shadow.getElementById('fr-bib-clear');
    const refModal = shadow.getElementById('fr-ref-modal');
    const refBackdrop = shadow.getElementById('fr-ref-backdrop');
    const refModalTitle = shadow.getElementById('fr-ref-modal-title');
    const refModalBody = shadow.getElementById('fr-ref-modal-body');
    const refModalClose = shadow.getElementById('fr-ref-modal-close');
    const refFontDec = shadow.getElementById('fr-ref-font-dec');
    const refFontInc = shadow.getElementById('fr-ref-font-inc');
    if (!drawer || !toggleBtn || !listEl) return;

    if (!currentArticle?.isChurchStudy) {
      toggleBtn.style.display = 'none';
      return;
    }

    toggleBtn.style.display = 'inline-flex';
    const refs = Array.isArray(currentArticle.references) ? currentArticle.references : [];

    const setDrawerTab = (tabName) => {
      const isBib = tabName === 'bib';
      tabRefsBtn?.classList.toggle('active', !isBib);
      tabBibBtn?.classList.toggle('active', isBib);
      listEl.style.display = isBib ? 'none' : '';
      if (bibPanelEl) bibPanelEl.style.display = isBib ? 'flex' : 'none';
    };

    const renderBibList = (entries) => {
      if (!bibListEl) return;
      if (!Array.isArray(entries) || entries.length === 0) {
        bibListEl.innerHTML = '<div class="fr-refs-empty">No hay entradas guardadas en la bibliografía.</div>';
        return;
      }
      bibListEl.innerHTML = '';
      entries.forEach((entry) => {
        const card = document.createElement('div');
        card.className = 'fr-bib-card';
        const urlHtml = entry.url
          ? `<a class="fr-bib-url" href="${escapeHtml(entry.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(entry.url)}</a>`
          : '';
        card.innerHTML = `
          <div class="fr-bib-card-header">
            <div class="fr-bib-key-wrap">
              <span class="fr-bib-key">${escapeHtml(entry.key || 'ref')}</span>
              <span class="fr-bib-type">${escapeHtml(entry.entryType || 'misc')}</span>
            </div>
            <button type="button" class="fr-btn fr-btn-xs fr-bib-remove-btn">Quitar</button>
          </div>
          <div class="fr-bib-title">${escapeHtml(entry.title || 'Referencia')}</div>
          <div class="fr-bib-meta">${escapeHtml(entry.author || '')}${entry.year ? ` (${escapeHtml(entry.year)})` : ''}</div>
          ${urlHtml}
        `;
        card.querySelector('.fr-bib-remove-btn')?.addEventListener('click', async () => {
          const current = await loadBibliography();
          const next = current.filter((item) => item && item.id !== entry.id);
          await saveBibliography(next);
          refreshBibUi(next);
          showToast('Entrada quitada de la bibliografía');
        });
        bibListEl.appendChild(card);
      });
    };

    const refreshBibUi = (entries) => {
      const list = Array.isArray(entries) ? entries : [];
      if (bibCountEl) bibCountEl.textContent = String(list.length);
      renderBibList(list);
      const idSet = new Set(list.map((e) => e && e.id).filter(Boolean));
      shadow.querySelectorAll('.fr-ref-bib-btn').forEach((btn) => {
        const bibId = btn.dataset.bibId || '';
        const saved = Boolean(bibId && idSet.has(bibId));
        btn.classList.toggle('is-saved', saved);
        btn.textContent = saved ? 'En bibliografía' : '+ Bibliografía';
      });
    };

    refreshBibUiFn = refreshBibUi;
    loadBibliography().then(refreshBibUi).catch(() => {});

    tabRefsBtn?.addEventListener('click', () => setDrawerTab('refs'));
    tabBibBtn?.addEventListener('click', () => {
      setDrawerTab('bib');
      loadBibliography().then(refreshBibUi).catch(() => {});
    });

    bibAddAllBtn?.addEventListener('click', async () => {
      if (refs.length === 0) {
        if (!currentArticle?.title && !currentArticle?.url) {
          showToast('No hay referencias para agregar');
          return;
        }
        const existing = await loadBibliography();
        const pageData = {
          title: currentArticle.title || document.title || 'Artículo web',
          text: `${currentArticle.byline ? currentArticle.byline + ' — ' : ''}${currentArticle.siteName || ''}`.trim() || currentArticle.title,
          href: currentArticle.url || window.location.href,
          marker: ''
        };
        const id = buildBibRefId(pageData);
        if (existing.some((e) => e && e.id === id)) {
          showToast('Esta página ya está en la bibliografía');
          return;
        }
        const nextEntries = [...existing, buildBibliographyEntryFromRef(pageData, existing)];
        await saveBibliography(nextEntries);
        refreshBibUi(nextEntries);
        showToast('Página agregada a la bibliografía');
        return;
      }
      const existing = await loadBibliography();
      const idSet = new Set(existing.map((e) => e && e.id).filter(Boolean));
      const nextEntries = [...existing];
      let addedCount = 0;

      refs.forEach((ref, idx) => {
        const refNum = String(ref?.num ?? ref?.number ?? ref?.label ?? idx + 1);
        const safeHtml = ref?.html ? sanitizeRefHtml(ref.html) : escapeHtml(ref?.text || '');
        const scriptureLinks = getScriptureLinks(ref, safeHtml);
        const primaryLink = scriptureLinks[0] || ref?.links?.[0] || null;
        const refText = String(ref?.text || '').replace(/\s+/g, ' ').trim();
        const refTitle = primaryLink?.label || primaryLink?.text || `Referencia ${refNum}`;
        const refData = {
          title: refTitle,
          text: refText || refTitle,
          href: primaryLink?.href || '',
          marker: ref?.marker || refNum
        };
        const id = buildBibRefId(refData);
        if (!idSet.has(id)) {
          idSet.add(id);
          nextEntries.push(buildBibliographyEntryFromRef(refData, nextEntries));
          addedCount += 1;
        }
      });

      if (addedCount === 0) {
        showToast('Todas las referencias ya están en la bibliografía');
        return;
      }
      await saveBibliography(nextEntries);
      refreshBibUi(nextEntries);
      showToast(`Se agregaron ${addedCount} referencias a la bibliografía`);
    });

    bibCopyBtn?.addEventListener('click', async () => {
      const entries = await loadBibliography();
      if (entries.length === 0) {
        showToast('No hay entradas en la bibliografía');
        return;
      }
      const bibtex = formatBibtex(entries);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(bibtex).then(() => {
          showToast('BibTeX copiado al portapapeles');
        }).catch(() => {
          showToast('No se pudo copiar el BibTeX');
        });
      }
    });

    bibExportBtn?.addEventListener('click', async () => {
      const entries = await loadBibliography();
      if (entries.length === 0) {
        showToast('No hay entradas en la bibliografía');
        return;
      }
      const bibtex = formatBibtex(entries);
      const blob = new Blob([bibtex], { type: 'application/x-bibtex;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'bibliografia-focus-reader.bib';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Archivo .bib exportado');
    });

    bibClearBtn?.addEventListener('click', async () => {
      await saveBibliography([]);
      refreshBibUi([]);
      showToast('Bibliografía limpiada');
    });

    const closeRefModal = () => {
      stopRefAudio();
      refModal?.classList.remove('open');
      refBackdrop?.classList.remove('open');
    };

    const openDrawer = () => {
      closeRefModal();
      drawer.classList.add('open');
      toggleBtn.classList.add('active');
      shadow.getElementById('fr-notes-drawer')?.classList.remove('open');
      shadow.getElementById('fr-notes-toggle')?.classList.remove('active');
      shadow.getElementById('fr-xray-drawer')?.classList.remove('open');
      shadow.getElementById('fr-search-xray-btn')?.classList.remove('active');
    };

    const closeDrawer = () => {
      drawer.classList.remove('open');
      toggleBtn.classList.remove('active');
    };

    const highlightDrawerCard = (rawId) => {
      listEl.querySelectorAll('.fr-ref-card.active').forEach((c) => c.classList.remove('active'));
      let targetCard = rawId
        ? listEl.querySelector(`.fr-ref-card[data-ref-id="${CSS.escape(rawId)}"]`)
        : null;
      if (!targetCard && rawId) {
        targetCard = Array.from(listEl.querySelectorAll('.fr-ref-card')).find(
          (c) => (c.querySelector('.fr-ref-num')?.textContent || '').trim() === rawId
        ) || null;
      }
      if (targetCard) {
        targetCard.classList.add('active');
        targetCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };

    const openSingleRefModal = (refId) => {
      if (!refModal || !refModalBody) {
        openDrawer();
        highlightDrawerCard(refId);
        return;
      }

      const rawId = String(refId || '').trim();
      const matchedIdx = refs.findIndex((r, idx) => {
        const idStr = String(r?.id ?? idx + 1);
        const numStr = String(r?.num ?? r?.number ?? r?.label ?? idx + 1);
        return idStr === rawId || numStr === rawId;
      });
      const matchedRef = matchedIdx >= 0 ? refs[matchedIdx] : null;
      const refNum = matchedRef
        ? String(matchedRef?.num ?? matchedRef?.number ?? matchedRef?.label ?? matchedIdx + 1)
        : rawId;

      if (refModalTitle) {
        const avatarHtml = currentArticle?.authorImage
          ? `<img class="fr-author-avatar fr-ref-modal-avatar" src="${escapeHtml(currentArticle.authorImage)}" alt="" />`
          : '';
        const badgeHtml = refNum
          ? `<span class="fr-ref-num">${escapeHtml(refNum)}</span>`
          : '';
        const titleText = refNum ? `Referencia ${refNum}` : 'Referencia';
        refModalTitle.innerHTML = `${avatarHtml}${badgeHtml}<span>${escapeHtml(titleText)}</span>`;
      }
      refModalBody.innerHTML = '';

      if (!matchedRef) {
        const emptyEl = document.createElement('div');
        emptyEl.className = 'fr-refs-empty';
        emptyEl.textContent = 'No se encontró la referencia solicitada.';
        refModalBody.appendChild(emptyEl);
      } else {
        const safeHtml = matchedRef?.html
          ? sanitizeRefHtml(matchedRef.html)
          : escapeHtml(matchedRef?.text || '');
        const markerLabel = matchedRef?.marker || refNum;
        if (markerLabel) {
          const contextLabel = document.createElement('div');
          contextLabel.className = 'fr-ref-context-label';
          contextLabel.textContent = `Nota ${markerLabel} del discurso`;
          refModalBody.appendChild(contextLabel);
        }

        const scriptureLinks = getScriptureLinks(matchedRef, safeHtml);
        if (scriptureLinks.length > 0) {
          const bodyEl = document.createElement('div');
          bodyEl.className = 'fr-ref-body fr-ref-note-quote';
          bodyEl.innerHTML = safeHtml;
          refModalBody.appendChild(bodyEl);

          scriptureLinks.forEach((link) => {
            const verseSlot = document.createElement('div');
            verseSlot.className = 'fr-ref-verse-slot';
            refModalBody.appendChild(verseSlot);
            const linkTitle = link.label || link.text || (refNum ? `Referencia ${refNum}` : 'Escritura');
            loadScriptureIntoBox(link.href, verseSlot, linkTitle);
          });
        } else {
          const noteText = String(matchedRef?.text || '').trim();
          const noteHtml = /^\s*<p[\s>]/i.test(safeHtml) ? safeHtml : `<p>${safeHtml}</p>`;
          const cardTitle = markerLabel ? `Nota ${markerLabel}` : 'Referencia';
          const favKey = matchedRef?.links?.[0]?.href || noteText || `ref-${refNum}`;
          const speakText = noteText || cardTitle;
          const bibRefData = {
            title: cardTitle,
            text: speakText,
            href: matchedRef?.links?.[0]?.href || '',
            marker: markerLabel || refNum
          };
          const bibId = buildBibRefId(bibRefData);
          const audioBtnHtml = speakText
            ? `<button type="button" class="fr-btn fr-btn-xs fr-ref-audio-btn"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg><span>Escuchar</span></button>`
            : '';
          const bibBtnHtml = `<button type="button" class="fr-btn fr-btn-xs fr-ref-bib-btn" data-bib-id="${escapeHtml(bibId)}">+ Bibliografía</button>`;

          const box = document.createElement('div');
          box.className = 'fr-ref-verse-box';
          box.innerHTML = `
            <div class="fr-ref-op2">
              <div class="fr-ref-op2-main">
                <div class="fr-ref-op2-text">${noteHtml}</div>
                <div class="fr-ref-op2-meta">
                  <span class="fr-ref-plates-badge">${getScriptureVisualHtml('', noteText)}</span>
                  <div class="fr-ref-op2-meta-text">
                    <span class="fr-ref-op2-title">${escapeHtml(cardTitle)}</span>
                    <span class="fr-ref-op2-sub">${escapeHtml(getScriptureCollectionLabel('', noteText))} · Referencia</span>
                  </div>
                  ${audioBtnHtml}
                  ${bibBtnHtml}
                </div>
              </div>
              <div class="fr-ref-op2-rail">
                <span class="fr-ref-op2-dot" aria-hidden="true"></span>
                <button type="button" class="fr-ref-op2-heart" title="Marcar como favorita" aria-label="Favorita"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg></button>
                <span class="fr-ref-op2-dot" aria-hidden="true"></span>
                <span class="fr-ref-op2-dot" aria-hidden="true"></span>
              </div>
            </div>`;
          refModalBody.appendChild(box);

          const audioBtn = box.querySelector('.fr-ref-audio-btn');
          if (audioBtn && speakText) {
            audioBtn.addEventListener('click', () => {
              speakReferenceWithTts(speakText, audioBtn);
            });
          }

          const bibBtn = box.querySelector('.fr-ref-bib-btn');
          if (bibBtn) {
            loadBibliography().then((entries) => {
              const saved = entries.some((e) => e && e.id === bibId);
              bibBtn.classList.toggle('is-saved', saved);
              bibBtn.textContent = saved ? 'En bibliografía' : '+ Bibliografía';
            }).catch(() => {});
            bibBtn.addEventListener('click', async () => {
              const { added } = await toggleBibliographyEntry(bibRefData);
              bibBtn.classList.toggle('is-saved', added);
              bibBtn.textContent = added ? 'En bibliografía' : '+ Bibliografía';
              showToast(added ? 'Referencia agregada a la bibliografía' : 'Referencia quitada de la bibliografía');
            });
          }

          const heartBtn = box.querySelector('.fr-ref-op2-heart');
          if (heartBtn) {
            loadFavoriteRefs().then((favMap) => {
              const isFav = Boolean(favMap && favMap[favKey]);
              heartBtn.classList.toggle('is-favorited', isFav);
              heartBtn.title = isFav ? 'Quitar de favoritas' : 'Marcar como favorita';
            }).catch(() => {});
            heartBtn.addEventListener('click', async () => {
              const nextFav = await toggleFavoriteRef(favKey);
              heartBtn.classList.toggle('is-favorited', nextFav);
              heartBtn.title = nextFav ? 'Quitar de favoritas' : 'Marcar como favorita';
            });
          }
        }
      }

      const footerEl = document.createElement('div');
      footerEl.className = 'fr-ref-actions';
      const allRefsBtn = document.createElement('button');
      allRefsBtn.type = 'button';
      allRefsBtn.className = 'fr-btn fr-btn-xs';
      allRefsBtn.textContent = 'Ver todas las referencias';
      allRefsBtn.addEventListener('click', () => {
        closeRefModal();
        openDrawer();
        if (rawId) highlightDrawerCard(rawId);
      });
      footerEl.appendChild(allRefsBtn);
      refModalBody.appendChild(footerEl);

      refModal.classList.add('open');
      refBackdrop?.classList.add('open');
    };

    const updateRefFontSize = (delta) => {
      const current = Number(prefs.refFontSize) || 18;
      const next = Math.min(32, Math.max(14, current + delta));
      if (next === current) return;
      root.style.setProperty('--fr-ref-font-size', `${next}px`);
      savePrefs({ refFontSize: next });
    };

    refFontDec?.addEventListener('click', () => updateRefFontSize(-1));
    refFontInc?.addEventListener('click', () => updateRefFontSize(1));
    refModalClose?.addEventListener('click', closeRefModal);
    refBackdrop?.addEventListener('click', closeRefModal);

    toggleBtn.addEventListener('click', () => {
      if (drawer.classList.contains('open')) closeDrawer();
      else openDrawer();
    });

    closeBtn?.addEventListener('click', closeDrawer);

    if (refs.length === 0) {
      listEl.innerHTML = '<div class="fr-refs-empty">No hay escrituras ni referencias disponibles en este estudio.</div>';
    } else {
      listEl.innerHTML = '';
      refs.forEach((ref, idx) => {
        const refId = String(ref?.id ?? idx + 1);
        const refNum = String(ref?.marker ?? ref?.num ?? ref?.number ?? ref?.label ?? idx + 1);
        const safeHtml = ref?.html
          ? sanitizeRefHtml(ref.html)
          : escapeHtml(ref?.text || '');

        const scriptureLinks = getScriptureLinks(ref, safeHtml);

        const card = document.createElement('div');
        card.className = 'fr-ref-card';
        card.dataset.refId = refId;

        const header = document.createElement('div');
        header.className = 'fr-ref-card-header';

        const numEl = document.createElement('span');
        numEl.className = 'fr-ref-num';
        numEl.textContent = refNum;
        header.appendChild(numEl);

        const bodyEl = document.createElement('div');
        bodyEl.className = 'fr-ref-body';
        bodyEl.innerHTML = safeHtml;
        header.appendChild(bodyEl);
        card.appendChild(header);

        const actionsEl = document.createElement('div');
        actionsEl.className = 'fr-ref-actions';

        if (scriptureLinks.length > 0) {
          scriptureLinks.forEach((link, linkIdx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'fr-btn fr-btn-xs fr-ref-fetch-btn';
            btn.dataset.href = link.href;
            const linkTitle = link.label || link.text;
            btn.textContent = scriptureLinks.length === 1
              ? 'Ver versículo'
              : `Ver versículo${linkTitle ? `: ${linkTitle}` : ` ${linkIdx + 1}`}`;

            btn.addEventListener('click', async () => {
              const existingBox = card.querySelector(`.fr-ref-verse-box[data-href="${CSS.escape(link.href)}"]`);
              if (existingBox && !existingBox.classList.contains('fr-ref-verse-error')) {
                const isHidden = existingBox.style.display === 'none';
                existingBox.style.display = isHidden ? '' : 'none';
                btn.textContent = isHidden ? 'Ocultar versículo' : 'Ver versículo';
                return;
              }
              if (existingBox) existingBox.remove();

              const origLabel = btn.textContent;
              btn.disabled = true;
              btn.textContent = 'Cargando...';

              try {
                const ok = await loadScriptureIntoBox(link.href, card, linkTitle || `Referencia ${refNum}`);
                btn.textContent = ok ? 'Ocultar versículo' : origLabel;
              } finally {
                btn.disabled = false;
              }
            });

            actionsEl.appendChild(btn);
          });
        }

        const refText = String(ref?.text || bodyEl.textContent || '').replace(/\s+/g, ' ').trim();
        if (refText) {
          const audioBtn = document.createElement('button');
          audioBtn.type = 'button';
          audioBtn.className = 'fr-btn fr-btn-xs fr-ref-audio-btn';
          audioBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg><span>Escuchar</span>';
          audioBtn.addEventListener('click', () => {
            speakReferenceWithTts(refText, audioBtn);
          });
          actionsEl.appendChild(audioBtn);
        }

        const primaryLink = scriptureLinks[0] || ref?.links?.[0] || null;
        const bibRefData = {
          title: primaryLink?.label || primaryLink?.text || `Referencia ${refNum}`,
          text: refText || `Referencia ${refNum}`,
          href: primaryLink?.href || '',
          marker: ref?.marker || refNum
        };
        const bibId = buildBibRefId(bibRefData);
        const bibBtn = document.createElement('button');
        bibBtn.type = 'button';
        bibBtn.className = 'fr-btn fr-btn-xs fr-ref-bib-btn';
        bibBtn.dataset.bibId = bibId;
        bibBtn.textContent = '+ Bibliografía';
        bibBtn.addEventListener('click', async () => {
          const { added } = await toggleBibliographyEntry(bibRefData);
          bibBtn.classList.toggle('is-saved', added);
          bibBtn.textContent = added ? 'En bibliografía' : '+ Bibliografía';
          showToast(added ? 'Referencia agregada a la bibliografía' : 'Referencia quitada de la bibliografía');
        });
        actionsEl.appendChild(bibBtn);

        card.appendChild(actionsEl);

        listEl.appendChild(card);
      });
    }

    articleEl.addEventListener('click', (e) => {
      const badge = e.target?.closest?.('.fr-ref-badge');
      if (!badge) return;
      e.preventDefault();
      e.stopPropagation();

      const rawId = badge.dataset.refId
        || badge.getAttribute('href')?.replace(/^#/, '')
        || badge.textContent?.trim()
        || '';

      openSingleRefModal(rawId);
    });
  }

  async function autoSaveIfPersisted(articleEl) {
    if (!currentArticle || currentArticle.isSelection) return;
    await persistArticle({
      url: currentArticle.url,
      title: currentArticle.title,
      siteName: currentArticle.siteName,
      byline: currentArticle.byline,
      readingTimeMinutes: currentArticle.readingTimeMinutes,
      wordCount: currentArticle.wordCount,
      outline: currentArticle.outline,
      lang: currentArticle.lang,
      tags: Array.isArray(currentArticle.tags) ? currentArticle.tags : [],
      html: articleEl.innerHTML,
      savedAt: Date.now()
    });
  }

  function initTags(root, articleEl) {
    const bar = shadow.getElementById('fr-tags-bar');
    if (!bar) return;
    if (currentArticle.isSelection) {
      bar.style.display = 'none';
      return;
    }
    if (!Array.isArray(currentArticle.tags)) {
      currentArticle.tags = [];
    }

    function renderTags() {
      bar.innerHTML = '';
      currentArticle.tags.forEach((tag) => {
        const pill = document.createElement('span');
        pill.className = 'fr-tag-pill';
        pill.innerHTML = `<span>#${escapeHtml(tag)}</span>`;
        const rmBtn = document.createElement('button');
        rmBtn.className = 'fr-tag-remove';
        rmBtn.title = 'Quitar etiqueta';
        rmBtn.textContent = '×';
        rmBtn.addEventListener('click', async () => {
          currentArticle.tags = currentArticle.tags.filter((t) => t !== tag);
          renderTags();
          if (isSavedArticle) await autoSaveIfPersisted(articleEl);
        });
        pill.appendChild(rmBtn);
        bar.appendChild(pill);
      });

      const addBtn = document.createElement('button');
      addBtn.className = 'fr-tag-add-btn';
      addBtn.textContent = '+ Etiqueta';
      addBtn.addEventListener('click', () => {
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'fr-tag-input';
        input.placeholder = 'Etiqueta';
        addBtn.replaceWith(input);
        input.focus();

        let committed = false;
        const commit = async () => {
          if (committed) return;
          committed = true;
          const clean = input.value.trim().replace(/^#+/, '').toLowerCase();
          if (clean && !currentArticle.tags.includes(clean)) {
            currentArticle.tags.push(clean);
            if (!isSavedArticle) {
              isSavedArticle = true;
              shadow.getElementById('fr-save-btn')?.classList.add('active');
              const badge = shadow.getElementById('fr-saved-badge');
              if (badge) badge.style.display = 'inline-flex';
              showToast(`Etiqueta #${clean} agregada y artículo guardado offline`);
            }
            await autoSaveIfPersisted(articleEl);
          }
          renderTags();
        };

        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            commit();
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            renderTags();
          }
        });
        input.addEventListener('blur', commit);
      });
      bar.appendChild(addBtn);
    }

    renderTags();
  }

  function initSaveAndExport(root, articleEl) {
    const saveBtn = shadow.getElementById('fr-save-btn');
    const savedBadge = shadow.getElementById('fr-saved-badge');
    if (isSavedArticle) saveBtn.classList.add('active');

    saveBtn.addEventListener('click', async () => {
      if (isSavedArticle) {
        await removePersistedArticle(currentArticle.url);
        isSavedArticle = false;
        saveBtn.classList.remove('active');
        savedBadge.style.display = 'none';
        showToast('Artículo eliminado de guardados offline');
      } else {
        isSavedArticle = true;
        await autoSaveIfPersisted(articleEl);
        saveBtn.classList.add('active');
        savedBadge.style.display = 'inline-flex';
        showToast('Artículo y notas guardados para lectura offline');
      }
    });

    // Fullscreen
    const fsBtn = shadow.getElementById('fr-fullscreen-btn');
    fsBtn.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        hostEl.requestFullscreen?.().then(() => fsBtn.classList.add('active')).catch(() => {});
      } else {
        document.exitFullscreen?.().then(() => fsBtn.classList.remove('active')).catch(() => {});
      }
    });

    // Open official PDF in a new tab
    shadow.getElementById('fr-official-pdf-btn')?.addEventListener('click', () => {
      if (currentArticle?.pdfUrl) {
        window.open(currentArticle.pdfUrl, '_blank', 'noopener,noreferrer');
      }
    });

    // Clean Print via hidden iframe
    shadow.getElementById('fr-print-btn').addEventListener('click', () => {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        iframe.remove();
        showToast('No se pudo abrir la vista de impresión');
        return;
      }
      const hlColor = prefs.highlighterColor || '#fef08a';
      doc.open();
      doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(currentArticle.title)}</title>
        <style>
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body { font-family: Georgia, serif; max-width: 680px; margin: 40px auto; color: #18181b; line-height: 1.7; font-size: 16px; }
          h1 { font-size: 28px; line-height: 1.25; margin-bottom: 8px; }
          .meta { color: #52525b; font-size: 13px; margin-bottom: 24px; border-bottom: 1px solid #e4e4e7; padding-bottom: 12px; }
          img { max-width: 100%; height: auto; }
          mark, mark.fr-mark { background-color: ${hlColor} !important; color: #18181b !important; padding: 1px 2px; border-radius: 2px; }
          mark.fr-mark[data-has-note="true"] { border-bottom: 2px solid #1d4ed8; }
          .fr-postit { display: inline-block; margin: 0 4px; padding: 1px 7px; border-radius: 5px; background-color: #fef9c3; color: #422006; border: 1px solid #fde047; font-family: sans-serif; font-size: 0.78em; }
          blockquote { border-left: 3px solid #1d4ed8; padding-left: 12px; color: #52525b; }
        </style></head><body>
        <h1>${escapeHtml(currentArticle.title)}</h1>
        <div class="meta">${escapeHtml(currentArticle.siteName || '')} ${currentArticle.byline ? '· ' + escapeHtml(currentArticle.byline) : ''}</div>
        ${articleEl.innerHTML}
        </body></html>`);
      doc.close();

      iframe.contentWindow?.focus();
      setTimeout(() => {
        try {
          iframe.contentWindow?.print();
        } finally {
          setTimeout(() => iframe.remove(), 1000);
        }
      }, 250);
    });
  }

  function computeSpeechWeights(blocks) {
    const weights = [];
    const cumWeights = [0];
    let totalWeight = 0;
    for (let i = 0; i < blocks.length; i++) {
      const el = blocks[i];
      const text = (el.textContent || '').trim();
      let w = 0;
      if (text.length > 0) {
        const strongPauses = (text.match(/[.?!;:]/g) || []).length;
        const mediumPauses = (text.match(/[,—–]/g) || []).length;
        const tag = el.tagName ? el.tagName.toUpperCase() : '';
        const endBonus = (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'BLOCKQUOTE') ? 45 : 28;
        w = text.length + 18 * strongPauses + 7 * mediumPauses + endBonus;
      }
      weights.push(w);
      totalWeight += w;
      cumWeights.push(totalWeight);
    }
    return { weights, cumWeights, totalWeight };
  }

  function initTTS(root, articleEl, lang) {
    const blocks = articleEl.querySelectorAll('p, h1, h2, h3, h4, li, blockquote');
    const blockWords = Array.from(blocks).map((b) => {
      const text = (b.textContent || '').trim();
      return text ? text.split(/\s+/).length : 0;
    });
    const { weights: speechWeights, cumWeights, totalWeight } = computeSpeechWeights(blocks);
    let syncAnchors = [];
    let currentBlockIdx = 0;

    const hasOfficialAudio = Boolean(currentArticle?.audioUrl);
    audioPlaybackMode = hasOfficialAudio ? 'audio' : 'tts';
    let officialAudioActive = false;
    if (hasOfficialAudio) {
      officialAudio = new Audio(currentArticle.audioUrl);
      officialAudio.preload = 'metadata';
      officialAudio.playbackRate = prefs.ttsRate || 1;
    } else {
      officialAudio = null;
    }

    function getVoiceTimeBounds() {
      const dur = officialAudio && Number.isFinite(officialAudio.duration) && officialAudio.duration > 0
        ? officialAudio.duration
        : 0;
      if (dur > 30) {
        return { dur, startTime: 2.5, endTime: dur - 2.0 };
      }
      return { dur, startTime: 0, endTime: dur };
    }

    function getEffectiveAnchors() {
      const { dur, startTime, endTime } = getVoiceTimeBounds();
      if (dur <= 0 || totalWeight <= 0) return [];
      const firstTime = syncAnchors.length > 0 ? Math.min(startTime, syncAnchors[0].time) : startTime;
      const lastTime = syncAnchors.length > 0 ? Math.max(endTime, syncAnchors[syncAnchors.length - 1].time) : endTime;
      return [
        { time: firstTime, weight: 0 },
        ...syncAnchors,
        { time: lastTime, weight: totalWeight }
      ];
    }

    function timeToWeight(time) {
      const anchors = getEffectiveAnchors();
      if (anchors.length < 2) return 0;
      if (time <= anchors[0].time) return 0;
      const last = anchors[anchors.length - 1];
      if (time >= last.time) return totalWeight;
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i];
        const b = anchors[i + 1];
        if (time >= a.time && time <= b.time) {
          const dt = b.time - a.time;
          const tRatio = dt > 0 ? (time - a.time) / dt : 0;
          return a.weight + tRatio * (b.weight - a.weight);
        }
      }
      return totalWeight;
    }

    function weightToTime(weight) {
      const anchors = getEffectiveAnchors();
      if (anchors.length < 2) return 0;
      if (weight <= anchors[0].weight) return anchors[0].time;
      const last = anchors[anchors.length - 1];
      if (weight >= last.weight) return last.time;
      for (let i = 0; i < anchors.length - 1; i++) {
        const a = anchors[i];
        const b = anchors[i + 1];
        if (weight >= a.weight && weight <= b.weight) {
          const dw = b.weight - a.weight;
          const wRatio = dw > 0 ? (weight - a.weight) / dw : 0;
          return a.time + wRatio * (b.time - a.time);
        }
      }
      return last.time;
    }

    function calibrateSyncAtBlock(idx) {
      if (!officialAudio || !blocks.length || totalWeight <= 0) return;
      if (!Number.isFinite(officialAudio.duration) || officialAudio.duration <= 0) {
        showToast('Espera a que cargue la duración del audio');
        return;
      }
      const safeIdx = Math.max(0, Math.min(blocks.length - 1, idx));
      const blockMidWeight = cumWeights[safeIdx] + (speechWeights[safeIdx] || 0) * 0.5;
      const time = officialAudio.currentTime || 0;
      syncAnchors = syncAnchors.filter((a) => {
        if (Math.abs(a.weight - blockMidWeight) < 1) return false;
        if (a.weight < blockMidWeight && a.time >= time) return false;
        if (a.weight > blockMidWeight && a.time <= time) return false;
        return true;
      });
      syncAnchors.push({ time, weight: blockMidWeight });
      syncAnchors.sort((a, b) => a.weight - b.weight);
      syncOfficialAudioHighlight(time);
      showToast(`Sincronización calibrada en párrafo ${safeIdx + 1}`);
    }

    blocks.forEach((b, idx) => {
      b.classList.add('fr-readable-block');
      b.addEventListener('click', (e) => {
        if (deleteMode || e.target?.closest?.('a, mark.fr-mark, .fr-postit, .fr-ref-badge')) return;
        const selText = (shadow?.getSelection ? shadow.getSelection() : window.getSelection())?.toString()?.trim();
        if (selText) return;
        e.stopPropagation();
        if (audioPlaybackMode === 'audio' && officialAudio) {
          if (e.shiftKey && officialAudioActive && !officialAudio.paused) {
            e.preventDefault();
            calibrateSyncAtBlock(idx);
            return;
          }
          if ((officialAudioActive || e.detail === 2) && Number.isFinite(officialAudio.duration) && officialAudio.duration > 0 && totalWeight > 0) {
            const targetTime = weightToTime(cumWeights[idx]);
            officialAudio.currentTime = targetTime;
            syncOfficialAudioHighlight(targetTime);
            updateOfficialAudioDockProgress();
            if (officialAudio.paused) {
              officialAudioActive = true;
              officialAudio.playbackRate = prefs.ttsRate || 1;
              officialAudio.play().catch(() => {});
            }
          }
          return;
        }
        if (tts && (tts.isPlaying || e.detail === 2)) {
          tts.play(idx);
        }
      });
    });

    const playBtn = shadow.getElementById('fr-tts-play');
    const playLabel = shadow.getElementById('fr-tts-play-label');
    const prevBtn = shadow.getElementById('fr-tts-prev');
    const nextBtn = shadow.getElementById('fr-tts-next');
    const stopBtn = shadow.getElementById('fr-tts-stop');
    const engineSelect = shadow.getElementById('fr-tts-engine');
    const voiceSelect = shadow.getElementById('fr-tts-voice');
    const rateSelect = shadow.getElementById('fr-tts-rate');

    const audioDock = shadow.getElementById('fr-audio-dock');
    const audioOrb = shadow.getElementById('fr-audio-orb');
    const orbProgressEl = shadow.getElementById('fr-orb-progress');
    const dockMinimizeBtn = shadow.getElementById('fr-dock-minimize');
    const dockTitleEl = shadow.getElementById('fr-dock-title');
    const dockVoiceLabel = shadow.getElementById('fr-dock-voice-label');
    const dockMeta = shadow.getElementById('fr-dock-meta');
    const dockScrubber = shadow.getElementById('fr-dock-scrubber');
    const dockTooltip = shadow.getElementById('fr-dock-tooltip');
    const dockWaveform = shadow.getElementById('fr-dock-waveform');

    if (dockTitleEl) {
      dockTitleEl.textContent = currentArticle?.title || currentArticle?.siteName || 'Lectura en voz alta';
    }
    const dockPrevBtn = shadow.getElementById('fr-dock-prev');
    const dockPlayBtn = shadow.getElementById('fr-dock-play');
    const dockNextBtn = shadow.getElementById('fr-dock-next');
    const dockRateSelect = shadow.getElementById('fr-dock-rate');
    const toolbarModeToggle = shadow.getElementById('fr-toolbar-mode-toggle');
    const dockModeToggle = shadow.getElementById('fr-dock-mode-toggle');
    const dockSyncBtn = shadow.getElementById('fr-dock-sync-btn');
    const dockStyleBtn = shadow.getElementById('fr-dock-style-btn');
    const dockCoverImg = shadow.getElementById('fr-dock-cover');
    const playerStyleSelect = shadow.getElementById('fr-player-style');
    const dockVoiceBtn = shadow.getElementById('fr-dock-voice-btn');
    const dockStopBtn = shadow.getElementById('fr-dock-stop');

    const fallbackCoverUrl = chrome.runtime?.getURL ? chrome.runtime.getURL('icons/musicantes-isotipo.png') : '';
    const articleHeroImg = currentArticle?.authorImage || currentArticle?.heroImage || currentArticle?.coverImage || currentArticle?.image || articleEl?.querySelector('img[src]:not([src^="data:image/svg"])')?.getAttribute('src') || fallbackCoverUrl;
    if (dockCoverImg) {
      dockCoverImg.src = articleHeroImg || fallbackCoverUrl;
      dockCoverImg.onerror = () => {
        if (fallbackCoverUrl && dockCoverImg.src !== fallbackCoverUrl) {
          dockCoverImg.src = fallbackCoverUrl;
        }
      };
    }

    const applyPlayerStyle = (style) => {
      const resolved = style === 'waveform-card' ? 'waveform-card' : 'classic';
      if (audioDock) audioDock.dataset.playerStyle = resolved;
      if (playerStyleSelect) playerStyleSelect.value = resolved;
      if (dockStyleBtn) {
        dockStyleBtn.classList.toggle('active', resolved === 'waveform-card');
        dockStyleBtn.title = resolved === 'waveform-card' ? 'Cambiar a Dock clásico' : 'Cambiar a Waveform Card (con portada)';
        dockStyleBtn.setAttribute('aria-label', dockStyleBtn.title);
      }
    };
    applyPlayerStyle(prefs.playerStyle || 'classic');
    playerStyleSelect?.addEventListener('change', (e) => {
      const next = e.target.value;
      applyPlayerStyle(next);
      savePrefs({ playerStyle: next });
    });
    dockStyleBtn?.addEventListener('click', () => {
      const next = (audioDock?.dataset.playerStyle === 'waveform-card') ? 'classic' : 'waveform-card';
      applyPlayerStyle(next);
      savePrefs({ playerStyle: next });
    });
    const BAR_COUNT = 48;
    let waveBars = [];
    let isScrubbing = false;
    let dockManualExpanded = true;
    let lastDockPlaying = false;
    let lastDockPaused = false;

    function updateDockVisibility(isPlaying, isPaused) {
      lastDockPlaying = Boolean(isPlaying);
      lastDockPaused = Boolean(isPaused);
      if (!lastDockPlaying) {
        dockManualExpanded = true;
        if (audioDock) audioDock.classList.remove('open', 'is-playing');
        if (audioOrb) audioOrb.classList.remove('open', 'is-playing');
        return;
      }
      if (dockManualExpanded) {
        if (audioDock) {
          audioDock.classList.add('open');
          audioDock.classList.toggle('is-playing', !lastDockPaused);
        }
        if (audioOrb) audioOrb.classList.remove('open', 'is-playing');
      } else {
        if (audioDock) {
          audioDock.classList.remove('open');
          audioDock.classList.toggle('is-playing', !lastDockPaused);
        }
        if (audioOrb) {
          audioOrb.classList.add('open');
          audioOrb.classList.toggle('is-playing', !lastDockPaused);
        }
      }
    }

    const PLAY_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>';
    const PAUSE_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/></svg>';

    function estimateMinutesLeft(fromIndex) {
      let wordsLeft = 0;
      for (let i = Math.max(0, fromIndex); i < blockWords.length; i++) {
        wordsLeft += blockWords[i];
      }
      if (wordsLeft === 0) return 0;
      const wpm = 150 * (prefs.ttsRate || 1);
      return Math.max(1, Math.round(wordsLeft / wpm));
    }

    function buildWaveform() {
      if (!dockWaveform) return;
      const heights = [];
      if (blockWords.length === 0) {
        for (let i = 0; i < BAR_COUNT; i++) heights.push(35);
      } else {
        const raw = [];
        for (let i = 0; i < BAR_COUNT; i++) {
          const start = Math.floor((i / BAR_COUNT) * blockWords.length);
          const end = Math.min(blockWords.length, Math.max(start + 1, Math.floor(((i + 1) / BAR_COUNT) * blockWords.length)));
          let sum = 0;
          for (let j = start; j < end; j++) sum += blockWords[j];
          raw.push(sum / (end - start));
        }
        const smoothed = raw.map((val, i) => {
          const prev = raw[Math.max(0, i - 1)];
          const next = raw[Math.min(raw.length - 1, i + 1)];
          return prev * 0.2 + val * 0.6 + next * 0.2;
        });
        const minVal = Math.min(...smoothed);
        const maxVal = Math.max(...smoothed);
        const span = maxVal - minVal;
        for (let i = 0; i < BAR_COUNT; i++) {
          const pct = span > 0
            ? Math.round(22 + ((smoothed[i] - minVal) / span) * 78)
            : 55;
          heights.push(Math.min(100, Math.max(22, pct)));
        }
      }
      dockWaveform.innerHTML = heights
        .map((pct) => `<span class="fr-wave-bar" style="height: ${pct}%"></span>`)
        .join('');
      waveBars = Array.from(dockWaveform.querySelectorAll('.fr-wave-bar'));
    }

    function getProgressRatio(index) {
      const total = blocks.length;
      return total > 0 ? Math.min(1, Math.max(0, (index + 1) / total)) : 0;
    }

    function formatAudioTime(sec) {
      if (!Number.isFinite(sec) || sec < 0) return '0:00';
      const totalSec = Math.floor(sec);
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }

    function getOfficialAudioRatio() {
      if (!officialAudio || !Number.isFinite(officialAudio.duration) || officialAudio.duration <= 0) return 0;
      return Math.min(1, Math.max(0, (officialAudio.currentTime || 0) / officialAudio.duration));
    }

    function syncOfficialAudioHighlight(timeSec) {
      if (!blocks.length || totalWeight <= 0) return;
      const t = Number.isFinite(timeSec) ? timeSec : (officialAudio?.currentTime || 0);
      const targetWeight = Math.min(totalWeight, Math.max(0, timeToWeight(t)));
      let targetIdx = blocks.length - 1;
      for (let i = 0; i < blocks.length; i++) {
        if (targetWeight <= cumWeights[i + 1]) {
          targetIdx = i;
          break;
        }
      }
      const blockEl = blocks[targetIdx];
      if (!blockEl) return;

      const blockWeight = speechWeights[targetIdx] || 1;
      const blockProgress = Math.max(0, Math.min(1, (targetWeight - cumWeights[targetIdx]) / blockWeight));
      const blockTextLen = (blockEl.textContent || '').length;
      activeTtsCharOffset = Math.floor(blockProgress * blockTextLen);

      if (activeBlockEl !== blockEl) {
        if (activeBlockEl) {
          activeBlockEl.classList.remove('fr-reading-active');
        }
        blockEl.classList.add('fr-reading-active');
        activeBlockEl = blockEl;
        currentBlockIdx = targetIdx;
        blockEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }

      if (prefs.lineFocus > 0 && prefs.followTtsLineFocus !== false) {
        syncLineFocusToElement(blockEl, activeTtsCharOffset);
      }
    }

    function updateOfficialAudioDockProgress() {
      if (!officialAudio || isScrubbing) return;
      const dur = officialAudio.duration;
      const cur = officialAudio.currentTime || 0;
      const ratio = getOfficialAudioRatio();
      renderWaveformState(ratio);
      if (dockMeta) {
        dockMeta.textContent = Number.isFinite(dur) && dur > 0
          ? `${formatAudioTime(cur)} / ${formatAudioTime(dur)}`
          : `${formatAudioTime(cur)} / --:--`;
      }
    }

    function syncOfficialAudioUiState() {
      const isPlaying = Boolean(officialAudioActive && officialAudio && !officialAudio.ended);
      const isPaused = !officialAudio || officialAudio.paused;
      updateDockVisibility(isPlaying, isPaused);
      renderWaveformState(getOfficialAudioRatio());
      if (!isPlaying) {
        if (playLabel) playLabel.textContent = 'Leer';
        playBtn.classList.remove('active');
        if (dockPlayBtn) {
          dockPlayBtn.innerHTML = PLAY_SVG;
          dockPlayBtn.setAttribute('aria-label', 'Reproducir');
        }
      } else if (isPaused) {
        if (playLabel) playLabel.textContent = 'Reanudar';
        playBtn.classList.add('active');
        if (dockPlayBtn) {
          dockPlayBtn.innerHTML = PLAY_SVG;
          dockPlayBtn.setAttribute('aria-label', 'Reanudar');
        }
      } else {
        if (playLabel) playLabel.textContent = 'Pausar';
        playBtn.classList.add('active');
        if (dockPlayBtn) {
          dockPlayBtn.innerHTML = PAUSE_SVG;
          dockPlayBtn.setAttribute('aria-label', 'Pausar');
        }
      }
    }

    function stopOfficialAudio() {
      if (!officialAudio) return;
      officialAudio.pause();
      officialAudio.currentTime = 0;
      officialAudioActive = false;
      activeTtsCharOffset = 0;
      if (activeBlockEl) {
        activeBlockEl.classList.remove('fr-reading-active');
        activeBlockEl = null;
      }
      currentBlockIdx = 0;
      updateOfficialAudioDockProgress();
      syncOfficialAudioUiState();
    }

    function seekOfficialAudioBy(deltaSeconds) {
      if (!officialAudio) return;
      const dur = Number.isFinite(officialAudio.duration) && officialAudio.duration > 0 ? officialAudio.duration : Infinity;
      const nextTime = Math.min(dur, Math.max(0, (officialAudio.currentTime || 0) + deltaSeconds));
      officialAudio.currentTime = nextTime;
      if (Number.isFinite(dur)) {
        syncOfficialAudioHighlight(nextTime);
      }
      updateOfficialAudioDockProgress();
    }

    function renderWaveformState(ratio, hoverRatio = null) {
      if (orbProgressEl) {
        const c = 2 * Math.PI * 24;
        const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
        orbProgressEl.style.strokeDasharray = String(c);
        orbProgressEl.style.strokeDashoffset = String(c * (1 - clamped));
      }
      if (!waveBars.length) return;
      const activeIdx = ratio <= 0 ? -1 : Math.round(ratio * (BAR_COUNT - 1));
      const hoverIdx = hoverRatio !== null ? Math.round(hoverRatio * (BAR_COUNT - 1)) : -1;
      const isPlayingActive = audioPlaybackMode === 'audio'
        ? Boolean(officialAudio && !officialAudio.paused && !officialAudio.ended)
        : Boolean(tts?.isPlaying && !tts?.isPaused);
      waveBars.forEach((bar, i) => {
        bar.classList.toggle('played', i <= activeIdx);
        bar.classList.toggle('current', i === activeIdx && isPlayingActive);
        bar.classList.toggle('preview', hoverIdx >= 0 && i <= hoverIdx && i > activeIdx);
      });
    }

    function updateDockProgress(index) {
      currentBlockIdx = index;
      if (audioPlaybackMode === 'audio' && officialAudio) {
        updateOfficialAudioDockProgress();
        return;
      }
      if (isScrubbing) return;
      const total = blocks.length;
      const minsLeft = estimateMinutesLeft(index);
      if (dockMeta) {
        dockMeta.textContent = `${total > 0 ? index + 1 : 0} / ${total} · ~${minsLeft} min`;
      }
      renderWaveformState(getProgressRatio(index));
    }

    function updateDockVoiceLabel() {
      if (!dockVoiceLabel) return;
      if (audioPlaybackMode === 'audio' && hasOfficialAudio) {
        dockVoiceLabel.textContent = 'Audio oficial · Clic para TTS';
        dockVoiceLabel.style.cursor = 'pointer';
        return;
      }
      dockVoiceLabel.style.cursor = hasOfficialAudio ? 'pointer' : '';
      const selectedOpt = voiceSelect.options[voiceSelect.selectedIndex];
      if (!selectedOpt) {
        dockVoiceLabel.textContent = 'Voz del sistema';
        return;
      }
      let label = selectedOpt.textContent.trim();
      label = label.replace(/\s*\([a-z]{2,3}-[A-Z]{2,4}\)\s*$/i, '').trim();
      if (label.length > 28) {
        label = `${label.slice(0, 27).trimEnd()}…`;
      }
      dockVoiceLabel.textContent = label || 'Voz del sistema';
    }

    tts = new window.MicrosoftTTSEngine({
      engine: prefs.ttsEngine,
      lang: lang || 'es',
      rate: prefs.ttsRate,
      voiceName: prefs.ttsVoice,
      azureKey: prefs.azureKey,
      azureRegion: prefs.azureRegion,
      azureVoice: prefs.azureVoice,
      googleKey: prefs.googleKey,
      googleVoice: prefs.googleVoice,
      onBlockChange: (index, blockEl) => {
        activeTtsCharOffset = 0;
        if (activeBlockEl) {
          activeBlockEl.classList.remove('fr-reading-active');
          activeBlockEl = null;
        }
        if (blockEl) {
          blockEl.classList.add('fr-reading-active');
          activeBlockEl = blockEl;
          blockEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (prefs.lineFocus > 0 && prefs.followTtsLineFocus !== false) {
            requestAnimationFrame(() => syncLineFocusToElement(blockEl, 0));
            setTimeout(() => {
              if (activeBlockEl === blockEl) syncLineFocusToElement(blockEl, activeTtsCharOffset);
            }, 320);
          }
        }
        updateDockProgress(index);
      },
      onProgress: ({ block, charIndex }) => {
        activeTtsCharOffset = charIndex || 0;
        if (block && prefs.lineFocus > 0 && prefs.followTtsLineFocus !== false) {
          syncLineFocusToElement(block, activeTtsCharOffset);
        }
      },
      onStateChange: ({ isPlaying, isPaused }) => {
        updateDockVisibility(isPlaying, isPaused);
        renderWaveformState(getProgressRatio(currentBlockIdx));
        if (!isPlaying) {
          if (playLabel) playLabel.textContent = 'Leer';
          playBtn.classList.remove('active');
          if (dockPlayBtn) {
            dockPlayBtn.innerHTML = PLAY_SVG;
            dockPlayBtn.setAttribute('aria-label', 'Reproducir');
          }
        } else if (isPaused) {
          if (playLabel) playLabel.textContent = 'Reanudar';
          playBtn.classList.add('active');
          if (dockPlayBtn) {
            dockPlayBtn.innerHTML = PLAY_SVG;
            dockPlayBtn.setAttribute('aria-label', 'Reanudar');
          }
        } else {
          if (playLabel) playLabel.textContent = 'Pausar';
          playBtn.classList.add('active');
          if (dockPlayBtn) {
            dockPlayBtn.innerHTML = PAUSE_SVG;
            dockPlayBtn.setAttribute('aria-label', 'Pausar');
          }
        }
      },
      onError: (msg) => {
        showToast(msg);
      }
    });

    tts.setBlocks(blocks);
    buildWaveform();
    updateDockProgress(0);

    const TOOLBAR_AUDIO_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3v3"/></svg>';
    const TOOLBAR_TTS_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" x2="12" y1="19" y2="22"/></svg>';

    function updateDockModeUi() {
      const modeLabel = audioPlaybackMode === 'audio' ? 'Audio' : 'TTS';
      const modeTitle = audioPlaybackMode === 'audio'
        ? 'Modo Audio oficial · Clic para cambiar a TTS'
        : 'Modo TTS · Clic para cambiar a Audio oficial';
      if (toolbarModeToggle) {
        toolbarModeToggle.style.display = hasOfficialAudio ? '' : 'none';
        toolbarModeToggle.innerHTML = audioPlaybackMode === 'audio' ? TOOLBAR_AUDIO_SVG : TOOLBAR_TTS_SVG;
        toolbarModeToggle.classList.toggle('active', audioPlaybackMode === 'audio');
        toolbarModeToggle.title = modeTitle;
        toolbarModeToggle.setAttribute('aria-label', modeTitle);
      }
      if (dockModeToggle) {
        dockModeToggle.style.display = hasOfficialAudio ? '' : 'none';
        dockModeToggle.textContent = modeLabel;
        dockModeToggle.title = modeTitle;
      }
      if (dockSyncBtn) {
        dockSyncBtn.style.display = hasOfficialAudio ? 'inline-flex' : 'none';
      }
      if (dockPrevBtn) {
        dockPrevBtn.title = audioPlaybackMode === 'audio' ? 'Retroceder 15s' : 'Párrafo anterior';
      }
      if (dockNextBtn) {
        dockNextBtn.title = audioPlaybackMode === 'audio' ? 'Adelantar 15s' : 'Siguiente párrafo';
      }
      updateDockVoiceLabel();
    }

    function switchAudioMode(nextMode) {
      if (!hasOfficialAudio || nextMode === audioPlaybackMode) return;
      const wasPlaying = audioPlaybackMode === 'audio'
        ? Boolean(officialAudio && !officialAudio.paused && !officialAudio.ended)
        : Boolean(tts?.isPlaying && !tts?.isPaused);

      if (audioPlaybackMode === 'audio' && officialAudio) {
        officialAudio.pause();
        officialAudioActive = false;
      } else if (tts) {
        tts.stop();
      }

      audioPlaybackMode = nextMode;
      updateDockModeUi();

      if (audioPlaybackMode === 'audio') {
        updateOfficialAudioDockProgress();
        if (wasPlaying && officialAudio) {
          officialAudioActive = true;
          officialAudio.playbackRate = prefs.ttsRate || 1;
          officialAudio.play().catch(() => {});
        } else {
          syncOfficialAudioUiState();
        }
      } else {
        updateDockProgress(currentBlockIdx);
        if (wasPlaying && tts) {
          tts.play(currentBlockIdx);
        }
      }
    }

    if (officialAudio) {
      officialAudio.onloadedmetadata = () => {
        if (audioPlaybackMode === 'audio') {
          updateOfficialAudioDockProgress();
        }
      };
      officialAudio.ontimeupdate = () => {
        if (audioPlaybackMode !== 'audio' || !officialAudio) return;
        syncOfficialAudioHighlight(officialAudio.currentTime || 0);
        updateOfficialAudioDockProgress();
      };
      officialAudio.onplay = () => {
        if (audioPlaybackMode !== 'audio') return;
        officialAudioActive = true;
        syncOfficialAudioUiState();
      };
      officialAudio.onpause = () => {
        if (audioPlaybackMode !== 'audio') return;
        syncOfficialAudioUiState();
      };
      officialAudio.onended = () => {
        if (audioPlaybackMode !== 'audio') return;
        stopOfficialAudio();
      };
      officialAudio.onerror = () => {
        if (audioPlaybackMode !== 'audio') return;
        const wasPlaying = officialAudioActive;
        stopOfficialAudio();
        showToast('No se pudo cargar el audio oficial; cambiando a lectura por voz (TTS)');
        switchAudioMode('tts');
        if (wasPlaying && tts) {
          tts.play(currentBlockIdx);
        }
      };
    }

    if (toolbarModeToggle) {
      toolbarModeToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        switchAudioMode(audioPlaybackMode === 'audio' ? 'tts' : 'audio');
      });
    }
    if (dockModeToggle) {
      dockModeToggle.addEventListener('click', (e) => {
        e.stopPropagation();
        switchAudioMode(audioPlaybackMode === 'audio' ? 'tts' : 'audio');
      });
    }
    if (dockSyncBtn) {
      dockSyncBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!hasOfficialAudio || !officialAudio) return;
        if (audioPlaybackMode !== 'audio') {
          switchAudioMode('audio');
        }
        calibrateSyncAtBlock(currentBlockIdx);
      });
    }
    if (dockVoiceLabel) {
      dockVoiceLabel.addEventListener('click', (e) => {
        if (!hasOfficialAudio) return;
        e.stopPropagation();
        switchAudioMode(audioPlaybackMode === 'audio' ? 'tts' : 'audio');
      });
    }
    updateDockModeUi();

    function populateVoices() {
      voiceSelect.innerHTML = '';
      if (prefs.ttsEngine === 'azure') {
        const azureVoices = window.MicrosoftTTSEngine.getAzureVoices();
        azureVoices.forEach((v) => {
          const opt = document.createElement('option');
          opt.value = v.name;
          opt.textContent = v.label;
          voiceSelect.appendChild(opt);
        });
        voiceSelect.value = prefs.azureVoice || azureVoices[0].name;
      } else if (prefs.ttsEngine === 'google') {
        const googleVoices = window.MicrosoftTTSEngine.getGoogleVoices();
        googleVoices.forEach((v) => {
          const opt = document.createElement('option');
          opt.value = v.name;
          opt.textContent = v.label;
          voiceSelect.appendChild(opt);
        });
        voiceSelect.value = prefs.googleVoice || googleVoices[0].name;
      } else {
        const voices = tts.getAvailableWebVoices(lang);
        if (voices.length === 0) {
          const opt = document.createElement('option');
          opt.value = '';
          opt.textContent = 'Voz del sistema';
          voiceSelect.appendChild(opt);
          updateDockVoiceLabel();
          return;
        }
        voices.forEach((v) => {
          const opt = document.createElement('option');
          opt.value = v.name;
          opt.textContent = `${v.name} (${v.lang})`;
          voiceSelect.appendChild(opt);
        });
        if (prefs.ttsVoice && voices.some((v) => v.name === prefs.ttsVoice)) {
          voiceSelect.value = prefs.ttsVoice;
        } else {
          voiceSelect.value = voices[0].name;
          savePrefs({ ttsVoice: voices[0].name });
          tts.updateSettings({ voiceName: voices[0].name });
        }
      }
      updateDockVoiceLabel();
    }

    engineSelect.value = prefs.ttsEngine;
    if (rateSelect) rateSelect.value = String(prefs.ttsRate);
    if (dockRateSelect) dockRateSelect.value = String(prefs.ttsRate);
    populateVoices();

    if ('speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = () => {
        if (prefs.ttsEngine === 'webspeech') populateVoices();
      };
    }

    engineSelect.addEventListener('change', (e) => {
      const engine = e.target.value;
      tts.stop();
      savePrefs({ ttsEngine: engine });
      tts.updateSettings({ engine });
      populateVoices();
      if (engine === 'azure' && !prefs.azureKey) {
        showToast('Modo gratuito activo: usando voz del navegador compatible con el idioma elegido');
      } else if (engine === 'google' && !prefs.googleKey) {
        showToast('Modo gratuito activo: usando voz del navegador compatible con el idioma elegido');
      }
    });

    voiceSelect.addEventListener('change', (e) => {
      const val = e.target.value;
      if (prefs.ttsEngine === 'azure') {
        savePrefs({ azureVoice: val });
        tts.updateSettings({ azureVoice: val });
      } else if (prefs.ttsEngine === 'google') {
        savePrefs({ googleVoice: val });
        tts.updateSettings({ googleVoice: val });
      } else {
        savePrefs({ ttsVoice: val });
        tts.updateSettings({ voiceName: val });
      }
      updateDockVoiceLabel();
    });

    function handleRateChange(e) {
      const rate = Number(e.target.value);
      if (rateSelect) rateSelect.value = String(rate);
      if (dockRateSelect) dockRateSelect.value = String(rate);
      savePrefs({ ttsRate: rate });
      tts.updateSettings({ rate });
      if (refTts) refTts.updateSettings({ rate });
      if (officialAudio) {
        officialAudio.playbackRate = rate;
      }
      updateDockProgress(currentBlockIdx);
    }

    if (rateSelect) rateSelect.addEventListener('change', handleRateChange);
    if (dockRateSelect) dockRateSelect.addEventListener('change', handleRateChange);

    function togglePlayPause() {
      if (audioPlaybackMode === 'audio' && officialAudio) {
        if (officialAudio.paused || officialAudio.ended) {
          officialAudioActive = true;
          officialAudio.playbackRate = prefs.ttsRate || 1;
          if (officialAudio.readyState === 0 && !officialAudio.error) {
            try { officialAudio.load(); } catch (_) {}
          }
          officialAudio.play().catch((err) => {
            if (err?.name === 'AbortError') return;
            officialAudioActive = false;
            syncOfficialAudioUiState();
            showToast(`No se pudo reproducir el audio oficial (${err?.message || 'error'}); usando voz TTS`);
            switchAudioMode('tts');
            if (tts) tts.play(currentBlockIdx);
          });
          if (prefs.lineFocus > 0 && prefs.followTtsLineFocus !== false && activeBlockEl) {
            requestAnimationFrame(() => syncLineFocusToElement(activeBlockEl, activeTtsCharOffset));
          }
        } else {
          officialAudio.pause();
        }
        return;
      }
      if (!tts.isPlaying) {
        tts.play();
        if (prefs.lineFocus > 0 && prefs.followTtsLineFocus !== false && activeBlockEl) {
          requestAnimationFrame(() => syncLineFocusToElement(activeBlockEl));
        }
      } else if (tts.isPaused) {
        tts.resume();
        if (prefs.lineFocus > 0 && prefs.followTtsLineFocus !== false && activeBlockEl) {
          requestAnimationFrame(() => syncLineFocusToElement(activeBlockEl));
        }
      } else {
        tts.pause();
      }
    }
    togglePlaybackFn = togglePlayPause;

    if (playBtn) playBtn.addEventListener('click', togglePlayPause);
    if (dockPlayBtn) dockPlayBtn.addEventListener('click', togglePlayPause);

    if (dockScrubber) {
      const getScrubberInfo = (clientX) => {
        if (!blocks.length) return null;
        const rect = dockScrubber.getBoundingClientRect();
        if (!rect.width) return null;
        const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
        const targetIdx = Math.min(blocks.length - 1, Math.floor(ratio * blocks.length));
        return { ratio, targetIdx };
      };

      const renderScrubPreview = (clientX) => {
        const info = getScrubberInfo(clientX);
        if (!info) return null;
        renderWaveformState(info.ratio);
        if (dockMeta) {
          if (audioPlaybackMode === 'audio' && officialAudio) {
            const dur = officialAudio.duration;
            dockMeta.textContent = Number.isFinite(dur) && dur > 0
              ? `${formatAudioTime(info.ratio * dur)} / ${formatAudioTime(dur)}`
              : `${Math.round(info.ratio * 100)}%`;
          } else {
            dockMeta.textContent = `${info.targetIdx + 1} / ${blocks.length} · ~${estimateMinutesLeft(info.targetIdx)} min`;
          }
        }
        return info;
      };

      const updateTooltip = (info) => {
        if (!dockTooltip || !info) return;
        const raw = (blocks[info.targetIdx]?.textContent || '').replace(/\s+/g, ' ').trim();
        const snippet = raw.length > 32 ? raw.slice(0, 32) + '…' : raw;
        dockTooltip.textContent = snippet ? `Párrafo ${info.targetIdx + 1} · "${snippet}"` : `Párrafo ${info.targetIdx + 1}`;
        dockTooltip.style.left = `${Math.max(18, Math.min(82, info.ratio * 100))}%`;
        dockTooltip.classList.add('visible');
      };

      dockScrubber.addEventListener('pointerdown', (e) => {
        if (!blocks.length || !tts) return;
        isScrubbing = true;
        dockScrubber.setPointerCapture(e.pointerId);
        renderScrubPreview(e.clientX);
      });

      dockScrubber.addEventListener('pointermove', (e) => {
        if (isScrubbing) {
          const info = renderScrubPreview(e.clientX);
          updateTooltip(info);
          return;
        }
        const info = getScrubberInfo(e.clientX);
        const currentRatio = audioPlaybackMode === 'audio'
          ? getOfficialAudioRatio()
          : getProgressRatio(currentBlockIdx);
        renderWaveformState(currentRatio, info ? info.ratio : null);
        updateTooltip(info);
      });

      dockScrubber.addEventListener('pointerleave', () => {
        dockTooltip?.classList.remove('visible');
        if (isScrubbing) return;
        const currentRatio = audioPlaybackMode === 'audio'
          ? getOfficialAudioRatio()
          : getProgressRatio(currentBlockIdx);
        renderWaveformState(currentRatio, null);
      });

      dockScrubber.addEventListener('pointerup', (e) => {
        if (!isScrubbing) return;
        isScrubbing = false;
        if (dockScrubber.hasPointerCapture(e.pointerId)) {
          dockScrubber.releasePointerCapture(e.pointerId);
        }
        const info = renderScrubPreview(e.clientX);
        if (info && audioPlaybackMode === 'audio' && officialAudio) {
          if (Number.isFinite(officialAudio.duration) && officialAudio.duration > 0) {
            const targetTime = info.ratio * officialAudio.duration;
            officialAudio.currentTime = targetTime;
            syncOfficialAudioHighlight(targetTime);
            if (!officialAudioActive) {
              officialAudioActive = true;
              officialAudio.playbackRate = prefs.ttsRate || 1;
              officialAudio.play().catch(() => {});
            }
          }
          updateOfficialAudioDockProgress();
          return;
        }
        if (info && tts) {
          tts.play(info.targetIdx);
        }
      });

      dockScrubber.addEventListener('pointercancel', (e) => {
        dockTooltip?.classList.remove('visible');
        if (!isScrubbing) return;
        isScrubbing = false;
        if (dockScrubber.hasPointerCapture(e.pointerId)) {
          dockScrubber.releasePointerCapture(e.pointerId);
        }
        updateDockProgress(currentBlockIdx);
      });
    }

    if (dockVoiceBtn) {
      dockVoiceBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const popover = shadow.getElementById('fr-settings-popover');
        const settingsBackdrop = shadow.getElementById('fr-settings-backdrop');
        const settingsBtn = shadow.getElementById('fr-settings-toggle');
        if (popover) {
          const open = popover.classList.toggle('open');
          settingsBackdrop?.classList.toggle('open', open);
          if (settingsBtn) settingsBtn.classList.toggle('active', open);
        }
      });
    }

    const handlePrev = () => {
      if (audioPlaybackMode === 'audio' && officialAudio) {
        seekOfficialAudioBy(-15);
      } else {
        tts.prev();
      }
    };
    const handleNext = () => {
      if (audioPlaybackMode === 'audio' && officialAudio) {
        seekOfficialAudioBy(15);
      } else {
        tts.next();
      }
    };
    const handleStop = () => {
      if (audioPlaybackMode === 'audio' && officialAudio) {
        stopOfficialAudio();
      } else {
        tts.stop();
      }
    };

    if (prevBtn) prevBtn.addEventListener('click', handlePrev);
    if (nextBtn) nextBtn.addEventListener('click', handleNext);
    if (stopBtn) stopBtn.addEventListener('click', handleStop);
    if (dockPrevBtn) dockPrevBtn.addEventListener('click', handlePrev);
    if (dockNextBtn) dockNextBtn.addEventListener('click', handleNext);
    if (dockStopBtn) dockStopBtn.addEventListener('click', handleStop);
    if (audioOrb) {
      audioOrb.addEventListener('click', () => {
        dockManualExpanded = true;
        updateDockVisibility(lastDockPlaying, lastDockPaused);
      });
    }
    if (dockMinimizeBtn) {
      dockMinimizeBtn.addEventListener('click', () => {
        dockManualExpanded = false;
        updateDockVisibility(lastDockPlaying, lastDockPaused);
      });
    }
  }

  function initPageTranslator(root, articleEl) {
    const btn = shadow.getElementById('fr-translate-page-btn');
    const titleEl = shadow.querySelector('.fr-title');
    if (!btn || !titleEl) return;

    let isTranslated = false;
    let isTranslating = false;
    let originalTitle = titleEl.textContent;
    let originalHtml = articleEl.innerHTML;

    if (currentArticle.lang === 'en' && (prefs.translateLang || 'es') !== 'en') {
      btn.title = 'Inglés detectado · Clic para traducir al español';
    }

    async function translateBatchChromeLocal(texts, sourceLang, targetLang) {
      if (!('Translator' in self)) return null;
      const src = sourceLang && sourceLang !== 'auto' ? sourceLang : 'en';
      const translator = await self.Translator.create({
        sourceLanguage: src,
        targetLanguage: targetLang
      });
      const out = [];
      for (const t of texts) {
        out.push(await translator.translate(t));
      }
      return out;
    }

    async function runTranslation() {
      if (isTranslating) return;
      if (isTranslated) {
        titleEl.textContent = originalTitle;
        articleEl.innerHTML = originalHtml;
        isTranslated = false;
        btn.classList.remove('active');
        if (tts) {
          tts.setBlocks(articleEl.querySelectorAll('p, h1, h2, h3, h4, li, blockquote'));
          tts.updateSettings({ lang: currentArticle.lang || 'es' });
        }
        showToast('Mostrando texto original');
        return;
      }

      isTranslating = true;
      btn.classList.add('active');
      const targetLang = prefs.translateLang || 'es';
      const sourceLang = currentArticle.lang || 'auto';
      const provider = prefs.translateProvider || 'google';
      showToast(`Traduciendo artículo a ${targetLang.toUpperCase()}...`);

      try {
        originalTitle = titleEl.textContent;
        originalHtml = articleEl.innerHTML;

        const targets = Array.from(articleEl.querySelectorAll('p, h1, h2, h3, h4, blockquote, li'))
          .filter((el) => {
            // Translate leaf blocks so nested lists/paragraphs aren't translated twice
            return !el.querySelector('p, h1, h2, h3, h4, blockquote') && (el.textContent || '').trim().length > 0;
          });

        const texts = [originalTitle, ...targets.map((el) => el.textContent.trim())];
        let translations = null;

        if (provider === 'chrome') {
          try {
            translations = await translateBatchChromeLocal(texts, sourceLang, targetLang);
          } catch (_) {
            translations = null;
          }
        }

        if (!translations) {
          const resp = await new Promise((resolve) => {
            chrome.runtime.sendMessage({
              action: 'translate-batch',
              provider: provider === 'chrome' ? 'google' : provider,
              texts,
              sourceLang,
              targetLang,
              libreUrl: prefs.libreTranslateUrl || ''
            }, (r) => {
              if (chrome.runtime.lastError) {
                resolve({ ok: false, error: chrome.runtime.lastError.message });
              } else {
                resolve(r || { ok: false, error: 'Sin respuesta del traductor' });
              }
            });
          });
          if (!resp.ok) throw new Error(resp.error || 'Error de traducción');
          translations = resp.translations;
        }

        if (translations[0]) titleEl.textContent = translations[0];
        targets.forEach((el, idx) => {
          const t = translations[idx + 1];
          if (t) el.textContent = t;
        });

        isTranslated = true;
        if (tts) {
          tts.setBlocks(articleEl.querySelectorAll('p, h1, h2, h3, h4, li, blockquote'));
          tts.updateSettings({ lang: targetLang });
        }
        showToast('Artículo traducido');
      } catch (err) {
        btn.classList.remove('active');
        showToast(`No se pudo traducir: ${err.message}`);
      } finally {
        isTranslating = false;
      }
    }

    btn.addEventListener('click', runTranslation);

    if (prefs.autoTranslateEnglish && currentArticle.lang === 'en' && (prefs.translateLang || 'es') !== 'en') {
      runTranslation();
    }
  }

  function initMultiSearch(root, articleEl) {
    const SEARCH_PALETTE = [
      '#fef08a', '#bbf7d0', '#bae6fd', '#fbcfe8', '#fed7aa',
      '#e9d5ff', '#a7f3d0', '#fde68a', '#fecaca', '#c7d2fe'
    ];

    const toggleBtn = shadow.getElementById('fr-search-toggle');
    const bar = shadow.getElementById('fr-search-bar');
    const input = shadow.getElementById('fr-search-input');
    const addBtn = shadow.getElementById('fr-search-add');
    const countEl = shadow.getElementById('fr-search-count');
    const prevBtn = shadow.getElementById('fr-search-prev');
    const nextBtn = shadow.getElementById('fr-search-next');
    const caseBtn = shadow.getElementById('fr-search-case');
    const diacriticsBtn = shadow.getElementById('fr-search-diacritics');
    const wholeBtn = shadow.getElementById('fr-search-whole');
    const styleSelect = shadow.getElementById('fr-search-style');
    const randomizeBtn = shadow.getElementById('fr-search-randomize');
    const xrayBtn = shadow.getElementById('fr-search-xray');
    const xrayDrawer = shadow.getElementById('fr-xray-drawer');
    const xrayClose = shadow.getElementById('fr-xray-close');
    const xrayList = shadow.getElementById('fr-xray-list');
    const listsBtn = shadow.getElementById('fr-search-lists-btn');
    const listsPanel = shadow.getElementById('fr-search-lists-panel');
    const listNameInput = shadow.getElementById('fr-search-list-name');
    const saveListBtn = shadow.getElementById('fr-search-save-list');
    const importBtn = shadow.getElementById('fr-search-import-btn');
    const importFile = shadow.getElementById('fr-search-import-file');
    const exportBtn = shadow.getElementById('fr-search-export-btn');
    const savedListsEl = shadow.getElementById('fr-search-saved-lists');
    const clearBtn = shadow.getElementById('fr-search-clear');
    const closeBtn = shadow.getElementById('fr-search-close');
    const chipsEl = shadow.getElementById('fr-search-chips');
    const markersEl = shadow.getElementById('fr-search-markers');

    // State
    let terms = []; // { id, text, color, enabled, count }
    let liveQuery = '';
    let matchMarks = []; // Array of <mark class="fr-search-mark">
    let activeMatchIdx = -1;
    let colorCursor = 0;

    // Sync initial UI state from prefs
    caseBtn.classList.toggle('active', Boolean(prefs.searchCaseSensitive));
    diacriticsBtn.classList.toggle('active', prefs.searchIgnoreDiacritics !== false);
    wholeBtn.classList.toggle('active', Boolean(prefs.searchWholeWord));
    styleSelect.value = prefs.searchHighlightStyle || 'background';

    function getContrastTextColor(hex) {
      const clean = String(hex || '#fef08a').replace('#', '');
      const full = clean.length === 3
        ? clean.split('').map((c) => c + c).join('')
        : clean.padEnd(6, '0').slice(0, 6);
      const r = parseInt(full.slice(0, 2), 16) / 255;
      const g = parseInt(full.slice(2, 4), 16) / 255;
      const b = parseInt(full.slice(4, 6), 16) / 255;
      const toLinear = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
      const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
      return lum > 0.42 ? '#18181b' : '#ffffff';
    }

    function stripDiacritics(str) {
      return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function normalizeForSearch(str) {
      let s = str;
      if (prefs.searchIgnoreDiacritics !== false) {
        s = stripDiacritics(s);
      }
      if (!prefs.searchCaseSensitive) {
        s = s.toLowerCase();
      }
      return s;
    }

    function buildNormalizedWithMap(rawText) {
      const ignoreDia = prefs.searchIgnoreDiacritics !== false;
      const caseSens = Boolean(prefs.searchCaseSensitive);
      let norm = '';
      const map = []; // norm index -> raw UTF-16 index

      for (let i = 0; i < rawText.length; i++) {
        let ch = rawText[i];
        // Handle surrogate pairs cleanly
        const code = rawText.charCodeAt(i);
        if (code >= 0xD800 && code <= 0xDBFF && i + 1 < rawText.length) {
          ch = rawText.slice(i, i + 2);
        }
        let processed = ignoreDia ? stripDiacritics(ch) : ch;
        if (!caseSens) processed = processed.toLowerCase();
        for (let j = 0; j < processed.length; j++) {
          norm += processed[j];
          map.push(i);
        }
        if (ch.length === 2) i++;
      }
      map.push(rawText.length);
      return { norm, map };
    }

    function isWordChar(ch) {
      if (!ch) return false;
      return /[\p{L}\p{N}_]/u.test(ch);
    }

    function unwrapSearchMarks() {
      const existing = articleEl.querySelectorAll('mark.fr-search-mark');
      if (existing.length === 0) return;
      const parents = new Set();
      existing.forEach((mark) => {
        const parent = mark.parentNode;
        if (!parent) return;
        parents.add(parent);
        while (mark.firstChild) {
          parent.insertBefore(mark.firstChild, mark);
        }
        parent.removeChild(mark);
      });
      parents.forEach((p) => p.normalize());
    }

    function applyStyleToMark(mark, color) {
      const style = prefs.searchHighlightStyle || 'background';
      mark.dataset.style = style;
      mark.style.backgroundColor = '';
      mark.style.color = '';
      mark.style.textDecoration = '';
      mark.style.textDecorationColor = '';
      mark.style.textDecorationThickness = '';

      if (style === 'background') {
        mark.style.backgroundColor = color;
        mark.style.color = getContrastTextColor(color);
      } else {
        mark.style.textDecorationColor = color;
        mark.style.textDecorationThickness = '2.5px';
        if (style === 'underline') mark.style.textDecorationLine = 'underline';
        else if (style === 'wavy') {
          mark.style.textDecorationLine = 'underline';
          mark.style.textDecorationStyle = 'wavy';
        } else if (style === 'dotted') {
          mark.style.textDecorationLine = 'underline';
          mark.style.textDecorationStyle = 'dotted';
        } else if (style === 'double') {
          mark.style.textDecorationLine = 'underline';
          mark.style.textDecorationStyle = 'double';
        } else if (style === 'overline') mark.style.textDecorationLine = 'overline';
        else if (style === 'strikethrough') mark.style.textDecorationLine = 'line-through';
      }
    }

    function getActiveTerms() {
      const active = terms.filter((t) => t.enabled && t.text.trim().length > 0);
      const q = liveQuery.trim();
      if (q && !terms.some((t) => normalizeForSearch(t.text) === normalizeForSearch(q))) {
        active.push({
          id: '__live__',
          text: q,
          color: SEARCH_PALETTE[colorCursor % SEARCH_PALETTE.length],
          enabled: true,
          isLive: true
        });
      }
      return active;
    }

    function renderMarkers() {
      markersEl.innerHTML = '';
      if (prefs.searchShowMarkers === false || matchMarks.length === 0) {
        markersEl.style.display = 'none';
        return;
      }
      markersEl.style.display = 'block';
      const totalH = root.scrollHeight || 1;
      const rootRect = root.getBoundingClientRect();

      matchMarks.forEach((mark, idx) => {
        const rect = mark.getBoundingClientRect();
        const absTop = rect.top - rootRect.top + root.scrollTop;
        const pct = Math.max(0.5, Math.min(99.5, (absTop / totalH) * 100));
        const dot = document.createElement('button');
        dot.className = 'fr-search-marker' + (idx === activeMatchIdx ? ' active' : '');
        dot.style.top = `${pct}%`;
        dot.style.backgroundColor = mark.dataset.color || '#fef08a';
        dot.title = mark.textContent;
        dot.addEventListener('click', (e) => {
          e.stopPropagation();
          focusMatch(idx);
        });
        markersEl.appendChild(dot);
      });
    }

    function renderXRayPanel() {
      if (!xrayDrawer.classList.contains('open')) return;
      if (matchMarks.length === 0) {
        xrayList.innerHTML = '<p class="fr-notes-empty">No hay coincidencias para mostrar en Rayos-X.</p>';
        return;
      }

      xrayList.innerHTML = '';
      matchMarks.forEach((mark, idx) => {
        const block = mark.closest('p, li, blockquote, h1, h2, h3, h4, td, th, pre') || mark.parentElement;
        const blockText = block ? block.textContent || '' : mark.textContent;
        const termText = mark.textContent;

        // Find approximate snippet around mark inside block
        let before = '';
        let after = '';
        if (block && block.contains(mark)) {
          try {
            const rangeBefore = document.createRange();
            rangeBefore.setStart(block, 0);
            rangeBefore.setEndBefore(mark);
            const rawBefore = rangeBefore.toString().replace(/\s+/g, ' ');
            before = rawBefore.length > 48 ? '…' + rawBefore.slice(-48) : rawBefore;

            const rangeAfter = document.createRange();
            rangeAfter.setStartAfter(mark);
            rangeAfter.setEnd(block, block.childNodes.length);
            const rawAfter = rangeAfter.toString().replace(/\s+/g, ' ');
            after = rawAfter.length > 56 ? rawAfter.slice(0, 56) + '…' : rawAfter;
          } catch (_) {}
        }

        const item = document.createElement('button');
        item.className = 'fr-xray-item' + (idx === activeMatchIdx ? ' active' : '');
        const badgeColor = mark.dataset.color || '#fef08a';
        const badgeText = getContrastTextColor(badgeColor);
        item.innerHTML = `
          <span class="fr-xray-idx">#${idx + 1}</span>
          <span class="fr-xray-snippet">${escapeHtml(before)}<mark style="background:${badgeColor};color:${badgeText};padding:0 3px;border-radius:3px;font-weight:500;">${escapeHtml(termText)}</mark>${escapeHtml(after)}</span>
        `;
        item.addEventListener('click', () => {
          focusMatch(idx);
        });
        xrayList.appendChild(item);
      });
    }

    function updateCountDisplay() {
      if (matchMarks.length === 0) {
        countEl.textContent = '0/0';
      } else {
        const current = activeMatchIdx >= 0 ? activeMatchIdx + 1 : 0;
        countEl.textContent = `${current}/${matchMarks.length}`;
      }
    }

    function focusMatch(idx) {
      if (matchMarks.length === 0) return;
      if (activeMatchIdx >= 0 && matchMarks[activeMatchIdx]) {
        matchMarks[activeMatchIdx].classList.remove('fr-search-mark-active');
      }
      activeMatchIdx = ((idx % matchMarks.length) + matchMarks.length) % matchMarks.length;
      const target = matchMarks[activeMatchIdx];
      target.classList.add('fr-search-mark-active');
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      updateCountDisplay();
      renderMarkers();
      renderXRayPanel();
    }

    function runSearch(preserveIndex = false) {
      unwrapSearchMarks();
      matchMarks = [];
      terms.forEach((t) => { t.count = 0; });

      const activeTerms = getActiveTerms();
      if (activeTerms.length === 0) {
        activeMatchIdx = -1;
        updateCountDisplay();
        renderChips();
        renderMarkers();
        renderXRayPanel();
        return;
      }

      const preparedTerms = activeTerms
        .map((t) => ({ ...t, norm: normalizeForSearch(t.text.trim()) }))
        .filter((t) => t.norm.length > 0);

      if (preparedTerms.length === 0) {
        activeMatchIdx = -1;
        updateCountDisplay();
        renderChips();
        renderMarkers();
        renderXRayPanel();
        return;
      }

      // Collect text nodes first so DOM mutations don't disturb TreeWalker
      const walker = document.createTreeWalker(articleEl, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
          if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;
          if (parent.closest('.fr-postit, script, style, noscript')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });

      const textNodes = [];
      let n;
      while ((n = walker.nextNode())) textNodes.push(n);

      const wholeWord = Boolean(prefs.searchWholeWord);

      textNodes.forEach((textNode) => {
        const raw = textNode.nodeValue;
        const { norm, map } = buildNormalizedWithMap(raw);
        if (!norm) return;

        // Collect all non-overlapping matches in this textNode
        const hits = [];
        preparedTerms.forEach((term) => {
          let pos = 0;
          while (pos <= norm.length - term.norm.length) {
            const foundIdx = norm.indexOf(term.norm, pos);
            if (foundIdx === -1) break;
            const endNorm = foundIdx + term.norm.length;

            let valid = true;
            if (wholeWord) {
              const prevCh = foundIdx > 0 ? norm[foundIdx - 1] : '';
              const nextCh = endNorm < norm.length ? norm[endNorm] : '';
              if (isWordChar(prevCh) || isWordChar(nextCh)) valid = false;
            }

            if (valid) {
              hits.push({
                startRaw: map[foundIdx],
                endRaw: map[endNorm],
                term
              });
              pos = endNorm;
            } else {
              pos = foundIdx + 1;
            }
          }
        });

        if (hits.length === 0) return;

        // Sort by startRaw ascending, longer match first
        hits.sort((a, b) => a.startRaw - b.startRaw || (b.endRaw - b.startRaw) - (a.endRaw - a.startRaw));

        // Filter overlaps
        const nonOverlapping = [];
        let lastEnd = 0;
        for (const h of hits) {
          if (h.startRaw >= lastEnd) {
            nonOverlapping.push(h);
            lastEnd = h.endRaw;
          }
        }

        if (nonOverlapping.length === 0) return;

        const frag = document.createDocumentFragment();
        let cursor = 0;
        nonOverlapping.forEach((h) => {
          if (h.startRaw > cursor) {
            frag.appendChild(document.createTextNode(raw.slice(cursor, h.startRaw)));
          }
          const mark = document.createElement('mark');
          mark.className = 'fr-search-mark';
          mark.dataset.termId = h.term.id;
          mark.dataset.color = h.term.color;
          mark.textContent = raw.slice(h.startRaw, h.endRaw);
          applyStyleToMark(mark, h.term.color);
          frag.appendChild(mark);
          matchMarks.push(mark);
          if (!h.term.isLive) {
            h.term.count = (h.term.count || 0) + 1;
          }
          cursor = h.endRaw;
        });
        if (cursor < raw.length) {
          frag.appendChild(document.createTextNode(raw.slice(cursor)));
        }
        textNode.parentNode.replaceChild(frag, textNode);
      });

      if (matchMarks.length === 0) {
        activeMatchIdx = -1;
      } else if (preserveIndex && activeMatchIdx >= 0 && activeMatchIdx < matchMarks.length) {
        matchMarks[activeMatchIdx].classList.add('fr-search-mark-active');
      } else {
        activeMatchIdx = 0;
        matchMarks[0].classList.add('fr-search-mark-active');
      }

      updateCountDisplay();
      renderChips();
      renderMarkers();
      renderXRayPanel();
    }

    function addTermsFromString(str) {
      const parts = String(str || '')
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 0) return false;

      let added = false;
      parts.forEach((part) => {
        const exists = terms.some((t) => normalizeForSearch(t.text) === normalizeForSearch(part));
        if (!exists) {
          terms.push({
            id: `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            text: part,
            color: SEARCH_PALETTE[colorCursor % SEARCH_PALETTE.length],
            enabled: true,
            count: 0
          });
          colorCursor++;
          added = true;
        }
      });
      return added;
    }

    function renderChips() {
      chipsEl.innerHTML = '';
      if (terms.length === 0) {
        chipsEl.style.display = 'none';
        return;
      }
      chipsEl.style.display = 'flex';
      terms.forEach((term, idx) => {
        const chip = document.createElement('div');
        chip.className = 'fr-search-chip' + (term.enabled ? '' : ' disabled');

        const colorInput = document.createElement('input');
        colorInput.type = 'color';
        colorInput.className = 'fr-chip-color';
        colorInput.value = term.color;
        colorInput.title = 'Cambiar color';
        colorInput.addEventListener('input', (e) => {
          term.color = e.target.value;
          runSearch(true);
        });

        const labelBtn = document.createElement('button');
        labelBtn.className = 'fr-chip-label';
        labelBtn.textContent = term.text;
        labelBtn.title = term.enabled ? 'Clic para pausar este término' : 'Clic para activar este término';
        labelBtn.addEventListener('click', () => {
          term.enabled = !term.enabled;
          runSearch(false);
        });

        const badge = document.createElement('span');
        badge.className = 'fr-chip-count';
        badge.textContent = String(term.count || 0);

        const removeBtn = document.createElement('button');
        removeBtn.className = 'fr-chip-remove';
        removeBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
        removeBtn.title = 'Quitar término';
        removeBtn.addEventListener('click', () => {
          terms.splice(idx, 1);
          runSearch(false);
        });

        chip.append(colorInput, labelBtn, badge, removeBtn);
        chipsEl.appendChild(chip);
      });
    }

    function renderSavedLists() {
      const lists = Array.isArray(prefs.searchSavedLists) ? prefs.searchSavedLists : [];
      savedListsEl.innerHTML = '';
      if (lists.length === 0) {
        savedListsEl.innerHTML = '<div class="fr-search-lists-empty">No hay listas guardadas aún.</div>';
        return;
      }
      lists.forEach((list, idx) => {
        const listTerms = Array.isArray(list?.terms) ? list.terms : [];
        const listName = list?.name || 'Lista';
        const row = document.createElement('div');
        row.className = 'fr-search-saved-row';

        const loadBtn = document.createElement('button');
        loadBtn.className = 'fr-btn fr-btn-xs';
        loadBtn.textContent = `${listName} (${listTerms.length})`;
        loadBtn.title = listTerms.map((t) => t.text).join(', ');
        loadBtn.addEventListener('click', () => {
          terms = listTerms.map((t, i) => ({
            id: `t_${Date.now()}_${i}`,
            text: t.text,
            color: t.color || SEARCH_PALETTE[i % SEARCH_PALETTE.length],
            enabled: true,
            count: 0
          }));
          liveQuery = '';
          input.value = '';
          listsPanel.classList.remove('open');
          runSearch(false);
          showToast(`Lista "${listName}" cargada`);
        });

        const delBtn = document.createElement('button');
        delBtn.className = 'fr-btn fr-btn-xs';
        delBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
        delBtn.title = 'Eliminar lista';
        delBtn.addEventListener('click', () => {
          const next = lists.filter((_, i) => i !== idx);
          savePrefs({ searchSavedLists: next });
          renderSavedLists();
        });

        row.append(loadBtn, delBtn);
        savedListsEl.appendChild(row);
      });
    }

    // Event bindings
    toggleBtn.addEventListener('click', () => {
      if (bar.classList.contains('open')) closeSearch();
      else openSearch();
    });

    closeBtn.addEventListener('click', closeSearch);

    input.addEventListener('input', () => {
      liveQuery = input.value;
      runSearch(false);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.shiftKey) {
          if (matchMarks.length > 0) focusMatch(activeMatchIdx - 1);
          return;
        }
        const val = input.value.trim();
        if (val) {
          const added = addTermsFromString(val);
          input.value = '';
          liveQuery = '';
          if (added) {
            runSearch(false);
          } else if (matchMarks.length > 0) {
            focusMatch(activeMatchIdx + 1);
          }
        } else if (matchMarks.length > 0) {
          focusMatch(activeMatchIdx + 1);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeSearch();
      }
    });

    addBtn.addEventListener('click', () => {
      const val = input.value.trim();
      if (!val) return;
      addTermsFromString(val);
      input.value = '';
      liveQuery = '';
      runSearch(false);
      input.focus();
    });

    prevBtn.addEventListener('click', () => {
      if (matchMarks.length > 0) focusMatch(activeMatchIdx - 1);
    });

    nextBtn.addEventListener('click', () => {
      if (matchMarks.length > 0) focusMatch(activeMatchIdx + 1);
    });

    caseBtn.addEventListener('click', () => {
      const next = !Boolean(prefs.searchCaseSensitive);
      savePrefs({ searchCaseSensitive: next });
      caseBtn.classList.toggle('active', next);
      runSearch(false);
    });

    diacriticsBtn.addEventListener('click', () => {
      const next = !(prefs.searchIgnoreDiacritics !== false);
      savePrefs({ searchIgnoreDiacritics: next });
      diacriticsBtn.classList.toggle('active', next);
      runSearch(false);
    });

    wholeBtn.addEventListener('click', () => {
      const next = !Boolean(prefs.searchWholeWord);
      savePrefs({ searchWholeWord: next });
      wholeBtn.classList.toggle('active', next);
      runSearch(false);
    });

    styleSelect.addEventListener('change', (e) => {
      savePrefs({ searchHighlightStyle: e.target.value });
      runSearch(true);
    });

    randomizeBtn.addEventListener('click', () => {
      const offset = Math.floor(Math.random() * SEARCH_PALETTE.length) + 1;
      terms.forEach((t, i) => {
        t.color = SEARCH_PALETTE[(i + offset) % SEARCH_PALETTE.length];
      });
      colorCursor = (colorCursor + offset) % SEARCH_PALETTE.length;
      runSearch(true);
    });

    xrayBtn.addEventListener('click', () => {
      const open = xrayDrawer.classList.toggle('open');
      xrayBtn.classList.toggle('active', open);
      if (open) {
        shadow.getElementById('fr-notes-drawer')?.classList.remove('open');
        shadow.getElementById('fr-notes-toggle')?.classList.remove('active');
        shadow.getElementById('fr-refs-drawer')?.classList.remove('open');
        shadow.getElementById('fr-refs-toggle')?.classList.remove('active');
        renderXRayPanel();
      }
    });

    xrayClose.addEventListener('click', () => {
      xrayDrawer.classList.remove('open');
      xrayBtn.classList.remove('active');
    });

    listsBtn.addEventListener('click', () => {
      const open = listsPanel.classList.toggle('open');
      listsBtn.classList.toggle('active', open);
      if (open) renderSavedLists();
    });

    saveListBtn.addEventListener('click', () => {
      const name = listNameInput.value.trim() || `Lista ${new Date().toLocaleDateString()}`;
      if (terms.length === 0 && !liveQuery.trim()) {
        showToast('Agrega al menos una palabra antes de guardar la lista');
        return;
      }
      if (liveQuery.trim()) {
        addTermsFromString(liveQuery);
        input.value = '';
        liveQuery = '';
        runSearch(false);
      }
      const currentLists = Array.isArray(prefs.searchSavedLists) ? [...prefs.searchSavedLists] : [];
      currentLists.unshift({
        name,
        terms: terms.map((t) => ({ text: t.text, color: t.color }))
      });
      savePrefs({ searchSavedLists: currentLists.slice(0, 20) });
      listNameInput.value = '';
      renderSavedLists();
      showToast(`Lista "${name}" guardada`);
    });

    exportBtn.addEventListener('click', () => {
      if (terms.length === 0) {
        showToast('No hay términos para exportar');
        return;
      }
      const content = terms.map((t) => t.text).join('\n');
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'focus-reader-palabras.txt';
      a.click();
      URL.revokeObjectURL(url);
    });

    importBtn.addEventListener('click', () => {
      importFile.click();
    });

    importFile.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        if (file.name.endsWith('.json')) {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed)) {
            parsed.forEach((item) => {
              if (typeof item === 'string') addTermsFromString(item);
              else if (item?.text) addTermsFromString(item.text);
            });
          }
        } else {
          addTermsFromString(text);
        }
        runSearch(false);
        showToast('Palabras importadas correctamente');
      } catch {
        showToast('No se pudo leer el archivo');
      } finally {
        importFile.value = '';
      }
    });

    clearBtn.addEventListener('click', () => {
      terms = [];
      liveQuery = '';
      input.value = '';
      runSearch(false);
      input.focus();
    });

    function openSearch(prefill = '') {
      bar.classList.add('open');
      toggleBtn.classList.add('active');
      if (prefill) {
        input.value = prefill;
        liveQuery = prefill;
        runSearch(false);
      }
      setTimeout(() => {
        input.focus();
        input.select();
      }, 20);
    }

    function closeSearch() {
      bar.classList.remove('open');
      listsPanel.classList.remove('open');
      listsBtn.classList.remove('active');
      toggleBtn.classList.remove('active');
      xrayDrawer.classList.remove('open');
      xrayBtn.classList.remove('active');
      unwrapSearchMarks();
      matchMarks = [];
      activeMatchIdx = -1;
      markersEl.innerHTML = '';
      markersEl.style.display = 'none';
      updateCountDisplay();
    }

    searchApi = {
      isOpen: () => bar.classList.contains('open'),
      open: openSearch,
      close: closeSearch,
      next: () => { if (matchMarks.length > 0) focusMatch(activeMatchIdx + 1); },
      prev: () => { if (matchMarks.length > 0) focusMatch(activeMatchIdx - 1); }
    };
  }

  function onKeyDown(e) {
    if (!document.getElementById(HOST_ID)) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f' && prefs.searchInterceptCtrlF !== false && searchApi) {
      e.preventDefault();
      e.stopPropagation();
      const sel = shadow?.getSelection ? shadow.getSelection()?.toString()?.trim() : window.getSelection()?.toString()?.trim();
      searchApi.open(sel && sel.length < 80 ? sel : '');
      return;
    }

    if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      e.stopPropagation();
      createStickyNote();
      return;
    }

    if (e.key === 'F3' && searchApi?.isOpen()) {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) searchApi.prev();
      else searchApi.next();
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      const refModal = shadow?.getElementById('fr-ref-modal');
      if (refModal?.classList.contains('open')) {
        refModal.classList.remove('open');
        shadow.getElementById('fr-ref-backdrop')?.classList.remove('open');
        return;
      }
      const helpModal = shadow?.getElementById('fr-help-modal');
      if (helpModal?.classList.contains('open')) {
        helpModal.classList.remove('open');
        shadow.getElementById('fr-help-backdrop')?.classList.remove('open');
        const helpBtn = shadow.getElementById('fr-help-toggle');
        helpBtn?.classList.remove('active');
        helpBtn?.focus();
        return;
      }
      const settingsPopover = shadow?.getElementById('fr-settings-popover');
      if (settingsPopover?.classList.contains('open')) {
        settingsPopover.classList.remove('open');
        shadow.getElementById('fr-settings-backdrop')?.classList.remove('open');
        const settingsBtn = shadow.getElementById('fr-settings-toggle');
        settingsBtn?.classList.remove('active');
        settingsBtn?.focus();
        return;
      }
      const notesDrawer = shadow?.getElementById('fr-notes-drawer');
      if (notesDrawer?.classList.contains('open')) {
        notesDrawer.classList.remove('open');
        const notesBtn = shadow.getElementById('fr-notes-toggle');
        notesBtn?.classList.remove('active');
        notesBtn?.focus();
        return;
      }
      const outlineDrawer = shadow?.getElementById('fr-outline');
      if (outlineDrawer?.classList.contains('open')) {
        outlineDrawer.classList.remove('open');
        const outlineBtn = shadow.getElementById('fr-outline-toggle');
        outlineBtn?.classList.remove('active');
        outlineBtn?.focus();
        return;
      }
      const refsDrawer = shadow?.getElementById('fr-refs-drawer');
      if (refsDrawer?.classList.contains('open')) {
        refsDrawer.classList.remove('open');
        shadow.getElementById('fr-refs-toggle')?.classList.remove('active');
        return;
      }
      if (searchApi?.isOpen()) {
        searchApi.close();
        return;
      }
      if (deleteMode) {
        const root = shadow?.querySelector('.fr-root');
        if (root) setDeleteMode(root, false);
        return;
      }
      exitFocusMode();
      return;
    }

    const activeTag = shadow?.activeElement?.tagName;
    if (activeTag === 'SELECT' || activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

    if (e.code === 'Space' && (tts || officialAudio)) {
      e.preventDefault();
      e.stopPropagation();
      if (typeof togglePlaybackFn === 'function') {
        togglePlaybackFn();
      } else if (tts) {
        if (!tts.isPlaying) tts.play();
        else if (tts.isPaused) tts.resume();
        else tts.pause();
      }
    } else if (prefs.lineFocus > 0 && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      lineFocusY += e.key === 'ArrowDown' ? 32 : -32;
      lineFocusY = Math.max(60, Math.min(window.innerHeight - 60, lineFocusY));
      updateLineFocusOverlay();
    }
  }

  function bindShortcuts() {
    window.addEventListener('keydown', onKeyDown, true);
  }

  window.__focusReaderToggle = toggleFocusMode;
  toggleFocusMode();
})();
