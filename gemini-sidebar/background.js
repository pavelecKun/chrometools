/**
 * Background Service Worker – Gemini Lateral
 * - Opens the side panel when the toolbar icon (or Alt+G) is used.
 * - Adds context-menu entries that send the selection / page to the side panel.
 */

chrome.runtime.onInstalled.addListener(async (details) => {
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'gemini-ask-selection',
      title: 'Preguntar a Gemini sobre "%s"',
      contexts: ['selection']
    });
    chrome.contextMenus.create({
      id: 'gemini-summarize-page',
      title: 'Resumir esta página con Gemini',
      contexts: ['page']
    });
  });

  if (details.reason === 'install') {
    const { apiKey } = await chrome.storage.local.get('apiKey');
    if (!apiKey) chrome.runtime.openOptionsPage();
  }
});

// Ensure behavior is set even after browser restarts.
chrome.runtime.onStartup.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;

  // Must be called synchronously within the user gesture.
  const openPromise = chrome.sidePanel.open({ tabId: tab.id });

  let pending = null;
  if (info.menuItemId === 'gemini-ask-selection' && info.selectionText) {
    pending = {
      action: 'selection',
      text: info.selectionText,
      ts: Date.now()
    };
  } else if (info.menuItemId === 'gemini-summarize-page') {
    pending = { action: 'summarize', ts: Date.now() };
  }

  if (pending) {
    await chrome.storage.session.set({ pendingRequest: pending });
  }
  try {
    await openPromise;
  } catch (e) {
    console.warn('No se pudo abrir el panel lateral:', e);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type !== 'OPEN_GEMINI_PANEL' || !sender.tab?.id) return;

  // Call synchronously to preserve user gesture from content script click.
  const openPromise = chrome.sidePanel.open({ tabId: sender.tab.id });

  (async () => {
    if (msg.action === 'summarize') {
      await chrome.storage.session.set({
        pendingRequest: { action: 'summarize', ts: Date.now() }
      });
    }
    try {
      await openPromise;
      sendResponse({ ok: true });
    } catch (e) {
      console.warn('No se pudo abrir el panel lateral desde YouTube:', e);
      sendResponse({ ok: false, error: e.message });
    }
  })();

  return true;
});
