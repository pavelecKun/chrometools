/**
 * YouTube Button Injector – Gemini Lateral
 * Adds:
 * 1) A native-looking button in the video player bar (.ytp-right-controls) to open Gemini Lateral.
 * 2) A pill button in the Watch action bar (#top-level-buttons-computed) to summarize the video.
 */
(function () {
  'use strict';

  const PLAYER_BTN_ID = 'gl-yt-player-btn';
  const WATCH_BTN_ID = 'gl-yt-watch-btn';

  // Crisp 4-point sparkle + side-bar SVG icon (inherits currentColor)
  const GEMINI_SVG = `
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true">
      <path d="M10.5 3.2C11.1 7.2 13.8 9.9 17.8 10.5C13.8 11.1 11.1 13.8 10.5 17.8C9.9 13.8 7.2 11.1 3.2 10.5C7.2 9.9 9.9 7.2 10.5 3.2Z" fill="currentColor"/>
      <rect x="19" y="4" width="2.2" height="16" rx="1.1" fill="currentColor" opacity="0.72"/>
    </svg>
  `;

  function openPanel(action) {
    chrome.runtime.sendMessage({ type: 'OPEN_GEMINI_PANEL', action });
  }

  function injectPlayerButton() {
    if (document.getElementById(PLAYER_BTN_ID)) return;
    const rightControls = document.querySelector('#movie_player .ytp-right-controls');
    if (!rightControls) return;

    const btn = document.createElement('button');
    btn.id = PLAYER_BTN_ID;
    btn.type = 'button';
    btn.className = 'ytp-button gl-yt-player-btn';
    btn.title = 'Abrir Gemini Lateral';
    btn.setAttribute('aria-label', 'Abrir Gemini Lateral');
    btn.innerHTML = GEMINI_SVG;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPanel('open');
    });

    // Insert as the first item in .ytp-right-controls (left of CC / Settings)
    rightControls.insertBefore(btn, rightControls.firstChild);
  }

  function injectWatchButton() {
    if (location.pathname !== '/watch') return;
    if (document.getElementById(WATCH_BTN_ID)) return;
    const toolbar = document.querySelector('ytd-watch-metadata #top-level-buttons-computed');
    if (!toolbar) return;

    const btn = document.createElement('button');
    btn.id = WATCH_BTN_ID;
    btn.type = 'button';
    btn.className = 'gl-yt-watch-btn';
    btn.title = 'Resumir este video con Gemini Lateral';
    btn.setAttribute('aria-label', 'Resumir este video con Gemini Lateral');
    btn.innerHTML = `${GEMINI_SVG}<span>Gemini</span>`;
    btn.addEventListener('click', () => openPanel('summarize'));

    toolbar.appendChild(btn);
  }

  function ensureButtons() {
    injectPlayerButton();
    injectWatchButton();
  }

  let timer = null;
  function scheduleEnsure() {
    clearTimeout(timer);
    timer = setTimeout(ensureButtons, 250);
  }

  ensureButtons();
  window.addEventListener('yt-navigate-finish', scheduleEnsure);

  const obs = new MutationObserver(() => {
    if (!document.getElementById(PLAYER_BTN_ID) || (location.pathname === '/watch' && !document.getElementById(WATCH_BTN_ID))) {
      scheduleEnsure();
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
})();
