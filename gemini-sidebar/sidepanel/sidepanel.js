/**
 * Gemini Lateral – Side panel logic
 * Reads the active tab (text, selection, YouTube video) and chats with Gemini
 * through the Gemini API (streaming).
 */

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const DEFAULTS = {
  apiKey: '',
  model: 'gemini-flash-latest',
  maxChars: 60000,
  responseLang: 'español',
  customInstructions: ''
};

const $ = (id) => document.getElementById(id);
const els = {
  messages: $('messages'),
  empty: $('empty-state'),
  input: $('input'),
  composer: $('composer'),
  send: $('btn-send'),
  stop: $('btn-stop'),
  newChat: $('btn-new'),
  settings: $('btn-settings'),
  refresh: $('btn-refresh'),
  ctxTitle: $('ctx-title'),
  ctxMeta: $('ctx-meta'),
  ctxFavicon: $('ctx-favicon'),
  usePage: $('opt-use-page'),
  useVideo: $('opt-use-video'),
  ytWrap: $('yt-toggle-wrap'),
  banner: $('banner'),
  quick: $('quick-actions')
};

const state = {
  windowId: null,
  tab: null,
  pageContext: null,      // last extracted context for the active tab
  contextError: null,     // reason the page can't be read
  history: [],            // Gemini "contents"
  lastContextKey: null,   // context already sent in this conversation
  busy: false,
  abort: null
};

/* ----------------------------- Settings ----------------------------- */

async function getSettings() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return { ...DEFAULTS, ...stored };
}

async function refreshBanner() {
  const { apiKey } = await getSettings();
  if (!apiKey) {
    showBanner('<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span>Para empezar, agrega tu clave gratuita de Gemini API. <a href="#" id="banner-open-options">Abrir configuración</a></span>', 'warn');
    const a = document.getElementById('banner-open-options');
    if (a) a.addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
  } else {
    hideBanner();
  }
}

function showBanner(html, kind = 'warn') {
  els.banner.innerHTML = html;
  els.banner.className = 'banner' + (kind === 'error' ? ' error' : '');
  els.banner.hidden = false;
}

function hideBanner() {
  els.banner.hidden = true;
  els.banner.innerHTML = '';
}

/* -------------------------- Page extraction ------------------------- */

// Runs inside the web page (isolated world). Must be self-contained.
function extractPageInTab(maxChars) {
  const clean = (s) => String(s || '').replace(/[ \t\u00a0]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  const selection = clean(window.getSelection ? String(window.getSelection()) : '');
  const host = location.hostname;
  const isYT = /(^|\.)youtube\.com$/i.test(host) || /(^|\.)youtu\.be$/i.test(host);

  let videoId = null;
  if (isYT) {
    videoId = new URLSearchParams(location.search).get('v');
    if (!videoId && location.pathname.startsWith('/shorts/')) videoId = location.pathname.split('/')[2] || null;
    if (!videoId && /youtu\.be$/i.test(host)) videoId = location.pathname.slice(1) || null;
  }

  const metaDesc = (document.querySelector('meta[name="description"]') ||
    document.querySelector('meta[property="og:description"]'))?.content || '';

  let text = '';
  if (isYT && videoId) {
    const vTitle = document.querySelector('h1.ytd-watch-metadata, #title h1, h1.title')?.innerText || document.title;
    const channel = document.querySelector('ytd-watch-metadata ytd-channel-name a, #owner #channel-name a, ytd-channel-name a')?.innerText || '';
    const desc = document.querySelector('#description-inline-expander, ytd-text-inline-expander, #description')?.innerText || metaDesc;
    text = `Título del video: ${clean(vTitle)}\nCanal: ${clean(channel)}\n\nDescripción del video:\n${clean(desc)}`;
  } else {
    const bodyText = document.body ? document.body.innerText || '' : '';
    // 1) Well-known "article body" containers (Wikipedia, blogs, news, docs)
    const preferred = document.querySelector(
      '#mw-content-text, [itemprop="articleBody"], .entry-content, .post-content, .article-body, .article-content, .markdown-body, article'
    );
    if (preferred && (preferred.innerText || '').length > 500) {
      text = preferred.innerText;
    } else {
      // 2) Largest generic content container, else the whole body
      const candidates = Array.from(document.querySelectorAll('main, [role="main"], #content, #main, .post, .article'));
      let best = null;
      let bestLen = 0;
      for (const el of candidates) {
        const len = (el.innerText || '').length;
        if (len > bestLen) { best = el; bestLen = len; }
      }
      text = best && bestLen > bodyText.length * 0.35 ? best.innerText : bodyText;
    }
  }

  text = clean(text);
  const truncated = text.length > maxChars;
  if (truncated) text = text.slice(0, maxChars);

  return {
    url: location.href,
    title: document.title,
    metaDesc: clean(metaDesc),
    lang: document.documentElement.lang || '',
    selection: selection.slice(0, 20000),
    text,
    chars: text.length,
    truncated,
    isYouTube: Boolean(isYT && videoId),
    videoId
  };
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, windowId: state.windowId ?? chrome.windows.WINDOW_ID_CURRENT });
  return tab || null;
}

function isRestrictedUrl(url) {
  if (!url) return true;
  return /^(edge|chrome|about|devtools|chrome-extension|extension|view-source):/i.test(url) ||
    /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore|microsoftedge\.microsoft\.com\/addons)/i.test(url);
}

async function extractContext(tab) {
  const settings = await getSettings();
  if (!tab?.id) throw new Error('No hay pestaña activa.');
  if (isRestrictedUrl(tab.url)) {
    throw new Error('El navegador no permite leer esta página (páginas internas o tiendas de extensiones).');
  }
  if (/\.pdf($|\?|#)/i.test(tab.url || '')) {
    throw new Error('Los PDF abiertos en el visor del navegador no se pueden leer directamente. Copia el texto o selecciónalo.');
  }
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: extractPageInTab,
    args: [Number(settings.maxChars) || DEFAULTS.maxChars]
  });
  if (!result) throw new Error('No se pudo leer el contenido de la página.');
  result.favIconUrl = tab.favIconUrl || '';
  return result;
}

async function loadActiveTabContext() {
  const tab = await getActiveTab();
  state.tab = tab;
  state.pageContext = null;
  state.contextError = null;

  els.ctxTitle.textContent = tab?.title || 'Sin pestaña activa';
  els.ctxFavicon.src = tab?.favIconUrl || '../icons/icon16.png';
  els.ctxFavicon.onerror = () => { els.ctxFavicon.src = '../icons/icon16.png'; };
  els.ctxMeta.textContent = 'Leyendo página…';
  els.ytWrap.hidden = true;

  try {
    const ctx = await extractContext(tab);
    // Ignore stale results if the tab changed meanwhile.
    if (state.tab?.id !== tab.id) return;
    state.pageContext = ctx;
    els.ctxTitle.textContent = ctx.title || tab.title;
    let host = '';
    try { host = new URL(ctx.url).hostname.replace(/^www\./, ''); } catch (_) { /* noop */ }
    const size = ctx.chars >= 1000 ? `${Math.round(ctx.chars / 1000)}k caracteres` : `${ctx.chars} caracteres`;
    els.ctxMeta.textContent = ctx.isYouTube
      ? `${host} · Video de YouTube`
      : `${host} · ${size}${ctx.truncated ? ' (recortado)' : ''}`;
    els.ytWrap.hidden = !ctx.isYouTube;
  } catch (err) {
    if (state.tab?.id !== tab?.id) return;
    state.contextError = err.message;
    els.ctxMeta.textContent = err.message;
  }
}

let reloadTimer = null;
function scheduleContextReload() {
  clearTimeout(reloadTimer);
  reloadTimer = setTimeout(loadActiveTabContext, 350);
}

function contextKey(ctx) {
  return ctx.isYouTube ? `yt:${ctx.videoId}` : ctx.url;
}

function buildContextText(ctx, isSwitch) {
  const lines = [];
  if (isSwitch) lines.push('El usuario cambió a otra pestaña. A partir de ahora, usa este nuevo contenido como contexto principal.');
  lines.push('<pagina_activa>');
  lines.push(`Título: ${ctx.title}`);
  lines.push(`URL: ${ctx.url}`);
  if (ctx.lang) lines.push(`Idioma de la página: ${ctx.lang}`);
  if (ctx.metaDesc && !ctx.isYouTube) lines.push(`Descripción: ${ctx.metaDesc}`);
  lines.push('');
  lines.push(ctx.isYouTube ? 'Información del video:' : 'Contenido de la página:');
  lines.push(ctx.text || '(sin texto legible)');
  if (ctx.truncated) lines.push('\n[El contenido se recortó por longitud.]');
  lines.push('</pagina_activa>');
  return lines.join('\n');
}

/* ------------------------------ Gemini ------------------------------ */

function systemPrompt(settings) {
  return [
    'Eres "Gemini Lateral", un asistente integrado en la barra lateral del navegador del usuario.',
    `Responde siempre en ${settings.responseLang || 'español'}, salvo que el usuario pida otro idioma.`,
    'Cuando se te proporcione <pagina_activa> o un video de YouTube, básate principalmente en ese contenido.',
    'Si la respuesta no está en la página, dilo claramente y luego responde con tu conocimiento general indicándolo.',
    'En videos, cuando sea útil, incluye marcas de tiempo (mm:ss).',
    'Usa Markdown: títulos breves, viñetas y negritas para facilitar la lectura. Sé claro y conciso.',
    settings.customInstructions ? `Instrucciones adicionales del usuario: ${settings.customInstructions}` : ''
  ].filter(Boolean).join('\n');
}

function normalizeModel(model) {
  return String(model || DEFAULTS.model).trim().replace(/^models\//, '');
}

async function streamGemini({ settings, contents, signal, onText }) {
  const url = `${API_BASE}/models/${encodeURIComponent(normalizeModel(settings.model))}:streamGenerateContent?alt=sse`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': settings.apiKey
    },
    body: JSON.stringify({
      contents,
      systemInstruction: { parts: [{ text: systemPrompt(settings) }] }
    }),
    signal
  });

  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json())?.error?.message || ''; } catch (_) { /* noop */ }
    const err = new Error(msg || `Error HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';
  let blocked = '';

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data) continue;
      let json;
      try { json = JSON.parse(data); } catch (_) { continue; }
      if (json.error) throw new Error(json.error.message || 'Error de la API');
      if (json.promptFeedback?.blockReason) blocked = json.promptFeedback.blockReason;
      const cand = json.candidates?.[0];
      const piece = (cand?.content?.parts || [])
        .filter((p) => !p.thought && typeof p.text === 'string')
        .map((p) => p.text)
        .join('');
      if (piece) {
        full += piece;
        onText(full);
      }
      if (cand?.finishReason === 'SAFETY') blocked = 'SAFETY';
    }
  }

  if (!full && blocked) throw new Error(`La respuesta fue bloqueada por filtros de seguridad (${blocked}).`);
  return full;
}

function friendlyError(err) {
  if (err.name === 'AbortError') return 'Respuesta detenida.';
  const s = err.status;
  if (s === 400 && /api key/i.test(err.message)) return 'La clave de API no es válida. Revísala en Configuración.';
  if (s === 401 || s === 403) return 'La clave de API no es válida o no tiene permisos. Revísala en Configuración.';
  if (s === 404) return `El modelo configurado no existe o no está disponible: ${err.message}`;
  if (s === 429) return 'Se alcanzó el límite de uso de la API. Espera un momento e inténtalo de nuevo.';
  if (s === 503 || /high demand|overloaded/i.test(err.message)) {
    return 'Los servidores de Gemini tienen alta demanda temporalmente. Intenta de nuevo en unos segundos o cambia de modelo en Configuración.';
  }
  if (/Failed to fetch/i.test(err.message)) return 'No hay conexión con la API de Gemini. Revisa tu conexión a internet.';
  return err.message || 'Error desconocido.';
}

/* -------------------------------- UI -------------------------------- */

function scrollToBottom() {
  els.messages.scrollTop = els.messages.scrollHeight;
}

function addUserBubble(text, tagIcon, tagText) {
  els.empty.hidden = true;
  const div = document.createElement('div');
  div.className = 'msg user';
  div.textContent = text;
  if (tagText) {
    const t = document.createElement('span');
    t.className = 'ctx-tag';
    if (tagIcon) {
      const ico = document.createElement('i');
      ico.className = `fa-solid ${tagIcon}`;
      ico.setAttribute('aria-hidden', 'true');
      t.appendChild(ico);
    }
    t.appendChild(document.createTextNode(tagText));
    div.appendChild(t);
  }
  els.messages.appendChild(div);
  scrollToBottom();
}

function addAssistantBubble() {
  const wrap = document.createElement('div');
  wrap.className = 'msg assistant';
  const body = document.createElement('div');
  body.className = 'md typing';
  wrap.appendChild(body);
  els.messages.appendChild(wrap);
  scrollToBottom();
  return { wrap, body };
}

function addMessageActions(wrap, getText) {
  const actions = document.createElement('div');
  actions.className = 'msg-actions';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.innerHTML = '<i class="fa-solid fa-copy" aria-hidden="true"></i><span>Copiar</span>';
  copy.addEventListener('click', async () => {
    await navigator.clipboard.writeText(getText());
    copy.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i><span>Copiado</span>';
    setTimeout(() => {
      copy.innerHTML = '<i class="fa-solid fa-copy" aria-hidden="true"></i><span>Copiar</span>';
    }, 1200);
  });
  actions.appendChild(copy);
  wrap.appendChild(actions);
}

function setBusy(busy) {
  state.busy = busy;
  els.send.hidden = busy;
  els.stop.hidden = !busy;
  els.quick.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
}

function autosize() {
  els.input.style.height = 'auto';
  els.input.style.height = Math.min(els.input.scrollHeight, 160) + 'px';
}

function newConversation() {
  if (state.abort) state.abort.abort();
  state.history = [];
  state.lastContextKey = null;
  els.messages.querySelectorAll('.msg').forEach((m) => m.remove());
  els.empty.hidden = false;
  els.input.focus();
}

/* ------------------------------- Send ------------------------------- */

async function send(promptText, { selectionText = null } = {}) {
  const text = String(promptText || '').trim();
  if (!text || state.busy) return;

  const settings = await getSettings();
  if (!settings.apiKey) {
    await refreshBanner();
    return;
  }

  const parts = [];
  let tagIcon = '';
  let tagText = '';
  let hasVideo = false;

  if (selectionText) {
    const ctx = state.pageContext;
    parts.push({
      text: `Texto seleccionado por el usuario${ctx ? ` en "${ctx.title}" (${ctx.url})` : ''}:\n<seleccion>\n${selectionText}\n</seleccion>`
    });
    tagIcon = 'fa-scissors';
    tagText = 'Usando el texto seleccionado';
  } else if (els.usePage.checked) {
    if (!state.pageContext && !state.contextError) await loadActiveTabContext();
    const ctx = state.pageContext;
    if (ctx) {
      const key = contextKey(ctx);
      if (key !== state.lastContextKey) {
        parts.push({ text: buildContextText(ctx, state.lastContextKey !== null) });
        if (ctx.isYouTube && els.useVideo.checked) {
          parts.push({ fileData: { fileUri: `https://www.youtube.com/watch?v=${ctx.videoId}` } });
          hasVideo = true;
        }
        state.lastContextKey = key;
        tagIcon = ctx.isYouTube && hasVideo ? 'fa-film' : 'fa-file-lines';
        tagText = ctx.isYouTube && hasVideo ? `Video: ${ctx.title}` : `Contexto: ${ctx.title}`;
      }
      if (ctx.selection && ctx.selection.length > 3) {
        parts.push({ text: `El usuario tiene este texto seleccionado en la página (puede ser el foco de su pregunta):\n<seleccion>\n${ctx.selection}\n</seleccion>` });
      }
    } else if (state.contextError) {
      tagIcon = 'fa-triangle-exclamation';
      tagText = `Sin contexto: ${state.contextError}`;
    }
  }

  parts.push({ text });
  const userEntry = { role: 'user', parts };
  state.history.push(userEntry);
  addUserBubble(text, tagIcon, tagText);

  els.input.value = '';
  autosize();
  setBusy(true);

  const { wrap, body } = addAssistantBubble();
  let finalText = '';
  state.abort = new AbortController();

  const run = (modelOverride) => streamGemini({
    settings: modelOverride ? { ...settings, model: modelOverride } : settings,
    contents: state.history,
    signal: state.abort.signal,
    onText: (t) => {
      finalText = t;
      body.innerHTML = window.renderMarkdown(t);
      scrollToBottom();
    }
  });

  const isOverloaded = (err) =>
    err.name !== 'AbortError' &&
    (err.status === 503 || err.status === 429 || /high demand|overloaded|unavailable/i.test(err.message || ''));

  const runWithFallback = async () => {
    const primary = normalizeModel(settings.model);
    const fallbacks = ['gemini-flash-lite-latest', 'gemini-2.5-flash'].filter((m) => m !== primary);
    const candidates = [primary, ...fallbacks];
    let lastErr = null;
    for (let i = 0; i < candidates.length; i++) {
      try {
        return await run(candidates[i]);
      } catch (err) {
        lastErr = err;
        if (!isOverloaded(err) || i === candidates.length - 1 || state.abort.signal.aborted) {
          throw err;
        }
        body.innerHTML = `<p><em>Alta demanda en ${candidates[i]}; probando con ${candidates[i + 1]}...</em></p>`;
        await new Promise((r) => setTimeout(r, 1200));
      }
    }
    throw lastErr;
  };

  try {
    try {
      finalText = await runWithFallback();
    } catch (err) {
      // Retry once without the video if the API refused it (private/age-restricted video, etc.)
      if (hasVideo && err.name !== 'AbortError' && (err.status === 400 || err.status === 403 || err.status === 500)) {
        userEntry.parts = userEntry.parts.filter((p) => !p.fileData);
        body.innerHTML = '<p><em>No se pudo analizar el video directamente; usando título y descripción...</em></p>';
        finalText = await runWithFallback();
      } else {
        throw err;
      }
    }
    body.classList.remove('typing');
    if (!finalText) finalText = '_(Sin respuesta)_';
    body.innerHTML = window.renderMarkdown(finalText);
    state.history.push({ role: 'model', parts: [{ text: finalText }] });
    addMessageActions(wrap, () => finalText);
  } catch (err) {
    body.classList.remove('typing');
    const msg = friendlyError(err);
    if (err.name === 'AbortError' && finalText) {
      // Keep partial answer in history so the conversation stays consistent.
      state.history.push({ role: 'model', parts: [{ text: finalText }] });
      addMessageActions(wrap, () => finalText);
    } else {
      // Remove the failed user turn so it can be retried cleanly.
      state.history.pop();
      if (hasVideo || parts.some((p) => p.text?.startsWith('<pagina_activa>') || p.text?.startsWith('El usuario cambió'))) {
        state.lastContextKey = null;
      }
      wrap.classList.add('error');
      body.innerHTML = '';
      const ico = document.createElement('i');
      ico.className = 'fa-solid fa-triangle-exclamation';
      ico.setAttribute('aria-hidden', 'true');
      body.appendChild(ico);
      body.appendChild(document.createTextNode(' ' + msg));
    }
  } finally {
    state.abort = null;
    setBusy(false);
    scrollToBottom();
  }
}

/* --------------------------- Pending actions ------------------------ */

async function processPendingRequest() {
  const { pendingRequest } = await chrome.storage.session.get('pendingRequest');
  if (!pendingRequest) return;
  await chrome.storage.session.remove('pendingRequest');
  if (Date.now() - (pendingRequest.ts || 0) > 60000) return;

  await loadActiveTabContext();
  if (pendingRequest.action === 'selection') {
    await send('Explica este texto seleccionado y, si aplica, dame contexto adicional.', { selectionText: pendingRequest.text });
  } else if (pendingRequest.action === 'summarize') {
    await send('Resume esta página de forma clara y concisa, con un párrafo introductorio y luego viñetas con lo más importante.');
  }
}

/* ------------------------------ Events ------------------------------ */

els.composer.addEventListener('submit', (e) => {
  e.preventDefault();
  send(els.input.value);
});

els.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    send(els.input.value);
  }
});
els.input.addEventListener('input', autosize);

els.stop.addEventListener('click', () => state.abort?.abort());
els.newChat.addEventListener('click', newConversation);
els.settings.addEventListener('click', () => chrome.runtime.openOptionsPage());
els.refresh.addEventListener('click', () => {
  state.lastContextKey = null; // force re-sending fresh content
  loadActiveTabContext();
});

els.quick.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-prompt]');
  if (btn) send(btn.dataset.prompt);
});

chrome.tabs.onActivated.addListener((info) => {
  if (info.windowId === state.windowId) scheduleContextReload();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!tab.active || tab.windowId !== state.windowId) return;
  if (changeInfo.url || changeInfo.status === 'complete' || changeInfo.title) scheduleContextReload();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.apiKey) refreshBanner();
  if (area === 'session' && changes.pendingRequest?.newValue) processPendingRequest();
});

/* ------------------------------- Init ------------------------------- */

(async function init() {
  const win = await chrome.windows.getCurrent();
  state.windowId = win.id;
  await refreshBanner();
  await loadActiveTabContext();
  await processPendingRequest();
  els.input.focus();
})();
