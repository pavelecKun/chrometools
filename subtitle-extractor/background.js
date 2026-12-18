/**
 * Background Service Worker for Subtitle Extractor
 * Inspects the active tab (MAIN world) to get YouTube captionTracks or HTML5 <track> elements,
 * fetches subtitle payloads, and seeks video timestamps.
 */

async function getTracksFromTab(tabId) {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    func: async () => {
      const url = window.location.href;
      const isYouTube = /(?:youtube\.com|youtu\.be)/i.test(window.location.hostname);

      if (isYouTube) {
        let playerResponse = null;
        const player = document.querySelector('#movie_player');
        if (player && typeof player.getPlayerResponse === 'function') {
          playerResponse = player.getPlayerResponse();
        }

        const currentVideoId = new URLSearchParams(window.location.search).get('v') ||
          (window.location.pathname.startsWith('/shorts/') ? window.location.pathname.split('/')[2] : '');

        const respVideoId = playerResponse?.videoDetails?.videoId;
        if (!playerResponse || (currentVideoId && respVideoId !== currentVideoId)) {
          // Fallback: fetch current page HTML and parse ytInitialPlayerResponse
          try {
            const html = await fetch(window.location.href, { credentials: 'include' }).then((r) => r.text());
            const match = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\});\s*(?:var\s+meta|<\/script>)/s);
            if (match && match[1]) {
              playerResponse = JSON.parse(match[1]);
            }
          } catch (_) {
            if (window.ytInitialPlayerResponse) {
              playerResponse = window.ytInitialPlayerResponse;
            }
          }
        }

        const title = playerResponse?.videoDetails?.title ||
          document.title.replace(/\s*-\s*YouTube$/, '').trim();
        const rawTracks = playerResponse?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];

        const tracks = rawTracks.map((t) => ({
          id: `${t.languageCode}_${t.kind || 'manual'}`,
          languageCode: t.languageCode,
          name: t.name?.simpleText || t.name?.runs?.[0]?.text || t.languageCode,
          isAuto: t.kind === 'asr',
          isTranslatable: Boolean(t.isTranslatable),
          baseUrl: t.baseUrl,
          source: 'youtube'
        }));

        return { ok: true, source: 'youtube', title, url, tracks };
      }

      // Generic HTML5 <video><track> fallback
      const trackEls = Array.from(document.querySelectorAll('video track[src]'));
      const tracks = trackEls.map((el, idx) => ({
        id: `html5_${idx}`,
        languageCode: el.srclang || 'und',
        name: el.label || el.srclang || `Pista ${idx + 1}`,
        isAuto: false,
        isTranslatable: false,
        baseUrl: new URL(el.getAttribute('src'), window.location.href).href,
        source: 'html5'
      }));

      return {
        ok: true,
        source: 'html5',
        title: document.title || 'Video',
        url,
        tracks
      };
    }
  });

  return result;
}

async function fetchSubtitleContent(tabId, trackUrl, source, translateLang) {
  const targetUrl = new URL(trackUrl);
  if (source === 'youtube') {
    targetUrl.searchParams.set('fmt', 'json3');
    if (translateLang) {
      targetUrl.searchParams.set('tlang', translateLang);
    }
  }

  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    args: [targetUrl.href],
    func: async (url) => {
      const resp = await fetch(url, { credentials: 'include' });
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      return await resp.text();
    }
  });

  return result;
}

async function seekVideoInTab(tabId, seconds) {
  await chrome.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    args: [seconds],
    func: (sec) => {
      const video = document.querySelector('video');
      if (video) {
        video.currentTime = sec;
        video.play().catch(() => {});
      }
    }
  });
}

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.action === 'open-side-panel') {
    const tabId = sender?.tab?.id;
    if (tabId && typeof chrome.sidePanel?.open === 'function') {
      chrome.sidePanel.setOptions({ tabId, path: 'popup/popup.html', enabled: true })
        .then(() => chrome.sidePanel.open({ tabId }))
        .then(() => sendResponse({ ok: true, mode: 'sidePanel' }))
        .catch(() => sendResponse({ ok: false, mode: 'fallback' }));
      return true;
    }
    sendResponse({ ok: false, mode: 'fallback' });
    return false;
  }

  if (msg?.action === 'get-tracks') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      try {
        const tab = tabs[0];
        if (!tab?.id) throw new Error('No hay pestaña activa.');

        if (/^https?:\/\/(www\.|m\.)?youtube\.com/i.test(tab.url || '')) {
          try {
            const ytRes = await chrome.tabs.sendMessage(tab.id, { action: 'yt-get-tracks' });
            if (ytRes) {
              sendResponse(ytRes);
              return;
            }
          } catch (_) {}
        }

        const data = await getTracksFromTab(tab.id);
        sendResponse(data);
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    });
    return true;
  }

  if (msg?.action === 'fetch-subtitles') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      try {
        const tab = tabs[0];
        if (!tab?.id) throw new Error('No hay pestaña activa.');

        if (msg.source === 'youtube' && msg.track) {
          try {
            const ytSub = await chrome.tabs.sendMessage(tab.id, {
              action: 'yt-fetch-subtitles',
              track: msg.track,
              translateLang: msg.translateLang
            });
            if (ytSub) {
              sendResponse(ytSub);
              return;
            }
          } catch (_) {}
        }

        const raw = await fetchSubtitleContent(tab.id, msg.baseUrl, msg.source, msg.translateLang);
        sendResponse({ ok: true, raw });
      } catch (err) {
        sendResponse({ ok: false, error: err.message });
      }
    });
    return true;
  }

  if (msg?.action === 'seek-video') {
    chrome.tabs.query({ active: true, currentWindow: true }, async (tabs) => {
      if (tabs[0]?.id) {
        await seekVideoInTab(tabs[0].id, msg.seconds);
      }
      sendResponse({ ok: true });
    });
    return true;
  }
});
