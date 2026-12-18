document.addEventListener('DOMContentLoaded', () => {
  const themeEl = document.getElementById('theme');
  const lineFocusEl = document.getElementById('lineFocus');
  const ttsEngineEl = document.getElementById('ttsEngine');
  const toggleBtn = document.getElementById('toggle-btn');
  const optionsBtn = document.getElementById('options-btn');

  chrome.storage.sync.get(
    { theme: 'light', lineFocus: 0, ttsEngine: 'webspeech' },
    (items) => {
      themeEl.value = items.theme;
      lineFocusEl.value = String(items.lineFocus);
      ttsEngineEl.value = items.ttsEngine;
    }
  );

  themeEl.addEventListener('change', () => {
    chrome.storage.sync.set({ theme: themeEl.value });
  });

  lineFocusEl.addEventListener('change', () => {
    chrome.storage.sync.set({ lineFocus: Number(lineFocusEl.value) });
  });

  ttsEngineEl.addEventListener('change', () => {
    chrome.storage.sync.set({ ttsEngine: ttsEngineEl.value });
  });

  toggleBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'toggle-focus' }, () => {
      window.close();
    });
  });

  optionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });
});
