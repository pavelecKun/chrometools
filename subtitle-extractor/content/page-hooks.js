/**
 * page-hooks.js (runs in MAIN world at document_start)
 * - Detects active player (#movie_player for watch, #shorts-player for shorts)
 * - Intercepts fetch & XMLHttpRequest for /api/timedtext to capture valid `pot` tokens & bodies
 * - Exposes player-response and captions-reload (toggleSubtitles) via window.postMessage
 */
(function () {
  'use strict';

  const SHORTS_RE = /^\/shorts\/([\w-]+)/;

  function getPageKind() {
    if (location.pathname === '/watch') return 'watch';
    return SHORTS_RE.test(location.pathname) ? 'shorts' : null;
  }

  function getPlayer() {
    const kind = getPageKind();
    const id = kind === 'shorts' ? 'shorts-player' : 'movie_player';
    return document.getElementById(id);
  }

  function readPlayerResponse() {
    const player = getPlayer();
    const resp = player?.getPlayerResponse?.();
    if (!resp) return null;
    return {
      videoDetails: {
        videoId: resp.videoDetails?.videoId ?? null,
        title: resp.videoDetails?.title ?? null,
        author: resp.videoDetails?.author ?? null,
        lengthSeconds: resp.videoDetails?.lengthSeconds ?? null
      },
      captions: resp.captions ?? null
    };
  }

  function hasCaptionsApi(player) {
    return typeof player?.toggleSubtitles === 'function' && typeof player?.getOption === 'function';
  }

  function isCaptionsOn(player) {
    try {
      return Boolean(player.getOption('captions', 'track')?.languageCode);
    } catch (_) {
      return false;
    }
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function reloadCaptions() {
    const player = getPlayer();
    if (!hasCaptionsApi(player)) return false;
    const wasOn = isCaptionsOn(player);
    if (wasOn) player.toggleSubtitles();
    player.toggleSubtitles();
    const isOn = isCaptionsOn(player);
    await sleep(450);
    if (isCaptionsOn(player) !== wasOn) {
      player.toggleSubtitles();
    }
    return isOn;
  }

  const handlers = {
    'player-response': readPlayerResponse,
    'captions-reload': reloadCaptions
  };

  window.addEventListener('message', async (event) => {
    if (event.source !== window || event.data?.source !== 'se-content') return;
    const type = event.data.type;
    if (typeof type !== 'string' || !type.endsWith('-request')) return;
    const name = type.slice(0, -'-request'.length);
    if (!Object.prototype.hasOwnProperty.call(handlers, name)) return;

    let value = null;
    try {
      value = await handlers[name]();
    } catch (_) {
      value = null;
    }

    window.postMessage({
      source: 'se-page',
      type: name,
      requestId: event.data.requestId,
      value
    }, '*');
  });

  function isTimedtext(url) {
    return typeof url === 'string' && url.includes('/api/timedtext');
  }

  function notifyTimedtextUrl(url) {
    window.postMessage({ source: 'se-page', type: 'subtitle-url', url }, '*');
  }

  function notifyTimedtextBody(url, body) {
    window.postMessage({
      source: 'se-page',
      type: 'subtitle-body',
      url,
      body: typeof body === 'string' && body.length ? body : null
    }, '*');
  }

  // Hook fetch
  const origFetch = window.fetch;
  window.fetch = function (...args) {
    const url = args[0]?.url || args[0];
    const promise = origFetch.apply(this, args);
    if (isTimedtext(url)) {
      notifyTimedtextUrl(url);
      promise
        .then((res) => (res.ok ? res.clone().text() : null))
        .then((body) => notifyTimedtextBody(url, body))
        .catch(() => notifyTimedtextBody(url, null));
    }
    return promise;
  };

  // Hook XMLHttpRequest
  const xhrUrls = new WeakMap();
  const xhrListened = new WeakSet();

  function readXhrBody(xhr) {
    if (xhr.responseType === '' || xhr.responseType === 'text') return xhr.responseText;
    if (xhr.responseType === 'json') return JSON.stringify(xhr.response);
    if (xhr.responseType === 'arraybuffer' && xhr.response) {
      return new TextDecoder().decode(xhr.response);
    }
    return null;
  }

  function onXhrLoadEnd() {
    const url = xhrUrls.get(this);
    if (!url) return;
    let body = null;
    try {
      body = this.status === 200 ? readXhrBody(this) : null;
    } catch (_) {}
    notifyTimedtextBody(url, body);
  }

  const origOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url) {
    if (isTimedtext(url)) {
      notifyTimedtextUrl(url);
      xhrUrls.set(this, url);
      if (!xhrListened.has(this)) {
        xhrListened.add(this);
        this.addEventListener('loadend', onXhrLoadEnd);
      }
    } else {
      xhrUrls.delete(this);
    }
    return origOpen.apply(this, arguments);
  };
})();
