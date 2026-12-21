import { loadSettings, syncFromServer, updateUrgentBadge } from './app/storage.js';

const SYNC_ALARM_NAME = 'radar_cultural_sync';
const SYNC_PERIOD_MINUTES = 240;

async function applyOpenModeBehavior(openMode) {
  if (!chrome.sidePanel?.setPanelBehavior) return;
  const useSidePanel = openMode === 'sidepanel';
  await chrome.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: useSidePanel })
    .catch((error) => console.error('Failed to set side panel behavior:', error));
}

async function openOrFocusFullScreenTab() {
  const targetUrl = chrome.runtime.getURL('app/index.html?mode=full');
  const existing = await chrome.tabs.query({ url: targetUrl });
  if (existing.length > 0 && existing[0].id !== undefined) {
    await chrome.tabs.update(existing[0].id, { active: true });
    if (existing[0].windowId !== undefined) {
      await chrome.windows.update(existing[0].windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url: targetUrl });
}

chrome.runtime.onInstalled.addListener(async () => {
  const settings = await loadSettings();
  await applyOpenModeBehavior(settings.openMode);

  chrome.alarms.create(SYNC_ALARM_NAME, {
    delayInMinutes: 1,
    periodInMinutes: SYNC_PERIOD_MINUTES,
  });

  syncFromServer({ force: false }).catch((err) => {
    console.warn('Initial sync skipped or offline:', err?.message || err);
  });
});

chrome.runtime.onStartup.addListener(async () => {
  const settings = await loadSettings();
  await applyOpenModeBehavior(settings.openMode);
  updateUrgentBadge().catch(() => {});
});

chrome.action.onClicked.addListener(() => {
  openOrFocusFullScreenTab().catch((err) => {
    console.error('Failed to open full screen tab:', err);
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM_NAME) {
    syncFromServer({ force: false }).catch((err) => {
      console.warn('Scheduled sync failed:', err?.message || err);
    });
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.radar_cultural_settings) {
    const nextMode = changes.radar_cultural_settings.newValue?.openMode;
    applyOpenModeBehavior(nextMode).catch(() => {});
  }
  if (areaName === 'sync' || areaName === 'local') {
    if (changes.radar_cultural_favorites || changes.radar_cultural_feed) {
      updateUrgentBadge().catch(() => {});
    }
  }
});
