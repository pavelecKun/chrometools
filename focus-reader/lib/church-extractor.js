/**
 * FocusReaderChurchExtractor
 * Cleanly extracts talks and study content from churchofjesuschrist.org/study/...
 * along with the official MP3 audio URL when available.
 */
(function (global) {
  'use strict';

  const NOISE_SELECTOR = 'script, style, button, [role="button"], .study-note-ref-marker, .audio-player, nav';
  const ALLOWED_TAGS = new Set(['H2', 'H3', 'H4', 'P', 'BLOCKQUOTE', 'OL', 'UL', 'LI', 'STRONG', 'EM', 'I', 'CITE', 'A', 'IMG', 'FIGURE', 'FIGCAPTION']);
  const PRESERVE_ATTR_TAGS = new Set(['P', 'H2', 'H3', 'H4', 'BLOCKQUOTE', 'LI', 'UL']);
  const DROP_CONTENT_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'CANVAS', 'VIDEO', 'AUDIO']);
  const INLINE_SCRIPTURE_RE = /\/study\/(scriptures|music|manual\/hymns|liahona|ftsoy|friend|ensign|new-era|general-conference)\//i;
  const CHURCH_HIGHLIGHT_COLORS = {
    yellow: '#fef08a',
    green: '#bbf7d0',
    blue: '#bae6fd',
    pink: '#fbcfe8',
    orange: '#fed7aa',
    purple: '#e9d5ff',
    red: '#fecaca'
  };

  const LANG_PARAM_MAP = {
    spa: 'es',
    eng: 'en',
    por: 'pt',
    fra: 'fr',
    deu: 'de',
    ita: 'it',
    jpn: 'ja',
    kor: 'ko',
    zho: 'zh',
    rus: 'ru'
  };

  function isChurchStudyPage() {
    if (typeof location === 'undefined') return false;
    return location.hostname.endsWith('churchofjesuschrist.org') && location.pathname.startsWith('/study/');
  }

  function getInnerText(el) {
    return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  function getCurrentLangCode(doc) {
    try {
      if (typeof location !== 'undefined' && location.search) {
        const paramLang = new URLSearchParams(location.search).get('lang');
        if (paramLang) {
          const norm = paramLang.trim().toLowerCase();
          if (LANG_PARAM_MAP[norm]) return LANG_PARAM_MAP[norm];
          return norm.slice(0, 2);
        }
      }
    } catch (_) {
      // Ignore URLSearchParams errors
    }
    const htmlLang = doc && doc.documentElement ? doc.documentElement.lang : '';
    if (htmlLang) {
      return htmlLang.trim().toLowerCase().split(/[-_]/)[0];
    }
    return 'es';
  }

  function resolveUrl(rawUrl) {
    if (!rawUrl) return '';
    const trimmed = String(rawUrl).trim();
    if (!trimmed || /^(javascript|data|vbscript):/i.test(trimmed)) return '';
    try {
      const base = typeof location !== 'undefined' && location.origin ? location.origin : 'https://www.churchofjesuschrist.org';
      return new URL(trimmed, base).href;
    } catch (_) {
      return trimmed;
    }
  }

  function decodeBase64Utf8(b64) {
    const binary = atob(b64);
    if (typeof TextDecoder !== 'undefined') {
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder('utf-8').decode(bytes);
    }
    return decodeURIComponent(escape(binary));
  }

  function pickBestMp3Url(urls, langCode) {
    if (!urls || urls.length === 0) return '';
    const unique = Array.from(new Set(urls.map((u) => u.replace(/\\\//g, '/'))));
    if (langCode) {
      const langRe = new RegExp(`-${langCode}\\.mp3(?:\\?|$)`, 'i');
      const matched = unique.find((u) => langRe.test(u));
      if (matched) return matched;
    }
    const esMatch = unique.find((u) => /-es\.mp3(?:\?|$)/i.test(u));
    if (esMatch) return esMatch;
    const enMatch = unique.find((u) => /-en\.mp3(?:\?|$)/i.test(u));
    if (enMatch) return enMatch;
    return unique[0] || '';
  }

  function findMp3InInitialStateText(scriptText, langCode, expectedPath) {
    if (!scriptText) return { url: '', matchesCurrentPage: false };
    const stateMatch = /window\.__INITIAL_STATE__\s*=\s*(["'])([A-Za-z0-9+/=]+)\1/.exec(scriptText);
    if (!stateMatch || !stateMatch[2]) return { url: '', matchesCurrentPage: false };

    let jsonStr = '';
    try {
      jsonStr = decodeBase64Utf8(stateMatch[2]);
    } catch (_) {
      return { url: '', matchesCurrentPage: false };
    }

    const normalizedExpected = (expectedPath || '').replace(/^\/study/, '').replace(/\/+$/, '');
    let parsed = null;
    try {
      parsed = JSON.parse(jsonStr);
    } catch (_) {
      parsed = null;
    }

    const contentStore = parsed?.reader?.contentStore;
    if (contentStore && typeof contentStore === 'object') {
      const keys = Object.keys(contentStore);
      const matchedKey = normalizedExpected
        ? keys.find((k) => k === normalizedExpected || k.endsWith(normalizedExpected))
        : keys[0];

      if (matchedKey) {
        const entry = contentStore[matchedKey];
        const metaAudio = entry?.meta?.audio;
        const directMediaUrls = [];
        if (typeof metaAudio?.mediaUrl === 'string' && metaAudio.mediaUrl) {
          directMediaUrls.push(metaAudio.mediaUrl);
        } else if (Array.isArray(metaAudio)) {
          for (const item of metaAudio) {
            if (typeof item?.mediaUrl === 'string' && item.mediaUrl) {
              directMediaUrls.push(item.mediaUrl);
            }
          }
        }
        const scopedStr = JSON.stringify(entry);
        const mp3Matches = scopedStr.match(/https?:\/\/[^"\\\s]+\.mp3(?:\?[^"\\\s]*)?/gi) || [];
        const combined = [...directMediaUrls, ...mp3Matches];
        return { url: pickBestMp3Url(combined, langCode), matchesCurrentPage: true };
      }
      return { url: '', matchesCurrentPage: false };
    }

    const matchesCurrentPage = normalizedExpected ? jsonStr.includes(normalizedExpected) : true;
    if (!matchesCurrentPage) return { url: '', matchesCurrentPage: false };
    const mp3Matches = jsonStr.match(/https?:\/\/[^"\\\s]+\.mp3(?:\?[^"\\\s]*)?/gi) || [];
    return { url: pickBestMp3Url(mp3Matches, langCode), matchesCurrentPage: true };
  }

  function extractAudioFromNextPayload(rawText, expectedPath) {
    if (!rawText) return { url: '', matchesCurrentPage: false };
    const normalizedExpected = (expectedPath || '').replace(/^\/study/, '').replace(/\/+$/, '');
    const normalizedText = rawText.replace(/\\"/g, '"').replace(/\\\//g, '/');

    if (normalizedExpected && !normalizedText.includes(normalizedExpected)) {
      return { url: '', matchesCurrentPage: false };
    }

    const audioArrayRegex = /"audio"\s*:\s*\[\s*\{[^[\]]*?"mediaUrl"\s*:\s*"(https?:\/\/[^"]+)"[^[\]]*?\}\s*\]/gi;
    let match;
    const candidates = [];
    while ((match = audioArrayRegex.exec(normalizedText)) !== null) {
      const url = match[1];
      if (url && !/\.m3u8(?:\?|$)/i.test(url)) {
        candidates.push(url);
      }
    }

    if (candidates.length > 0) {
      return { url: candidates[0], matchesCurrentPage: true };
    }

    const mp3Matches = normalizedText.match(/https?:\/\/[^"\\\s]+\.mp3(?:\?[^"\\\s]*)?/gi) || [];
    if (mp3Matches.length > 0) {
      return { url: mp3Matches[0], matchesCurrentPage: true };
    }

    return { url: '', matchesCurrentPage: true };
  }

  function extractFromDomScripts(doc, langCode, expectedPath) {
    const scripts = doc.querySelectorAll('script');
    for (let i = 0; i < scripts.length; i++) {
      const text = scripts[i].textContent || '';
      if (text.includes('__INITIAL_STATE__')) {
        const result = findMp3InInitialStateText(text, langCode, expectedPath);
        if (result.matchesCurrentPage && result.url) {
          return result;
        }
      }
      if (text.includes('__next_f') && text.includes('mediaUrl')) {
        const nextResult = extractAudioFromNextPayload(text, expectedPath);
        if (nextResult.matchesCurrentPage && nextResult.url) {
          return nextResult;
        }
      }
    }
    return { url: '', matchesCurrentPage: false };
  }

  async function fetchContentApiJson(doc) {
    const sourceDoc = doc || document;
    const langCode = getCurrentLangCode(sourceDoc);
    const expectedPath = typeof location !== 'undefined' ? location.pathname : '';
    const isBetaHost = typeof location !== 'undefined' && /^beta\./i.test(location.hostname || '');
    if (typeof fetch !== 'function' || typeof location === 'undefined' || !expectedPath.startsWith('/study/')) {
      return null;
    }
    try {
      const uri = expectedPath.replace(/^\/study/, '').replace(/\/+$/, '');
      if (!uri) return null;
      let apiLang = '';
      try {
        apiLang = new URLSearchParams(location.search || '').get('lang') || '';
      } catch (_) {}
      if (!apiLang) {
        const reverseEntry = Object.entries(LANG_PARAM_MAP).find(([, short]) => short === langCode);
        apiLang = reverseEntry ? reverseEntry[0] : 'spa';
      }
      const apiOrigin = isBetaHost ? 'https://www.churchofjesuschrist.org' : location.origin;
      const apiUrl = `${apiOrigin}/study/api/v3/language-pages/type/content?lang=${encodeURIComponent(apiLang)}&uri=${encodeURIComponent(uri)}`;
      if (!isBetaHost) {
        try {
          const apiResp = await fetch(apiUrl, { credentials: 'same-origin' });
          if (apiResp.ok) {
            return await apiResp.json();
          }
        } catch (_) {
          // Fallback to background service worker fetch
        }
      }
      if (typeof chrome !== 'undefined' && chrome?.runtime?.id && chrome?.runtime?.sendMessage) {
        const bgRes = await new Promise((resolve) => {
          chrome.runtime.sendMessage({ action: 'fetch-url', url: apiUrl }, (resp) => {
            void chrome.runtime?.lastError;
            resolve(resp);
          });
        });
        if (bgRes?.ok && typeof bgRes.text === 'string') {
          return JSON.parse(bgRes.text);
        }
      }
    } catch (_) {
      // Ignore API fallback errors
    }
    return null;
  }

  async function extractAudioUrl(doc) {
    const sourceDoc = doc || document;
    const langCode = getCurrentLangCode(sourceDoc);
    const expectedPath = typeof location !== 'undefined' ? location.pathname : '';
    let fetchedHtml = '';
    let apiJson = null;

    // Step 1: Check DOM __INITIAL_STATE__ only if contentStore matches the exact current talk path
    const domResult = extractFromDomScripts(sourceDoc, langCode, expectedPath);
    if (domResult.matchesCurrentPage && domResult.url) {
      return { audioUrl: domResult.url, fetchedHtml, apiJson };
    }

    // Step 2 (SPA navigation): fetch fresh HTML for current URL and extract its contentStore or Next.js payload audio
    if (typeof fetch === 'function' && typeof location !== 'undefined' && location.href) {
      try {
        const resp = await fetch(location.href, { credentials: 'same-origin' });
        if (resp.ok) {
          fetchedHtml = await resp.text();
          const fetchedResult = findMp3InInitialStateText(fetchedHtml, langCode, expectedPath);
          if (fetchedResult.matchesCurrentPage && fetchedResult.url) {
            return { audioUrl: fetchedResult.url, fetchedHtml, apiJson };
          }
          const nextFetchedResult = extractAudioFromNextPayload(fetchedHtml, expectedPath);
          if (nextFetchedResult.matchesCurrentPage && nextFetchedResult.url) {
            return { audioUrl: nextFetchedResult.url, fetchedHtml, apiJson };
          }
        }
      } catch (_) {
        // Ignore network/fetch errors
      }
    }

    // Step 2b (API fallback): query Church Study content API directly if HTML didn't yield an audio URL
    apiJson = await fetchContentApiJson(sourceDoc);
    if (apiJson) {
      const metaAudio = apiJson?.meta?.audio;
      const candidates = [];
      if (typeof metaAudio?.mediaUrl === 'string' && metaAudio.mediaUrl) {
        candidates.push(metaAudio.mediaUrl);
      } else if (Array.isArray(metaAudio)) {
        for (const item of metaAudio) {
          if (typeof item?.mediaUrl === 'string' && item.mediaUrl) {
            candidates.push(item.mediaUrl);
          }
        }
      }
      const apiMatches = JSON.stringify(apiJson).match(/https?:\/\/[^"\\\s]+\.mp3(?:\?[^"\\\s]*)?/gi) || [];
      const best = pickBestMp3Url([...candidates, ...apiMatches], langCode);
      if (best) return { audioUrl: best, fetchedHtml, apiJson };
    }

    // Step 3 (last resort): Look for <audio> in DOM only if nothing else worked
    const audioEl = sourceDoc.querySelector('audio[src]');
    if (audioEl) {
      const src = resolveUrl(audioEl.getAttribute('src') || audioEl.src);
      if (src && !/\.m3u8(?:\?|$)/i.test(src)) return { audioUrl: src, fetchedHtml, apiJson };
    }
    const sourceEl = sourceDoc.querySelector('audio source[src]');
    if (sourceEl) {
      const src = resolveUrl(sourceEl.getAttribute('src') || sourceEl.src);
      if (src && !/\.m3u8(?:\?|$)/i.test(src)) return { audioUrl: src, fetchedHtml, apiJson };
    }

    console.info('[FocusReader] Sin audio oficial disponible en:', {
      href: typeof location !== 'undefined' ? location.href : '',
      langCode,
      expectedPath
    });
    return { audioUrl: '', fetchedHtml, apiJson };
  }

  function extractSpeakerImage(doc, fetchedHtml = '') {
    const sourceDoc = doc || document;
    const hasByline = Boolean(sourceDoc.querySelector('.byline'));
    const selector = hasByline
      ? '.byline img, header img, .body img[src*="/imgs/"]'
      : '.byline img';
    const imgEls = sourceDoc.querySelectorAll(selector);
    for (let i = 0; i < imgEls.length; i++) {
      const rawSrc = (imgEls[i].getAttribute('src') || imgEls[i].src || '').trim();
      if (!rawSrc || /^data:image\/svg/i.test(rawSrc)) continue;
      const resolved = resolveUrl(rawSrc);
      if (resolved) return resolved;
    }

    if (!hasByline) {
      return '';
    }

    if (fetchedHtml) {
      const ogMatch = /<meta\b[^>]*\bproperty=["']og:image["'][^>]*\bcontent=["']([^"']+)["'][^>]*>/i.exec(fetchedHtml)
        || /<meta\b[^>]*\bcontent=["']([^"']+)["'][^>]*\bproperty=["']og:image["'][^>]*>/i.exec(fetchedHtml);
      if (ogMatch && ogMatch[1]) {
        const resolved = resolveUrl(ogMatch[1]);
        if (resolved) return resolved;
      }
    }

    const ogMeta = sourceDoc.querySelector('meta[property="og:image"]');
    if (ogMeta) {
      const resolved = resolveUrl(ogMeta.getAttribute('content'));
      if (resolved) return resolved;
    }

    return '';
  }

  function extractByline(doc) {
    const bylineEl = doc.querySelector('.byline');
    if (!bylineEl) return '';

    const parts = [];
    const seen = new Set();
    const pushUnique = (text) => {
      const clean = text.replace(/\s+/g, ' ').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      parts.push(clean);
    };

    const nameEls = bylineEl.querySelectorAll('.author-name');
    const roleEls = bylineEl.querySelectorAll('.author-role');
    for (let i = 0; i < nameEls.length; i++) pushUnique(getInnerText(nameEls[i]));
    for (let i = 0; i < roleEls.length; i++) pushUnique(getInnerText(roleEls[i]));

    if (parts.length > 0) {
      return parts.join(' · ');
    }

    const fallbackText = getInnerText(bylineEl);
    return fallbackText;
  }

  function extractSubtitle(doc) {
    const titleNumEl = doc.querySelector('header .title-number, .title-number');
    return getInnerText(titleNumEl);
  }

  function isChurchHighlightEl(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
    const className = typeof node.className === 'string'
      ? node.className
      : (node.getAttribute('class') || '');
    if (/highlight|hl-|annotation|marked/i.test(className)) {
      return true;
    }
    if (
      node.hasAttribute('data-annotation-id') ||
      node.hasAttribute('data-highlight') ||
      node.hasAttribute('data-color')
    ) {
      return true;
    }
    const bg = node.style && node.style.backgroundColor
      ? node.style.backgroundColor.trim().toLowerCase()
      : '';
    return Boolean(bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)');
  }

  function mapChurchHighlightColor(node) {
    const dataColor = (node.getAttribute('data-color') || '').trim().toLowerCase();
    const className = (typeof node.className === 'string'
      ? node.className
      : (node.getAttribute('class') || '')).toLowerCase();
    const inlineBg = node.style && node.style.backgroundColor
      ? node.style.backgroundColor.trim()
      : '';
    const hint = `${dataColor} ${className} ${inlineBg.toLowerCase()}`;

    for (const [name, hex] of Object.entries(CHURCH_HIGHLIGHT_COLORS)) {
      if (hint.includes(name)) {
        return hex;
      }
    }
    if (inlineBg && inlineBg.toLowerCase() !== 'transparent' && inlineBg.toLowerCase() !== 'rgba(0, 0, 0, 0)') {
      return inlineBg;
    }
    return '#fef08a';
  }

  function extractImgSrc(node) {
    let rawSrc = node.getAttribute('data-src') || node.getAttribute('data-lazy-src') || node.getAttribute('src') || '';
    if (!rawSrc) {
      const srcset = node.getAttribute('srcset') || '';
      if (srcset) {
        rawSrc = srcset.split(',')[0].trim().split(/\s+/)[0] || '';
      }
    }
    return rawSrc.trim();
  }

  function extractVideoAssetsFromHtml(rawHtml, videoMap) {
    if (!rawHtml) return;
    const normalized = rawHtml.replace(/\\u003c/g, '<').replace(/\\u003e/g, '>').replace(/\\"/g, '"').replace(/\\\//g, '/');
    const mp4Re = /https?:\/\/binary-lookup\.churchofjesuschrist\.org\/v1\/assets\/([a-z0-9]+)\/(720|1080|360)\/default\.mp4/gi;
    let m;
    while ((m = mp4Re.exec(normalized)) !== null) {
      const assetId = m[1];
      const res = m[2];
      const url = m[0];
      if (!videoMap.has(assetId)) {
        videoMap.set(assetId, { mp4Url: '', vttUrl: '', quality: 0 });
      }
      const entry = videoMap.get(assetId);
      const qualityRank = res === '720' ? 3 : (res === '1080' ? 2 : 1);
      if (qualityRank > entry.quality) {
        entry.mp4Url = url;
        entry.quality = qualityRank;
      }
    }
    const vttRe = /https?:\/\/binary-lookup\.churchofjesuschrist\.org\/v1\/assets\/([a-z0-9]+)\/default\/default\.vtt/gi;
    while ((m = vttRe.exec(normalized)) !== null) {
      const assetId = m[1];
      if (!videoMap.has(assetId)) {
        videoMap.set(assetId, { mp4Url: '', vttUrl: '', quality: 0 });
      }
      if (!videoMap.get(assetId).vttUrl) {
        videoMap.get(assetId).vttUrl = m[0];
      }
    }
  }

  function extractPdfUrl(doc, fetchedHtml = '', apiJson = null) {
    const sourceDoc = doc || document;
    const pdfLink = sourceDoc.querySelector('a[href*=".pdf" i]');
    if (pdfLink) {
      const resolved = resolveUrl(pdfLink.getAttribute('href'));
      if (resolved && /\.pdf(?:\?|$)/i.test(resolved)) return resolved;
    }

    const pdfRe = /https?:\/\/[^"\\\s<>]+\.pdf(?:\?[^"\\\s<>]*)?/i;
    const scripts = sourceDoc.querySelectorAll('script');
    for (let i = 0; i < scripts.length; i++) {
      const text = scripts[i].textContent || '';
      if (!text.includes('.pdf')) continue;
      const normalized = text.replace(/\\\//g, '/');
      const m = pdfRe.exec(normalized);
      if (m && m[0]) return m[0];
    }

    if (fetchedHtml && fetchedHtml.includes('.pdf')) {
      const normalized = fetchedHtml.replace(/\\\//g, '/');
      const m = pdfRe.exec(normalized);
      if (m && m[0]) return m[0];
    }

    if (apiJson) {
      const apiStr = JSON.stringify(apiJson).replace(/\\\//g, '/');
      const m = pdfRe.exec(apiStr);
      if (m && m[0]) return m[0];
    }

    return '';
  }

  function sanitizeNode(node, targetDoc, context = null) {
    if (!node) return null;

    if (node.nodeType === Node.TEXT_NODE) {
      return targetDoc.createTextNode(node.nodeValue || '');
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const tag = node.tagName.toUpperCase();
    if (DROP_CONTENT_TAGS.has(tag)) {
      return null;
    }

    if ((tag === 'SPAN' || tag === 'MARK') && isChurchHighlightEl(node)) {
      const mappedColor = mapChurchHighlightColor(node);
      const mark = targetDoc.createElement('mark');
      mark.className = 'fr-mark';
      mark.dataset.markId = 'lds_' + (node.getAttribute('data-annotation-id') || Math.random().toString(36).slice(2, 8));
      mark.dataset.color = mappedColor;
      mark.dataset.source = 'church';
      mark.style.backgroundColor = mappedColor;

      for (let i = 0; i < node.childNodes.length; i++) {
        const cleanChild = sanitizeNode(node.childNodes[i], targetDoc, context);
        if (cleanChild) mark.appendChild(cleanChild);
      }

      if (!getInnerText(mark)) {
        return null;
      }
      return mark;
    }

    if (tag === 'FIGURE' && ((node.classList && node.classList.contains('for-teacher')) || node.hasAttribute('data-purpose'))) {
      const aside = targetDoc.createElement('aside');
      aside.className = 'fr-study-callout';
      for (let i = 0; i < node.childNodes.length; i++) {
        const cleanChild = sanitizeNode(node.childNodes[i], targetDoc, context);
        if (cleanChild) aside.appendChild(cleanChild);
      }
      if (!getInnerText(aside)) {
        return null;
      }
      return aside;
    }

    if (tag === 'FIGURE' && node.classList && node.classList.contains('video')) {
      const fig = targetDoc.createElement('figure');
      fig.className = 'fr-video-figure';

      const posterImg = node.querySelector('.eden-video-player__poster img, img');
      const assetId = posterImg?.getAttribute('data-asset-id') || node.getAttribute('data-asset-id') || '';
      const videoInfo = (assetId && context?.videoAssets?.get(assetId)) || null;
      const mp4Url = videoInfo?.mp4Url || (assetId ? `https://binary-lookup.churchofjesuschrist.org/v1/assets/${assetId}/720/default.mp4` : '');
      const vttUrl = videoInfo?.vttUrl || '';

      let resolvedPoster = '';
      if (posterImg) {
        const rawSrc = extractImgSrc(posterImg);
        if (rawSrc && !/^data:image\/svg/i.test(rawSrc)) {
          resolvedPoster = resolveUrl(rawSrc);
        }
      }

      if (mp4Url) {
        const videoEl = targetDoc.createElement('video');
        videoEl.className = 'fr-video-player';
        videoEl.setAttribute('controls', '');
        videoEl.setAttribute('preload', 'metadata');
        videoEl.setAttribute('playsinline', '');
        if (resolvedPoster) {
          videoEl.setAttribute('poster', resolvedPoster);
        }
        const sourceEl = targetDoc.createElement('source');
        sourceEl.setAttribute('src', mp4Url);
        sourceEl.setAttribute('type', 'video/mp4');
        videoEl.appendChild(sourceEl);
        if (vttUrl) {
          const trackEl = targetDoc.createElement('track');
          trackEl.setAttribute('kind', 'subtitles');
          trackEl.setAttribute('srclang', context?.lang || 'es');
          trackEl.setAttribute('src', vttUrl);
          videoEl.appendChild(trackEl);
        }
        fig.appendChild(videoEl);
      } else if (resolvedPoster) {
        const cleanImg = targetDoc.createElement('img');
        cleanImg.setAttribute('src', resolvedPoster);
        const alt = posterImg.getAttribute('alt');
        if (alt) cleanImg.setAttribute('alt', alt);
        cleanImg.setAttribute('loading', 'lazy');
        fig.appendChild(cleanImg);
      }

      const durationEl = node.querySelector('.eden-video-player__duration-label');
      const duration = getInnerText(durationEl);
      const captionEl = node.querySelector('figcaption');
      const titleText = getInnerText(captionEl) || getInnerText(node.querySelector('.title'));

      if (duration || titleText) {
        const figcaption = targetDoc.createElement('figcaption');
        const badge = targetDoc.createElement('span');
        badge.className = 'fr-video-badge';
        badge.textContent = duration ? `Video · ${duration}` : 'Video';
        figcaption.appendChild(badge);
        if (titleText) {
          figcaption.appendChild(targetDoc.createTextNode(` ${titleText}`));
        }
        fig.appendChild(figcaption);
      }

      if (!fig.querySelector('video, img') && !getInnerText(fig)) {
        return null;
      }
      return fig;
    }

    if (tag === 'DIV' && node.classList && node.classList.contains('credit') && node.closest && node.closest('figure')) {
      const figcaption = targetDoc.createElement('figcaption');
      for (let i = 0; i < node.childNodes.length; i++) {
        const cleanChild = sanitizeNode(node.childNodes[i], targetDoc, context);
        if (cleanChild) figcaption.appendChild(cleanChild);
      }
      return getInnerText(figcaption) ? figcaption : null;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      const frag = targetDoc.createDocumentFragment();
      for (let i = 0; i < node.childNodes.length; i++) {
        const cleanChild = sanitizeNode(node.childNodes[i], targetDoc, context);
        if (cleanChild) frag.appendChild(cleanChild);
      }
      return frag;
    }

    const outTag = tag === 'I' ? 'em' : tag.toLowerCase();
    const cleanEl = targetDoc.createElement(outTag);
    if (PRESERVE_ATTR_TAGS.has(tag)) {
      const dataAid = node.getAttribute('data-aid');
      if (dataAid) {
        cleanEl.setAttribute('data-aid', dataAid);
      }
      const id = node.getAttribute('id');
      if (id) {
        cleanEl.setAttribute('id', id);
      }
    }
    if (tag === 'P' && node.classList && node.classList.contains('scripture-title')) {
      cleanEl.className = 'fr-scripture-title';
    }
    if (tag === 'UL' && node.classList && node.classList.contains('no-marker')) {
      cleanEl.className = 'fr-no-marker';
    }
    if (
      tag === 'A' &&
      (
        (node.classList && node.classList.contains('note-ref')) ||
        node.hasAttribute('data-scroll-id') ||
        /#note\d+/i.test(node.getAttribute('href') || '')
      )
    ) {
      const rawScrollId = node.getAttribute('data-scroll-id') || '';
      const rawHref = node.getAttribute('href') || '';
      let refId = rawScrollId.trim();
      if (!refId && rawHref) {
        const hashIdx = rawHref.indexOf('#');
        if (hashIdx !== -1) {
          refId = rawHref.slice(hashIdx + 1).trim();
        }
      }

      const sup = node.querySelector('sup.marker, sup');
      let marker = '';
      if (sup) {
        marker = (sup.getAttribute('data-value') || (sup.dataset && sup.dataset.value) || getInnerText(sup) || '').trim();
      }
      if (!marker) {
        marker = getInnerText(node);
      }
      if (!marker && refId) {
        const numMatch = refId.match(/\d+/);
        marker = numMatch ? numMatch[0] : refId;
      }
      marker = marker.replace(/\.$/, '').trim();

      if (!marker && !refId) {
        return null;
      }

      const btn = targetDoc.createElement('button');
      btn.type = 'button';
      btn.className = 'fr-ref-badge';
      if (refId) {
        btn.setAttribute('data-ref-id', refId);
      }
      btn.setAttribute('title', `Ver referencia ${marker}`);
      btn.textContent = marker;
      return btn;
    }

    if (tag === 'A') {
      const rawHref = node.getAttribute('href');
      const resolvedHref = resolveUrl(rawHref);
      if (resolvedHref) {
        cleanEl.setAttribute('href', resolvedHref);
        cleanEl.setAttribute('target', '_blank');
        cleanEl.setAttribute('rel', 'noopener noreferrer');
      }
    }

    if (tag === 'IMG') {
      const rawSrc = extractImgSrc(node);
      if (!rawSrc || /^data:image\/svg/i.test(rawSrc)) {
        return null;
      }
      const resolvedSrc = resolveUrl(rawSrc);
      if (!resolvedSrc) {
        return null;
      }
      const isStudyIcon = (node.classList && node.classList.contains('icon')) || (node.closest && node.closest('h2, h3, h4'));
      const finalSrc = isStudyIcon
        ? resolvedSrc.replace(/\/full\/!\d+,\//, '/full/!400,/')
        : resolvedSrc;
      cleanEl.setAttribute('src', finalSrc);
      if (isStudyIcon) {
        cleanEl.className = 'fr-study-icon';
      }
      const alt = node.getAttribute('alt');
      if (alt) {
        cleanEl.setAttribute('alt', alt);
      }
      cleanEl.setAttribute('loading', 'lazy');
      return cleanEl;
    }

    for (let i = 0; i < node.childNodes.length; i++) {
      const cleanChild = sanitizeNode(node.childNodes[i], targetDoc, context);
      if (cleanChild) cleanEl.appendChild(cleanChild);
    }

    if (tag !== 'IMG' && !getInnerText(cleanEl) && !cleanEl.querySelector('img')) {
      return null;
    }

    return cleanEl;
  }

  function slugify(text, usedIds) {
    const base = String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') || 'section';
    let slug = base;
    let i = 2;
    while (usedIds.has(slug)) {
      slug = `${base}-${i++}`;
    }
    usedIds.add(slug);
    return slug;
  }

  function buildOutlineAndIds(wrapper) {
    const usedIds = new Set();
    const outline = [];
    const headings = wrapper.querySelectorAll('h2, h3, h4');
    for (let i = 0; i < headings.length; i++) {
      const h = headings[i];
      const text = getInnerText(h);
      if (!text) continue;
      const id = h.id && !usedIds.has(h.id) ? (usedIds.add(h.id), h.id) : slugify(text, usedIds);
      h.id = id;
      outline.push({
        id,
        text,
        level: Number(h.tagName.slice(1))
      });
    }
    return outline;
  }

  function extractReferences(doc) {
    const sourceDoc = doc || document;
    const items = sourceDoc.querySelectorAll(
      'footer.notes ol > li, footer.notes ul > li, footer.inlineFootnotes ol > li, footer.inlineFootnotes ul > li, .notes ol > li, .notes ul > li, ul[class*="footnotes"] > li, ol[class*="footnotes"] > li, [data-type="notes"] li'
    );
    const references = [];
    const seenIds = new Set();

    for (let idx = 0; idx < items.length; idx++) {
      const li = items[idx];
      const rawMarker = li.getAttribute('data-marker') || li.getAttribute('data-full-marker') || String(idx + 1);
      const marker = rawMarker.replace(/\.$/, '').trim();
      const id = li.id || ('note' + (/^\d+$/.test(marker) ? marker : (idx + 1)));
      if (seenIds.has(id)) continue;
      seenIds.add(id);

      const container = sourceDoc.createElement('div');
      const paragraphs = li.querySelectorAll('p');
      if (paragraphs.length > 0) {
        for (let j = 0; j < paragraphs.length; j++) {
          container.appendChild(paragraphs[j].cloneNode(true));
        }
      } else {
        for (let j = 0; j < li.childNodes.length; j++) {
          container.appendChild(li.childNodes[j].cloneNode(true));
        }
      }

      const links = [];
      const anchors = container.querySelectorAll('a');
      for (let j = 0; j < anchors.length; j++) {
        const a = anchors[j];
        const rawHref = a.getAttribute('href');
        const href = resolveUrl(rawHref);
        if (href) {
          a.setAttribute('href', href);
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          links.push({
            label: getInnerText(a),
            href,
            isScripture: /\/study\/(scriptures|music|manual\/hymns|liahona|ftsoy|friend|ensign|new-era|general-conference)\//i.test(href)
          });
        } else {
          a.removeAttribute('href');
        }
      }

      const html = container.innerHTML.trim();
      const text = getInnerText(container);

      references.push({
        id,
        marker,
        html,
        text,
        links
      });
    }

    return references;
  }

  function extractReferencesFromApiJson(apiJson, doc) {
    const footnotes = apiJson?.content?.footnotes;
    if (!footnotes || typeof footnotes !== 'object') return [];
    const sourceDoc = doc || document;
    const references = [];
    const entries = Object.entries(footnotes);
    for (let idx = 0; idx < entries.length; idx++) {
      const [key, note] = entries[idx];
      if (!note || typeof note !== 'object') continue;
      const id = String(note.id || key || ('note' + (idx + 1)));
      const marker = String(note.marker || (idx + 1)).replace(/\.$/, '').trim();
      const container = sourceDoc.createElement('div');
      container.innerHTML = String(note.text || '');
      const links = [];
      container.querySelectorAll('a').forEach((a) => {
        const href = resolveUrl(a.getAttribute('href'));
        if (href) {
          a.setAttribute('href', href);
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
          links.push({
            label: getInnerText(a),
            href,
            isScripture: /\/study\/(scriptures|music|manual\/hymns|liahona|ftsoy|friend|ensign|new-era|general-conference)\//i.test(href)
          });
        } else {
          a.removeAttribute('href');
        }
      });
      if (links.length === 0 && Array.isArray(note.referenceUris)) {
        note.referenceUris.forEach((r) => {
          const href = resolveUrl(r?.href);
          if (href) {
            links.push({
              label: String(r?.text || '').trim(),
              href,
              isScripture: /\/study\/(scriptures|music|manual\/hymns|liahona|ftsoy|friend|ensign|new-era|general-conference)\//i.test(href)
            });
          }
        });
      }
      references.push({
        id,
        marker,
        html: container.innerHTML.trim(),
        text: getInnerText(container),
        links
      });
    }
    return references;
  }

  function extractInlineReferences(wrapper, doc) {
    if (!wrapper) return [];
    const sourceDoc = doc || document;
    const anchors = wrapper.querySelectorAll('a[href]');
    const references = [];
    const seenHrefs = new Set();

    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i];
      const href = a.getAttribute('href') || '';
      if (!href || seenHrefs.has(href)) continue;
      if (!INLINE_SCRIPTURE_RE.test(href)) continue;

      const label = getInnerText(a);
      if (!label) continue;
      seenHrefs.add(href);

      const linkClone = sourceDoc.createElement('a');
      linkClone.setAttribute('href', href);
      linkClone.setAttribute('target', '_blank');
      linkClone.setAttribute('rel', 'noopener noreferrer');
      linkClone.textContent = label;

      const idx = references.length + 1;
      references.push({
        id: `scripture-${idx}`,
        marker: String(idx),
        html: linkClone.outerHTML,
        text: label,
        links: [{
          label,
          href,
          isScripture: true
        }]
      });
    }

    return references;
  }

  async function extract(doc) {
    const sourceDoc = doc || document;
    const titleEl = sourceDoc.querySelector('h1, .title');
    const title = getInnerText(titleEl) || (sourceDoc.title || 'Discurso sin título').trim();
    const rawByline = extractByline(sourceDoc);
    const byline = rawByline || extractSubtitle(sourceDoc);
    const lang = getCurrentLangCode(sourceDoc);

    const bodyEl = sourceDoc.querySelector('.body-block')
      || sourceDoc.querySelector('.body')
      || sourceDoc.querySelector('article')
      || sourceDoc.querySelector('main');

    const { audioUrl, fetchedHtml, apiJson } = await extractAudioUrl(sourceDoc);
    const videoAssets = new Map();
    const domScripts = sourceDoc.querySelectorAll('script');
    for (let i = 0; i < domScripts.length; i++) {
      const txt = domScripts[i].textContent || '';
      if (txt.includes('binary-lookup.churchofjesuschrist.org')) {
        extractVideoAssetsFromHtml(txt, videoAssets);
      }
    }
    if (fetchedHtml) {
      extractVideoAssetsFromHtml(fetchedHtml, videoAssets);
    }
    const pdfUrl = extractPdfUrl(sourceDoc, fetchedHtml, apiJson);

    const wrapper = sourceDoc.createElement('div');
    if (bodyEl) {
      const clone = bodyEl.cloneNode(true);
      const noiseEls = clone.querySelectorAll(NOISE_SELECTOR);
      for (let i = 0; i < noiseEls.length; i++) {
        if (noiseEls[i].classList && noiseEls[i].classList.contains('note-ref')) continue;
        noiseEls[i].remove();
      }
      const sanitized = sanitizeNode(clone, sourceDoc, { videoAssets, lang });
      if (sanitized) {
        wrapper.appendChild(sanitized);
      }
    }

    const authorImage = extractSpeakerImage(sourceDoc, fetchedHtml);

    const existingImgs = new Set(
      Array.from(wrapper.querySelectorAll('img')).map((img) => img.getAttribute('src') || '')
    );
    const heroCandidates = sourceDoc.querySelectorAll('header img, .hero img, .title-block img, article > figure img');
    for (let i = 0; i < heroCandidates.length; i++) {
      const candidate = heroCandidates[i];
      if (bodyEl && bodyEl.contains(candidate)) continue;
      if (candidate.closest && candidate.closest('.byline')) continue;
      const rawSrc = extractImgSrc(candidate);
      if (!rawSrc || /^data:image\/svg/i.test(rawSrc)) continue;
      const resolved = resolveUrl(rawSrc);
      if (!resolved || resolved === authorImage || existingImgs.has(resolved)) continue;
      const w = Number(candidate.getAttribute('width')) || candidate.naturalWidth || 0;
      const h = Number(candidate.getAttribute('height')) || candidate.naturalHeight || 0;
      if ((w > 0 && w < 80) || (h > 0 && h < 80)) continue;

      const heroFigure = sourceDoc.createElement('figure');
      heroFigure.className = 'fr-hero-figure';
      const heroImg = sourceDoc.createElement('img');
      heroImg.setAttribute('src', resolved);
      const alt = candidate.getAttribute('alt');
      if (alt) heroImg.setAttribute('alt', alt);
      heroImg.setAttribute('loading', 'lazy');
      heroFigure.appendChild(heroImg);
      const parentFigure = candidate.closest ? candidate.closest('figure') : null;
      const creditEl = parentFigure ? parentFigure.querySelector('.credit, figcaption') : null;
      const creditText = getInnerText(creditEl);
      if (creditText) {
        const figcaption = sourceDoc.createElement('figcaption');
        figcaption.textContent = creditText;
        heroFigure.appendChild(figcaption);
      }
      wrapper.insertBefore(heroFigure, wrapper.firstChild);
      break;
    }

    const outline = buildOutlineAndIds(wrapper);
    let references = extractReferences(sourceDoc);
    const badgeCount = wrapper.querySelectorAll('.fr-ref-badge').length;
    if (references.length === 0 || badgeCount > references.length) {
      let refHtml = fetchedHtml || '';
      if (!refHtml && typeof fetch === 'function' && typeof location !== 'undefined') {
        try {
          const resp = await fetch(location.href, { credentials: 'same-origin' });
          if (resp && resp.ok) {
            refHtml = await resp.text();
          }
        } catch (_) {
          // Ignore network errors when fetching SSR fallback HTML
        }
      }
      if (refHtml && typeof DOMParser !== 'undefined') {
        try {
          const refDoc = new DOMParser().parseFromString(refHtml, 'text/html');
          const fetchedRefs = extractReferences(refDoc);
          if (fetchedRefs.length > references.length) {
            references = fetchedRefs;
          }
        } catch (_) {
          // Ignore DOMParser errors
        }
      }
      if (references.length === 0 || badgeCount > references.length) {
        const resolvedApiJson = apiJson || await fetchContentApiJson(sourceDoc);
        if (resolvedApiJson) {
          const apiRefs = extractReferencesFromApiJson(resolvedApiJson, sourceDoc);
          if (apiRefs.length > references.length) {
            references = apiRefs;
          }
        }
      }
    }
    if (references.length === 0) {
      references = extractInlineReferences(wrapper, sourceDoc);
    }
    const plainText = getInnerText(wrapper);
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;
    const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));

    return {
      title,
      byline,
      authorImage,
      siteName: 'La Iglesia de Jesucristo · Estudio',
      lang,
      html: wrapper.innerHTML,
      outline,
      references,
      wordCount,
      readingTimeMinutes,
      audioUrl,
      audioLabel: rawByline ? 'Audio oficial del discurso' : 'Audio oficial',
      pdfUrl,
      isChurchStudy: true,
      isSelection: false
    };
  }

  global.FocusReaderChurchExtractor = {
    isChurchStudyPage,
    extractReferences,
    extract
  };
})(window);
