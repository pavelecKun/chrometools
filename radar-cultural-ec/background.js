import { syncFromServer, updateUrgentBadge } from './app/storage.js';

const SYNC_ALARM_NAME = 'radar_cultural_sync';
const SYNC_PERIOD_MINUTES = 240;

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((error) => console.error('Failed to set side panel behavior:', error));
  }

  chrome.alarms.create(SYNC_ALARM_NAME, {
    delayInMinutes: 1,
    periodInMinutes: SYNC_PERIOD_MINUTES,
  });

  syncFromServer({ force: false }).catch((err) => {
    console.warn('Initial sync skipped or offline:', err?.message || err);
  });
});

chrome.runtime.onStartup.addListener(() => {
  updateUrgentBadge().catch(() => {});
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SYNC_ALARM_NAME) {
    syncFromServer({ force: false }).catch((err) => {
      console.warn('Scheduled sync failed:', err?.message || err);
    });
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'sync' || areaName === 'local') {
    if (changes.radar_cultural_favorites || changes.radar_cultural_feed) {
      updateUrgentBadge().catch(() => {});
    }
  }
});
