document.addEventListener('DOMContentLoaded', () => {
  const videoTitleEl = document.getElementById('video-title');
  const cueCountEl = document.getElementById('cue-count');
  const trackSelect = document.getElementById('track-select');
  const translateSelect = document.getElementById('translate-select');
  const searchInput = document.getElementById('search-input');
  const transcriptBox = document.getElementById('transcript-box');
  const formatSelect = document.getElementById('format-select');
  const copyBtn = document.getElementById('copy-btn');
  const downloadBtn = document.getElementById('download-btn');
  const statusMsg = document.getElementById('status-msg');

  let currentMeta = { title: '', url: '', source: 'youtube' };
  let tracks = [];
  let cues = [];

  function setStatus(text, isOk = true) {
    statusMsg.textContent = text;
    statusMsg.className = isOk ? 'status-ok' : '';
    if (text) {
      setTimeout(() => {
        statusMsg.textContent = '';
      }, 2500);
    }
  }

  function renderCues(filterText = '') {
    const query = filterText.trim().toLowerCase();
    const filtered = query
      ? cues.filter((c) => c.text.toLowerCase().includes(query))
      : cues;

    cueCountEl.textContent = `${filtered.length} líneas`;
    transcriptBox.innerHTML = '';

    if (filtered.length === 0) {
      transcriptBox.innerHTML = '<div class="empty-state">No hay subtítulos que coincidan.</div>';
      return;
    }

    const fragment = document.createDocumentFragment();
    filtered.forEach((cue) => {
      const row = document.createElement('div');
      row.className = 'cue-item';
      row.title = 'Clic para saltar a este momento en el video';

      const timeSpan = document.createElement('span');
      timeSpan.className = 'cue-time';
      timeSpan.textContent = window.SubtitleExporters.formatShortTime(cue.startMs);

      const textSpan = document.createElement('span');
      textSpan.className = 'cue-text';
      textSpan.textContent = cue.text;

      row.appendChild(timeSpan);
      row.appendChild(textSpan);

      row.addEventListener('click', () => {
        chrome.runtime.sendMessage({
          action: 'seek-video',
          seconds: cue.startMs / 1000
        });
      });

      fragment.appendChild(row);
    });

    transcriptBox.appendChild(fragment);
  }

  function setControlsEnabled(enabled) {
    searchInput.disabled = !enabled;
    formatSelect.disabled = !enabled;
    copyBtn.disabled = !enabled;
    downloadBtn.disabled = !enabled;
  }

  async function loadSelectedTrack() {
    const track = tracks[trackSelect.selectedIndex];
    if (!track) return;

    translateSelect.disabled = !track.isTranslatable;
    const translateLang = track.isTranslatable ? translateSelect.value : '';

    transcriptBox.innerHTML = '<div class="empty-state">Descargando subtítulos...</div>';
    setControlsEnabled(false);

    chrome.runtime.sendMessage(
      {
        action: 'fetch-subtitles',
        track,
        baseUrl: track.baseUrl,
        source: track.source,
        translateLang
      },
      (resp) => {
        if (!resp?.ok) {
          transcriptBox.innerHTML = `<div class="empty-state">Error al cargar subtítulos: ${resp?.error || 'desconocido'}</div>`;
          return;
        }
        cues = window.SubtitleParser.parseAuto(resp.raw);
        if (cues.length === 0) {
          transcriptBox.innerHTML = '<div class="empty-state">Esta pista de subtítulos está vacía.</div>';
          cueCountEl.textContent = '0 líneas';
          return;
        }
        setControlsEnabled(true);
        renderCues(searchInput.value);
      }
    );
  }

  function init() {
    chrome.runtime.sendMessage({ action: 'get-tracks' }, (resp) => {
      if (!resp?.ok) {
        videoTitleEl.textContent = 'No se pudo acceder a la pestaña';
        transcriptBox.innerHTML = `<div class="empty-state">${resp?.error || 'Abre un video en YouTube o una página con video HTML5.'}</div>`;
        return;
      }

      currentMeta = {
        title: resp.title || 'Subtítulos',
        url: resp.url || '',
        source: resp.source || 'youtube'
      };
      videoTitleEl.textContent = currentMeta.title;
      tracks = resp.tracks || [];

      if (tracks.length === 0) {
        trackSelect.innerHTML = '<option>Sin subtítulos</option>';
        transcriptBox.innerHTML = '<div class="empty-state">Este video no tiene subtítulos disponibles.</div>';
        return;
      }

      trackSelect.innerHTML = '';
      tracks.forEach((t) => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = `${t.name}${t.isAuto ? ' (Auto)' : ''}`;
        trackSelect.appendChild(opt);
      });

      // Prefer Spanish manual/auto if available
      const esIndex = tracks.findIndex((t) => /^es/i.test(t.languageCode) && !t.isAuto);
      const esAutoIndex = tracks.findIndex((t) => /^es/i.test(t.languageCode));
      if (esIndex !== -1) trackSelect.selectedIndex = esIndex;
      else if (esAutoIndex !== -1) trackSelect.selectedIndex = esAutoIndex;

      trackSelect.disabled = false;
      loadSelectedTrack();
    });
  }

  trackSelect.addEventListener('change', loadSelectedTrack);
  translateSelect.addEventListener('change', loadSelectedTrack);
  searchInput.addEventListener('input', () => renderCues(searchInput.value));

  copyBtn.addEventListener('click', async () => {
    if (cues.length === 0) return;
    const track = tracks[trackSelect.selectedIndex];
    const lang = translateSelect.value || track?.languageCode || '';
    const { content } = window.SubtitleExporters.exportFormat(formatSelect.value, cues, {
      ...currentMeta,
      language: lang
    });

    try {
      await navigator.clipboard.writeText(content);
      setStatus('✓ Copiado al portapapeles');
    } catch (_) {
      setStatus('No se pudo copiar', false);
    }
  });

  downloadBtn.addEventListener('click', () => {
    if (cues.length === 0) return;
    const track = tracks[trackSelect.selectedIndex];
    const lang = translateSelect.value || track?.languageCode || 'sub';
    const { content, ext, mime } = window.SubtitleExporters.exportFormat(formatSelect.value, cues, {
      ...currentMeta,
      language: lang
    });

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

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.action === 'yt-navigated') {
      setTimeout(init, 350);
    }
  });

  init();
});
