/**
 * Background Service Worker
 * Handles keyboard shortcut (Alt+R), context menu, and popup toggle requests.
 */

async function toggleFocusInTab(tabId) {
  if (!tabId) return;

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        if (typeof window.__focusReaderToggle === 'function') {
          window.__focusReaderToggle();
          return { injected: true };
        }
        return {
          injected: false,
          isYouTubeWatch: /(?:^|\.)youtube\.com$/i.test(location.hostname) && location.pathname === '/watch'
        };
      }
    });

    const state = results?.[0]?.result;
    const alreadyInjected = Boolean(state && (state === true || state.injected));
    if (!alreadyInjected) {
      if (state?.isYouTubeWatch) {
        try {
          await chrome.scripting.executeScript({
            target: { tabId },
            world: 'MAIN',
            func: async () => {
              try {
                const player = document.getElementById('movie_player');
                const resp = player?.getPlayerResponse?.() || window.ytInitialPlayerResponse || null;
                const videoId = new URLSearchParams(location.search).get('v');

                const extractJsonAfter = (text, markerRegex) => {
                  if (!text) return null;
                  const match = markerRegex.exec(text);
                  if (!match) return null;
                  const braceStart = match.index + match[0].lastIndexOf('{');
                  let depth = 0;
                  let inString = false;
                  let quoteChar = '';
                  let escaped = false;
                  for (let i = braceStart; i < text.length; i++) {
                    const ch = text[i];
                    if (inString) {
                      if (escaped) escaped = false;
                      else if (ch === '\\') escaped = true;
                      else if (ch === quoteChar) inString = false;
                      continue;
                    }
                    if (ch === '"' || ch === "'") {
                      inString = true;
                      quoteChar = ch;
                    } else if (ch === '{') {
                      depth++;
                    } else if (ch === '}') {
                      depth--;
                      if (depth === 0) {
                        try {
                          return JSON.parse(text.slice(braceStart, i + 1));
                        } catch (_) {
                          return null;
                        }
                      }
                    }
                  }
                  return null;
                };

                const findInObject = (root, predicate) => {
                  if (!root || typeof root !== 'object') return null;
                  const stack = [root];
                  const seen = new Set();
                  while (stack.length > 0) {
                    const cur = stack.pop();
                    if (!cur || typeof cur !== 'object' || seen.has(cur)) continue;
                    seen.add(cur);
                    const hit = predicate(cur);
                    if (hit !== undefined && hit !== null) return hit;
                    if (Array.isArray(cur)) {
                      for (let i = cur.length - 1; i >= 0; i--) stack.push(cur[i]);
                    } else {
                      const keys = Object.keys(cur);
                      for (let i = keys.length - 1; i >= 0; i--) stack.push(cur[keys[i]]);
                    }
                  }
                  return null;
                };

                // Método 1 (Principal, sin pot token): YouTube youtubei/v1/get_transcript
                let transcriptJson = null;
                let initialData =
                  document.querySelector('ytd-app')?.data?.response ||
                  window.ytInitialData ||
                  null;

                const dataVideoId = initialData?.currentVideoEndpoint?.watchEndpoint?.videoId;
                if (!initialData || (videoId && dataVideoId && dataVideoId !== videoId)) {
                  try {
                    const pageRes = await fetch(location.href, { credentials: 'same-origin' });
                    if (pageRes.ok) {
                      const html = await pageRes.text();
                      const fetchedData = extractJsonAfter(
                        html,
                        /(?:var\s+ytInitialData|window\[["']ytInitialData["']\])\s*=\s*\{/
                      );
                      if (fetchedData) initialData = fetchedData;
                    }
                  } catch (_) {}
                }

                const transcriptParams = findInObject(initialData, (node) =>
                  typeof node?.getTranscriptEndpoint?.params === 'string' && node.getTranscriptEndpoint.params
                    ? node.getTranscriptEndpoint.params
                    : null
                );

                const apiKey = window.ytcfg?.get?.('INNERTUBE_API_KEY');
                const context = window.ytcfg?.get?.('INNERTUBE_CONTEXT');

                if (transcriptParams && apiKey && context) {
                  try {
                    const trRes = await fetch(
                      `https://www.youtube.com/youtubei/v1/get_transcript?key=${encodeURIComponent(apiKey)}`,
                      {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ context, params: transcriptParams })
                      }
                    );
                    if (trRes.ok) {
                      transcriptJson = await trRes.json();
                    }
                  } catch (_) {}
                }

                const hasSegments = Boolean(
                  transcriptJson &&
                  findInObject(transcriptJson, (node) =>
                    node.transcriptSegmentRenderer ||
                    (Array.isArray(node.initialSegments) && node.initialSegments.length > 0)
                      ? true
                      : null
                  )
                );

                // Método 2 (Fallback): Captura real de fetch / XHR de /api/timedtext
                let timedtextUrl = null;
                let rawText = null;

                if (!hasSegments) {
                  const tracks = resp?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
                  const baseUrls = tracks.map((t) => t?.baseUrl).filter(Boolean);
                  const matchesTimedtext = (url) => {
                    if (!url || !url.includes('/api/timedtext')) return false;
                    return (
                      (videoId && url.includes(`v=${videoId}`)) ||
                      baseUrls.some((b) => url.startsWith(b.split('?')[0])) ||
                      baseUrls.length === 0
                    );
                  };

                  const findPerfTimedtextUrl = (requirePot) => {
                    const entries = performance.getEntriesByType('resource') || [];
                    for (let i = entries.length - 1; i >= 0; i--) {
                      const name = entries[i]?.name || '';
                      if (!matchesTimedtext(name)) continue;
                      if (requirePot && !/[?&]pot=/.test(name)) continue;
                      return name;
                    }
                    return null;
                  };

                  if (typeof player?.toggleSubtitles === 'function') {
                    const wasOn = Boolean(player.getOption?.('captions', 'track')?.languageCode);
                    const origFetch = window.fetch;
                    const origXhrOpen = XMLHttpRequest.prototype.open;
                    const origXhrSend = XMLHttpRequest.prototype.send;
                    let resolveCapture = null;
                    const capturePromise = new Promise((r) => {
                      resolveCapture = r;
                    });

                    const recordCapture = (url, text) => {
                      if (!matchesTimedtext(url)) return;
                      const hasPot = /[?&]pot=/.test(url);
                      if (!timedtextUrl || hasPot || (!rawText && text)) {
                        timedtextUrl = url;
                        if (text) rawText = text;
                      }
                      if (rawText && resolveCapture) {
                        resolveCapture();
                        resolveCapture = null;
                      }
                    };

                    window.fetch = function (input, init) {
                      const url = typeof input === 'string' ? input : (input?.url || '');
                      const p = origFetch.apply(this, arguments);
                      if (matchesTimedtext(url)) {
                        p.then((res) => {
                          try {
                            if (res && res.ok) {
                              res.clone().text().then((txt) => recordCapture(url, txt)).catch(() => {});
                            }
                          } catch (_) {}
                        }).catch(() => {});
                      }
                      return p;
                    };

                    XMLHttpRequest.prototype.open = function (method, url) {
                      this.__frUrl = typeof url === 'string' ? url : String(url || '');
                      return origXhrOpen.apply(this, arguments);
                    };

                    XMLHttpRequest.prototype.send = function () {
                      if (matchesTimedtext(this.__frUrl)) {
                        this.addEventListener('load', function () {
                          try {
                            const url = this.responseURL || this.__frUrl;
                            const txt = typeof this.responseText === 'string' ? this.responseText : '';
                            recordCapture(url, txt);
                          } catch (_) {}
                        });
                      }
                      return origXhrSend.apply(this, arguments);
                    };

                    let toggledForCapture = false;
                    try {
                      if (!wasOn) {
                        toggledForCapture = true;
                        player.toggleSubtitles();
                      } else {
                        player.toggleSubtitles();
                        player.toggleSubtitles();
                      }
                      await Promise.race([
                        capturePromise,
                        new Promise((r) => setTimeout(r, 1200))
                      ]);
                    } finally {
                      window.fetch = origFetch;
                      XMLHttpRequest.prototype.open = origXhrOpen;
                      XMLHttpRequest.prototype.send = origXhrSend;
                      if (toggledForCapture) {
                        try {
                          player.toggleSubtitles();
                        } catch (_) {}
                      }
                    }
                  }

                  if (!timedtextUrl) {
                    timedtextUrl = findPerfTimedtextUrl(true) || findPerfTimedtextUrl(false);
                  }

                  if (timedtextUrl && !rawText) {
                    try {
                      const u = new URL(timedtextUrl);
                      u.searchParams.set('fmt', 'json3');
                      const res = await fetch(u.toString(), { credentials: 'same-origin' });
                      if (res.ok) {
                        rawText = await res.text();
                      }
                    } catch (_) {}
                  }
                }

                document.documentElement.dataset.frYtPayload = JSON.stringify({
                  videoDetails: resp?.videoDetails || null,
                  captions: resp?.captions || null,
                  transcriptJson: transcriptJson || null,
                  timedtextUrl: timedtextUrl || null,
                  rawText: rawText || null
                });
              } catch (_) {}
            }
          });
        } catch (_) {}
      }

      await chrome.scripting.executeScript({
        target: { tabId },
        files: [
          'lib/extractor.js',
          'lib/youtube-extractor.js',
          'lib/church-extractor.js',
          'lib/ec-news-extractor.js',
          'lib/global-news-extractor.js',
          'lib/microsoft-tts.js',
          'content/reader.js'
        ]
      });
    }
  } catch (err) {
    console.warn('Focus Reader no se pudo activar en esta pestaña:', err?.message || err);
  }
}

chrome.action.onClicked.addListener((tab) => {
  if (tab?.id) toggleFocusInTab(tab.id);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'focus-reader-toggle',
      title: 'Abrir en Modo Concentración',
      contexts: ['page', 'selection']
    });
    chrome.contextMenus.create({
      id: 'focus-reader-link',
      title: 'Abrir enlace en Modo Concentración',
      contexts: ['link']
    });
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'focus-reader-toggle' && tab?.id) {
    toggleFocusInTab(tab.id);
  } else if (info.menuItemId === 'focus-reader-link' && info.linkUrl) {
    chrome.tabs.create({ url: info.linkUrl, active: true }, (newTab) => {
      if (chrome.runtime.lastError || !newTab?.id) return;
      const listener = (updatedTabId, changeInfo) => {
        if (updatedTabId === newTab.id && changeInfo.status === 'complete') {
          chrome.tabs.onUpdated.removeListener(listener);
          toggleFocusInTab(newTab.id);
        }
      };
      chrome.tabs.onUpdated.addListener(listener);
    });
  }
});

function matchesAutoRunRule(urlStr, rule) {
  if (!rule || !rule.pattern) return false;
  try {
    const u = new URL(urlStr);
    const pat = rule.pattern.trim().toLowerCase();
    if (!pat) return false;
    if (rule.type === 'domain') {
      return u.hostname.toLowerCase() === pat || u.hostname.toLowerCase().endsWith(`.${pat}`);
    }
    if (rule.type === 'startsWith') {
      return urlStr.toLowerCase().startsWith(pat);
    }
    return urlStr.toLowerCase().includes(pat);
  } catch (_) {
    return false;
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' || !tab?.url || !tab.url.startsWith('http')) return;
  chrome.storage.sync.get({ autoRunRules: [] }, ({ autoRunRules }) => {
    if (!Array.isArray(autoRunRules) || autoRunRules.length === 0) return;
    if (autoRunRules.some((r) => matchesAutoRunRule(tab.url, r))) {
      toggleFocusInTab(tabId);
    }
  });
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === 'toggle-focus-mode') {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id) toggleFocusInTab(tab.id);
  }
});

function sanitizeFileName(name) {
  return String(name || 'articulo')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s-_]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80) || 'articulo';
}

function buildStandaloneHtml(article) {
  const esc = (s) => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const tagsHtml = Array.isArray(article.tags) && article.tags.length > 0
    ? `<div class="tags">${article.tags.map((t) => `<span>#${esc(t)}</span>`).join(' ')}</div>`
    : '';
  return `<!DOCTYPE html>
<html lang="${esc(article.lang || 'es')}">
<head>
  <meta charset="utf-8" />
  <title>${esc(article.title)}</title>
  <style>
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { font-family: Georgia, serif; max-width: 680px; margin: 48px auto; padding: 0 20px; color: #18181b; line-height: 1.75; font-size: 18px; background: #fcfcfa; }
    h1 { font-size: 30px; line-height: 1.25; margin-bottom: 8px; }
    .meta { color: #52525b; font-size: 13px; margin-bottom: 16px; border-bottom: 1px solid #e4e4e7; padding-bottom: 12px; }
    .tags span { display: inline-block; background: #f4f4f2; border: 1px solid #d4d4d8; border-radius: 999px; padding: 2px 10px; font-size: 12px; margin-right: 6px; }
    .tags { margin-bottom: 24px; }
    img { max-width: 100%; height: auto; border-radius: 8px; }
    mark.fr-mark { background-color: #fef08a; color: #18181b; padding: 1px 2px; border-radius: 2px; }
    mark.fr-mark[data-has-note="true"] { border-bottom: 2px solid #1d4ed8; }
    .fr-postit { display: inline-block; margin: 0 4px; padding: 1px 7px; border-radius: 5px; background-color: #fef9c3; color: #422006; border: 1px solid #fde047; font-family: sans-serif; font-size: 0.78em; }
    .fr-postit::before { content: "📌 "; }
    blockquote { border-left: 3px solid #1d4ed8; padding-left: 14px; color: #52525b; margin: 20px 0; }
  </style>
</head>
<body>
  <h1>${esc(article.title)}</h1>
  <div class="meta">${esc(article.siteName || '')}${article.byline ? ' · ' + esc(article.byline) : ''} · <a href="${esc(article.url)}">Original</a></div>
  ${tagsHtml}
  ${article.html || ''}
</body>
</html>`;
}

async function translateWithGoogle(texts, sourceLang, targetLang) {
  const results = [];
  const SEP = '\n[[FR_SEP]]\n';
  let batch = [];
  let batchLen = 0;

  const flush = async () => {
    if (batch.length === 0) return;
    const joined = batch.join(SEP);
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(sourceLang || 'auto')}&tl=${encodeURIComponent(targetLang || 'es')}&dt=t&q=${encodeURIComponent(joined)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Google Translate HTTP ${res.status}`);
    const data = await res.json();
    const translatedJoined = Array.isArray(data?.[0])
      ? data[0].map((seg) => seg?.[0] || '').join('')
      : joined;
    const parts = translatedJoined.split(/\n?\[\[FR_SEP\]\]\n?/);
    for (let i = 0; i < batch.length; i++) {
      results.push((parts[i] ?? batch[i]).trim());
    }
    batch = [];
    batchLen = 0;
  };

  for (const t of texts) {
    if (batchLen + t.length > 1400 && batch.length > 0) {
      await flush();
    }
    batch.push(t);
    batchLen += t.length + SEP.length;
  }
  await flush();
  return results;
}

async function translateWithMyMemory(texts, sourceLang, targetLang) {
  const src = sourceLang && sourceLang !== 'auto' ? sourceLang : 'en';
  const results = [];
  for (const t of texts) {
    const trimmed = t.slice(0, 480);
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(trimmed)}&langpair=${encodeURIComponent(src)}|${encodeURIComponent(targetLang || 'es')}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`MyMemory HTTP ${res.status}`);
    const data = await res.json();
    results.push(data?.responseData?.translatedText || t);
  }
  return results;
}

async function translateWithLibreTranslate(texts, sourceLang, targetLang, endpoint) {
  const baseUrl = (endpoint || 'https://libretranslate.com/translate').trim();
  const results = [];
  for (const t of texts) {
    const res = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        q: t,
        source: sourceLang || 'auto',
        target: targetLang || 'es',
        format: 'text'
      })
    });
    if (!res.ok) throw new Error(`LibreTranslate HTTP ${res.status}`);
    const data = await res.json();
    results.push(data?.translatedText || t);
  }
  return results;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.action === 'toggle-focus') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs[0]?.id) {
        toggleFocusInTab(tabs[0].id).then(() => sendResponse({ ok: true }));
      } else {
        sendResponse({ ok: false });
      }
    });
    return true;
  }

  if (msg?.action === 'save-article-file' && msg.article) {
    chrome.storage.sync.get({ autoDownloadToFolder: false }, ({ autoDownloadToFolder }) => {
      if (!autoDownloadToFolder) {
        sendResponse({ skipped: true });
        return;
      }
      const html = buildStandaloneHtml(msg.article);
      const dataUrl = 'data:text/html;charset=utf-8,' + encodeURIComponent(html);
      const filename = `Lecturas Web/${sanitizeFileName(msg.article.title)}.html`;
      chrome.downloads.download({
        url: dataUrl,
        filename,
        conflictAction: 'overwrite',
        saveAs: false
      }, (downloadId) => {
        if (chrome.runtime.lastError) {
          console.warn('Focus Reader download error:', chrome.runtime.lastError.message);
        }
        sendResponse({ ok: Boolean(downloadId), downloadId });
      });
    });
    return true;
  }

  if (msg?.action === 'translate-batch' && Array.isArray(msg.texts)) {
    (async () => {
      try {
        const { provider, texts, sourceLang, targetLang, libreUrl } = msg;
        let translations;
        if (provider === 'mymemory') {
          translations = await translateWithMyMemory(texts, sourceLang, targetLang);
        } else if (provider === 'libretranslate') {
          translations = await translateWithLibreTranslate(texts, sourceLang, targetLang, libreUrl);
        } else {
          try {
            translations = await translateWithGoogle(texts, sourceLang, targetLang);
          } catch (_) {
            translations = await translateWithMyMemory(texts, sourceLang, targetLang);
          }
        }
        sendResponse({ ok: true, translations });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Error al traducir' });
      }
    })();
    return true;
  }

  if (msg?.action === 'open-options') {
    chrome.runtime.openOptionsPage(() => {
      void chrome.runtime?.lastError;
    });
    sendResponse({ ok: true });
  }

  if (msg?.action === 'fetch-url' && typeof msg.url === 'string') {
    (async () => {
      try {
        const parsed = new URL(msg.url);
        const isAllowedHost = /(?:^|\.)churchofjesuschrist\.org$/i.test(parsed.hostname);
        if (parsed.protocol !== 'https:' || !isAllowedHost) {
          sendResponse({ ok: false, error: 'Origen no permitido' });
          return;
        }
        const res = await fetch(parsed.toString());
        if (!res.ok) {
          sendResponse({ ok: false, status: res.status });
          return;
        }
        const text = await res.text();
        sendResponse({ ok: true, text });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Fetch error' });
      }
    })();
    return true;
  }
});
