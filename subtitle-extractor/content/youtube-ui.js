/**
 * YouTube UI & Subtitle Extractor Content Script
 * - Injects circular button in YouTube Shorts (reel-action-bar-view-model)
 * - Injects button in YouTube Watch toolbar (#top-level-buttons-computed) & player (.ytp-right-controls)
 * - Captures timedtext URLs with valid `pot` tokens via page-hooks.js
 */
(function () {
  'use strict';

  const DRAWER_HOST_ID = 'se-yt-drawer-host';
  const SHORTS_HOST_ID = 'se-yt-shorts-host';
  const WATCH_BTN_ID = 'se-yt-watch-btn';
  const PLAYER_BTN_ID = 'se-yt-player-btn';
  const SHORTS_PATH = /^\/shorts\/([\w-]+)/;

  const CC_SVG = `
    <svg viewBox="0 0 26 22" width="24" height="20" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="1" y="1" width="24" height="20" rx="3.2" stroke="currentColor" stroke-width="2.2"/>
      <rect x="4.5" y="5.5" width="17" height="11" rx="2.2" fill="#F97316"/>
      <text x="13" y="13.8" text-anchor="middle" fill="#FFFFFF" font-family="Google Sans, Roboto, Arial, sans-serif" font-size="8.2" font-weight="800" letter-spacing="0.4">CC</text>
    </svg>
  `;

  let drawerHost = null;
  let shadow = null;
  let currentMeta = { title: '', url: '', source: 'youtube', videoId: '' };
  let tracks = [];
  let cues = [];

  // Cache of timedtext URLs (containing valid `pot` tokens) & bodies captured from page-hooks.js
  const capturedUrls = new Map(); // videoId -> URL string
  const capturedBodies = new Map(); // key -> raw string
  const pendingPageRequests = new Map();
  let reqCounter = 0;

  function getPageKind() {
    if (location.pathname === '/watch') return 'watch';
    return SHORTS_PATH.test(location.pathname) ? 'shorts' : null;
  }

  function getVideoId() {
    const kind = getPageKind();
    if (kind === 'shorts') return location.pathname.match(SHORTS_PATH)?.[1] || null;
    if (kind === 'watch') return new URLSearchParams(location.search).get('v');
    return null;
  }

  function getPlayer() {
    const kind = getPageKind();
    return document.getElementById(kind === 'shorts' ? 'shorts-player' : 'movie_player');
  }

  function subtitleKey(urlObj) {
    const p = urlObj.searchParams;
    return ['v', 'lang', 'kind', 'name', 'variant', 'tlang'].map((k) => p.get(k) ?? '').join('|');
  }

  // Listen to page-hooks.js messages
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.data?.source !== 'se-page') return;
    const { type, requestId, value, url, body } = event.data;

    if (requestId && pendingPageRequests.has(requestId)) {
      const pending = pendingPageRequests.get(requestId);
      if (pending.type === type) {
        pending.resolve(value ?? null);
      }
      return;
    }

    if (type === 'subtitle-url' && url) {
      try {
        const u = new URL(url, location.origin);
        const vid = u.searchParams.get('v');
        if (vid) {
          capturedUrls.set(vid, u.toString());
        }
      } catch (_) {}
    }

    if (type === 'subtitle-body' && url && body) {
      try {
        const u = new URL(url, location.origin);
        const fmt = u.searchParams.get('fmt') ?? '';
        if (fmt === 'json3' || fmt === '') {
          capturedBodies.set(subtitleKey(u), body);
        }
      } catch (_) {}
    }
  });

  function askPage(type, timeoutMs = 600) {
    return new Promise((resolve) => {
      const requestId = ++reqCounter;
      const timer = setTimeout(() => {
        pendingPageRequests.delete(requestId);
        resolve(null);
      }, timeoutMs);
      pendingPageRequests.set(requestId, {
        type,
        resolve: (val) => {
          clearTimeout(timer);
          pendingPageRequests.delete(requestId);
          resolve(val);
        }
      });
      window.postMessage({ source: 'se-content', type: `${type}-request`, requestId }, '*');
    });
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function ensurePotUrl(videoId) {
    if (capturedUrls.has(videoId)) return capturedUrls.get(videoId);
    await askPage('captions-reload', 1500);
    const deadline = Date.now() + 1400;
    while (Date.now() < deadline) {
      if (capturedUrls.has(videoId)) return capturedUrls.get(videoId);
      await sleep(150);
    }
    return null;
  }

  async function getTracksForCurrentPage() {
    const videoId = getVideoId();
    let pr = await askPage('player-response', 500);

    if (!pr || (videoId && pr.videoDetails?.videoId !== videoId)) {
      try {
        const html = await fetch(location.href, { credentials: 'include' }).then((r) => r.text());
        const m = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});\s*(?:var\s+meta|<\/script>)/s);
        if (m && m[1]) pr = JSON.parse(m[1]);
      } catch (_) {}
    }

    const title = pr?.videoDetails?.title || document.title.replace(/\s*-\s*YouTube$/, '').trim();
    const rawTracks = pr?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];

    const mapped = rawTracks.map((t) => ({
      id: `${t.languageCode}_${t.kind || 'manual'}`,
      languageCode: t.languageCode,
      name: t.name?.simpleText || t.name?.runs?.[0]?.text || t.languageCode,
      isAuto: t.kind === 'asr',
      isTranslatable: Boolean(t.isTranslatable),
      baseUrl: t.baseUrl,
      source: 'youtube'
    }));

    return { ok: true, source: 'youtube', videoId: videoId || pr?.videoDetails?.videoId || '', title, url: location.href, tracks: mapped };
  }

  async function fetchTrackSubtitles(track, translateLang = '') {
    const targetUrl = new URL(track.baseUrl, location.origin);
    targetUrl.searchParams.set('fmt', 'json3');
    if (translateLang) {
      targetUrl.searchParams.set('tlang', translateLang);
    }

    const vid = targetUrl.searchParams.get('v') || currentMeta.videoId;
    const key = subtitleKey(targetUrl);

    if (capturedBodies.has(key)) {
      return capturedBodies.get(key);
    }

    // Ensure we have a valid `pot` token from YouTube's own player request
    if (vid && !targetUrl.searchParams.get('pot')) {
      const potUrlStr = await ensurePotUrl(vid);
      if (potUrlStr) {
        try {
          const potUrl = new URL(potUrlStr, location.origin);
          const pot = potUrl.searchParams.get('pot');
          const potc = potUrl.searchParams.get('potc');
          if (pot) targetUrl.searchParams.set('pot', pot);
          if (potc) targetUrl.searchParams.set('potc', potc);
        } catch (_) {}
      }
    }

    // Check again if captions-reload populated the exact body
    if (capturedBodies.has(key)) {
      return capturedBodies.get(key);
    }

    const resp = await fetch(targetUrl.toString(), { credentials: 'include' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const text = await resp.text();
    if (!text) {
      // Fallback: try XML format without fmt=json3
      targetUrl.searchParams.delete('fmt');
      const xmlResp = await fetch(targetUrl.toString(), { credentials: 'include' });
      return await xmlResp.text();
    }
    return text;
  }

  // Expose bridge for popup via background.js
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg?.action === 'yt-get-tracks') {
      getTracksForCurrentPage()
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
    if (msg?.action === 'yt-fetch-subtitles') {
      fetchTrackSubtitles(msg.track, msg.translateLang)
        .then((raw) => sendResponse({ ok: true, raw }))
        .catch((err) => sendResponse({ ok: false, error: err.message }));
      return true;
    }
  });

  function ensureGoogleSans() {
    if (!document.getElementById('se-google-sans-font')) {
      const link = document.createElement('link');
      link.id = 'se-google-sans-font';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;700&display=swap';
      document.head.appendChild(link);
    }
  }

  function injectInlineStyles() {
    if (document.getElementById('se-yt-inline-styles')) return;
    const style = document.createElement('style');
    style.id = 'se-yt-inline-styles';
    style.textContent = `
      #${SHORTS_HOST_ID} {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-start;
        width: 48px;
        margin: 0 0 12px 0;
        padding: 0;
        cursor: pointer;
        user-select: none;
      }
      #${SHORTS_HOST_ID} .se-shorts-circle {
        width: 48px;
        height: 48px;
        border-radius: 50%;
        background: rgba(0, 0, 0, 0.05);
        color: #0f0f0f;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: background-color 0.15s ease, transform 0.15s ease;
      }
      #${SHORTS_HOST_ID}:hover .se-shorts-circle {
        background: rgba(0, 0, 0, 0.1);
      }
      html[dark] #${SHORTS_HOST_ID} .se-shorts-circle {
        background: rgba(255, 255, 255, 0.1);
        color: #f1f1f1;
      }
      html[dark] #${SHORTS_HOST_ID}:hover .se-shorts-circle {
        background: rgba(255, 255, 255, 0.2);
      }
      #${SHORTS_HOST_ID} .se-shorts-label {
        margin-top: 6px;
        font-size: 12px;
        font-weight: 500;
        color: #0f0f0f;
        font-family: "Roboto", "Google Sans", Arial, sans-serif;
        text-align: center;
      }
      html[dark] #${SHORTS_HOST_ID} .se-shorts-label {
        color: #f1f1f1;
      }

      #${WATCH_BTN_ID} {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        padding: 0 14px;
        margin-left: 8px;
        border-radius: 18px;
        border: none;
        background: rgba(0, 0, 0, 0.05);
        color: #0f0f0f;
        font-family: "Google Sans", "Roboto", Arial, sans-serif;
        font-size: 13.5px;
        font-weight: 500;
        cursor: pointer;
        transition: background-color 0.15s ease;
        vertical-align: middle;
      }
      html[dark] #${WATCH_BTN_ID} {
        background: rgba(255, 255, 255, 0.1);
        color: #f1f1f1;
      }
      #${WATCH_BTN_ID}:hover {
        background: rgba(0, 0, 0, 0.1);
      }
      html[dark] #${WATCH_BTN_ID}:hover {
        background: rgba(255, 255, 255, 0.2);
      }

      #${PLAYER_BTN_ID} {
        display: inline-flex !important;
        align-items: center;
        justify-content: center;
        width: 48px;
        padding: 0;
        opacity: 0.92;
      }
      #${PLAYER_BTN_ID}:hover {
        opacity: 1;
      }
    `;
    document.head.appendChild(style);
  }

  function isOnScreen(el) {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.top < window.innerHeight && r.bottom > 0;
  }

  function findShortsActionBar() {
    const player = getPlayer();
    for (let el = player?.parentElement; el && el !== document.body; el = el.parentElement) {
      const bars = [...el.querySelectorAll('reel-action-bar-view-model')];
      if (bars.length > 0) return bars.find(isOnScreen) ?? bars[0];
    }
    const fallbackBars = [...document.querySelectorAll('reel-action-bar-view-model')];
    return fallbackBars.find(isOnScreen) ?? fallbackBars[0] ?? null;
  }

  function injectShortsButton() {
    if (getPageKind() !== 'shorts') return;
    const bar = findShortsActionBar();
    if (!bar) return;

    const existing = document.getElementById(SHORTS_HOST_ID);
    const pivot = bar.querySelector(':scope > pivot-button-view-model');
    if (existing && existing.parentElement === bar && (!pivot || existing.nextElementSibling === pivot)) {
      return;
    }

    const wrap = existing || document.createElement('div');
    wrap.id = SHORTS_HOST_ID;
    wrap.title = 'Extraer y descargar subtítulos';
    if (!existing) {
      wrap.innerHTML = `
        <div class="se-shorts-circle">${CC_SVG}</div>
        <span class="se-shorts-label">Subtítulos</span>
      `;
      wrap.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDrawer();
      });
    }

    bar.insertBefore(wrap, pivot || null);
  }

  function injectWatchButtons() {
    if (getPageKind() !== 'watch') return;

    const toolbar = document.querySelector('#above-the-fold #top-level-buttons-computed, ytd-watch-metadata #top-level-buttons-computed');
    if (toolbar && !document.getElementById(WATCH_BTN_ID)) {
      const btn = document.createElement('button');
      btn.id = WATCH_BTN_ID;
      btn.type = 'button';
      btn.title = 'Extraer y exportar subtítulos';
      btn.innerHTML = `${CC_SVG}<span>Subtítulos</span>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDrawer();
      });
      toolbar.appendChild(btn);
    }

    const rightControls = document.querySelector('#movie_player .ytp-right-controls');
    if (rightControls && !document.getElementById(PLAYER_BTN_ID)) {
      const pBtn = document.createElement('button');
      pBtn.id = PLAYER_BTN_ID;
      pBtn.className = 'ytp-button';
      pBtn.type = 'button';
      pBtn.title = 'Extraer subtítulos';
      pBtn.innerHTML = CC_SVG;
      pBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleDrawer();
      });
      const targetIdx = Math.max(0, rightControls.children.length - 3);
      rightControls.insertBefore(pBtn, rightControls.children[targetIdx] || null);
    }
  }

  function injectAll() {
    injectInlineStyles();
    injectShortsButton();
    injectWatchButtons();
  }

  function closeDrawer() {
    if (drawerHost) {
      drawerHost.remove();
      drawerHost = null;
      shadow = null;
    }
  }

  function toggleDrawer() {
    chrome.runtime.sendMessage({ action: 'open-side-panel' }, (res) => {
      if (chrome.runtime.lastError || !res?.ok) {
        if (document.getElementById(DRAWER_HOST_ID)) {
          closeDrawer();
        } else {
          openDrawer();
        }
      }
    });
  }

  function openDrawer() {
    ensureGoogleSans();
    closeDrawer();

    drawerHost = document.createElement('div');
    drawerHost.id = DRAWER_HOST_ID;
    shadow = drawerHost.attachShadow({ mode: 'open' });

    const cssLink = document.createElement('link');
    cssLink.rel = 'stylesheet';
    cssLink.href = chrome.runtime.getURL('content/youtube-ui.css');
    shadow.appendChild(cssLink);

    const wrap = document.createElement('div');
    wrap.className = 'se-drawer';
    wrap.innerHTML = `
      <div class="se-header">
        <div class="se-brand">
          <span>Subtítulos</span>
          <span class="se-count" id="se-count">0 líneas</span>
        </div>
        <button class="se-close" id="se-close" title="Cerrar" aria-label="Cerrar">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
        </button>
      </div>
      <div class="se-body">
        <div class="se-title" id="se-title">Cargando video</div>
        <div class="se-controls">
          <div class="se-field">
            <label for="se-track">Pista</label>
            <select id="se-track" disabled><option>Cargando</option></select>
          </div>
          <div class="se-field">
            <label for="se-translate">Traducir a</label>
            <select id="se-translate" disabled>
              <option value="">Original</option>
              <option value="es">Español</option>
              <option value="en">English</option>
              <option value="pt">Português</option>
              <option value="fr">Français</option>
              <option value="de">Deutsch</option>
              <option value="it">Italiano</option>
            </select>
          </div>
        </div>
        <div class="se-search-wrap">
          <span class="se-search-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          </span>
          <input type="text" id="se-search" placeholder="Buscar" disabled />
        </div>
        <div class="se-list" id="se-list">
          <div class="se-empty">Obteniendo subtítulos</div>
        </div>
      </div>
      <div class="se-footer">
        <div class="se-export">
          <select id="se-format" disabled>
            <option value="srt">.SRT (SubRip)</option>
            <option value="vtt">.VTT (WebVTT)</option>
            <option value="txt_timestamps">.TXT (con tiempos)</option>
            <option value="txt_plain">.TXT (texto limpio)</option>
            <option value="md">.MD (Markdown)</option>
            <option value="csv">.CSV (Excel)</option>
            <option value="json">.JSON</option>
          </select>
          <button class="se-btn" id="se-copy" disabled>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
            <span>Copiar</span>
          </button>
          <button class="se-btn se-btn-primary" id="se-download" disabled>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg>
            <span>Descargar</span>
          </button>
        </div>
        <div class="se-status" id="se-status"></div>
      </div>
    `;

    shadow.appendChild(wrap);
    document.documentElement.appendChild(drawerHost);

    bindDrawerEvents();
    loadTracksIntoDrawer();
  }

  function bindDrawerEvents() {
    shadow.getElementById('se-close').addEventListener('click', closeDrawer);
    shadow.getElementById('se-track').addEventListener('change', loadSelectedTrackIntoDrawer);
    shadow.getElementById('se-translate').addEventListener('change', loadSelectedTrackIntoDrawer);
    shadow.getElementById('se-search').addEventListener('input', (e) => renderCues(e.target.value));

    shadow.getElementById('se-copy').addEventListener('click', async () => {
      if (cues.length === 0) return;
      const track = tracks[shadow.getElementById('se-track').selectedIndex];
      const lang = shadow.getElementById('se-translate').value || track?.languageCode || '';
      const format = shadow.getElementById('se-format').value;
      const { content } = window.SubtitleExporters.exportFormat(format, cues, { ...currentMeta, language: lang });
      try {
        await navigator.clipboard.writeText(content);
        setStatus('✓ Copiado al portapapeles');
      } catch (_) {
        setStatus('No se pudo copiar');
      }
    });

    shadow.getElementById('se-download').addEventListener('click', () => {
      if (cues.length === 0) return;
      const track = tracks[shadow.getElementById('se-track').selectedIndex];
      const lang = shadow.getElementById('se-translate').value || track?.languageCode || 'sub';
      const format = shadow.getElementById('se-format').value;
      const { content, ext, mime } = window.SubtitleExporters.exportFormat(format, cues, { ...currentMeta, language: lang });

      const filename = `${window.SubtitleExporters.sanitizeFilename(currentMeta.title)}_${lang}.${ext}`;
      const blob = new Blob([content], { type: `${mime};charset=utf-8` });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setStatus(`✓ Descargado .${ext.toUpperCase()}`);
    });
  }

  function setStatus(msg) {
    if (!shadow) return;
    const el = shadow.getElementById('se-status');
    el.textContent = msg;
    setTimeout(() => {
      if (shadow && shadow.getElementById('se-status')) {
        shadow.getElementById('se-status').textContent = '';
      }
    }, 2500);
  }

  function setControlsEnabled(enabled) {
    if (!shadow) return;
    shadow.getElementById('se-search').disabled = !enabled;
    shadow.getElementById('se-format').disabled = !enabled;
    shadow.getElementById('se-copy').disabled = !enabled;
    shadow.getElementById('se-download').disabled = !enabled;
  }

  function renderCues(filterText = '') {
    if (!shadow) return;
    const listEl = shadow.getElementById('se-list');
    const countEl = shadow.getElementById('se-count');
    const query = filterText.trim().toLowerCase();
    const filtered = query ? cues.filter((c) => c.text.toLowerCase().includes(query)) : cues;

    countEl.textContent = `${filtered.length} líneas`;
    listEl.innerHTML = '';

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="se-empty">No hay coincidencias.</div>';
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((cue) => {
      const row = document.createElement('div');
      row.className = 'se-cue';

      const timeEl = document.createElement('span');
      timeEl.className = 'se-time';
      timeEl.textContent = window.SubtitleExporters.formatShortTime(cue.startMs);

      const textEl = document.createElement('span');
      textEl.className = 'se-text';
      textEl.textContent = cue.text;

      row.appendChild(timeEl);
      row.appendChild(textEl);
      row.addEventListener('click', () => {
        const player = getPlayer();
        const video = player?.querySelector('video') || document.querySelector('video');
        if (video) {
          video.currentTime = cue.startMs / 1000;
          video.play().catch(() => {});
        }
      });
      frag.appendChild(row);
    });
    listEl.appendChild(frag);
  }

  async function loadTracksIntoDrawer() {
    if (!shadow) return;
    const titleEl = shadow.getElementById('se-title');
    const trackSelect = shadow.getElementById('se-track');
    const listEl = shadow.getElementById('se-list');

    try {
      const resp = await getTracksForCurrentPage();
      if (!shadow) return;

      currentMeta = {
        title: resp.title || 'Video',
        url: resp.url || location.href,
        source: 'youtube',
        videoId: resp.videoId || ''
      };
      titleEl.textContent = currentMeta.title;
      tracks = resp.tracks || [];

      if (tracks.length === 0) {
        trackSelect.innerHTML = '<option>Sin subtítulos</option>';
        listEl.innerHTML = '<div class="se-empty">Este video/Short no tiene subtítulos disponibles.</div>';
        return;
      }

      trackSelect.innerHTML = '';
      tracks.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = `${t.name}${t.isAuto ? ' (Auto)' : ''}`;
        trackSelect.appendChild(opt);
      });

      const esIdx = tracks.findIndex((t) => /^es/i.test(t.languageCode) && !t.isAuto);
      const esAutoIdx = tracks.findIndex((t) => /^es/i.test(t.languageCode));
      if (esIdx !== -1) trackSelect.selectedIndex = esIdx;
      else if (esAutoIdx !== -1) trackSelect.selectedIndex = esAutoIdx;

      trackSelect.disabled = false;
      await loadSelectedTrackIntoDrawer();
    } catch (err) {
      if (shadow) {
        titleEl.textContent = 'Error';
        listEl.innerHTML = `<div class="se-empty">${err.message || 'No se pudieron obtener los subtítulos.'}</div>`;
      }
    }
  }

  async function loadSelectedTrackIntoDrawer() {
    if (!shadow) return;
    const trackSelect = shadow.getElementById('se-track');
    const translateSelect = shadow.getElementById('se-translate');
    const listEl = shadow.getElementById('se-list');
    const track = tracks[trackSelect.selectedIndex];
    if (!track) return;

    translateSelect.disabled = !track.isTranslatable;
    const translateLang = track.isTranslatable ? translateSelect.value : '';

    listEl.innerHTML = '<div class="se-empty">Descargando subtítulos...</div>';
    setControlsEnabled(false);

    try {
      const raw = await fetchTrackSubtitles(track, translateLang);
      if (!shadow) return;
      cues = window.SubtitleParser.parseAuto(raw);
      if (cues.length === 0) {
        listEl.innerHTML = '<div class="se-empty">Esta pista está vacía o YouTube bloqueó la descarga.</div>';
        shadow.getElementById('se-count').textContent = '0 líneas';
        return;
      }
      setControlsEnabled(true);
      renderCues(shadow.getElementById('se-search').value);
    } catch (err) {
      if (shadow) {
        listEl.innerHTML = `<div class="se-empty">Error: ${err.message || 'desconocido'}</div>`;
      }
    }
  }

  const observer = new MutationObserver(() => {
    injectAll();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  window.addEventListener('yt-navigate-finish', () => {
    closeDrawer();
    chrome.runtime.sendMessage({ action: 'yt-navigated' }).catch(() => {});
    setTimeout(injectAll, 250);
  });

  injectAll();
})();
