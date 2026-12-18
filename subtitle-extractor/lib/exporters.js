/**
 * SubtitleExporters
 * Converts normalized cues [{ startMs, endMs, text }] into multiple formats:
 * srt, vtt, txt_timestamps, txt_plain, md, csv, json
 */
(function (global) {
  'use strict';

  function pad(n, width = 2) {
    return String(Math.floor(n)).padStart(width, '0');
  }

  function formatTime(ms, separator = ',') {
    const safeMs = Math.max(0, Math.round(ms));
    const hours = Math.floor(safeMs / 3600000);
    const minutes = Math.floor((safeMs % 3600000) / 60000);
    const seconds = Math.floor((safeMs % 60000) / 1000);
    const millis = safeMs % 1000;
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}${separator}${pad(millis, 3)}`;
  }

  function formatShortTime(ms) {
    const safeMs = Math.max(0, Math.round(ms));
    const hours = Math.floor(safeMs / 3600000);
    const minutes = Math.floor((safeMs % 3600000) / 60000);
    const seconds = Math.floor((safeMs % 60000) / 1000);
    if (hours > 0) {
      return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
    }
    return `${pad(minutes)}:${pad(seconds)}`;
  }

  function toSRT(cues) {
    return cues
      .map((c, idx) => {
        const start = formatTime(c.startMs, ',');
        const end = formatTime(c.endMs, ',');
        return `${idx + 1}\n${start} --> ${end}\n${c.text}`;
      })
      .join('\n\n') + '\n';
  }

  function toVTT(cues) {
    const body = cues
      .map((c) => {
        const start = formatTime(c.startMs, '.');
        const end = formatTime(c.endMs, '.');
        return `${start} --> ${end}\n${c.text}`;
      })
      .join('\n\n');
    return `WEBVTT\n\n${body}\n`;
  }

  function toTxtWithTimestamps(cues) {
    return cues
      .map((c) => `[${formatShortTime(c.startMs)}] ${c.text}`)
      .join('\n') + '\n';
  }

  function toTxtPlain(cues) {
    return cues
      .map((c) => c.text.replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .join(' ')
      .replace(/\s+([.,!?;:])/g, '$1') + '\n';
  }

  function toMarkdown(cues, meta = {}) {
    const title = meta.title || 'Transcripción de Video';
    const url = meta.url || '';
    const lang = meta.language || '';
    const header = [
      `# ${title}`,
      url ? `> Fuente: ${url}` : '',
      lang ? `> Idioma: ${lang}` : '',
      ''
    ].filter(Boolean).join('\n');

    const lines = cues.map((c) => `- **${formatShortTime(c.startMs)}** — ${c.text}`);
    return `${header}\n${lines.join('\n')}\n`;
  }

  function csvEscape(val) {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function toCSV(cues) {
    const rows = ['Index,Start,End,StartMs,EndMs,Text'];
    cues.forEach((c, idx) => {
      rows.push([
        idx + 1,
        formatTime(c.startMs, '.'),
        formatTime(c.endMs, '.'),
        c.startMs,
        c.endMs,
        csvEscape(c.text)
      ].join(','));
    });
    return rows.join('\n') + '\n';
  }

  function toJSON(cues, meta = {}) {
    return JSON.stringify({
      title: meta.title || '',
      url: meta.url || '',
      language: meta.language || '',
      count: cues.length,
      subtitles: cues.map((c, idx) => ({
        index: idx + 1,
        timestamp: formatShortTime(c.startMs),
        startMs: c.startMs,
        endMs: c.endMs,
        text: c.text
      }))
    }, null, 2) + '\n';
  }

  function exportFormat(format, cues, meta = {}) {
    switch (format) {
      case 'srt': return { content: toSRT(cues), ext: 'srt', mime: 'application/x-subrip' };
      case 'vtt': return { content: toVTT(cues), ext: 'vtt', mime: 'text/vtt' };
      case 'txt_timestamps': return { content: toTxtWithTimestamps(cues), ext: 'txt', mime: 'text/plain' };
      case 'txt_plain': return { content: toTxtPlain(cues), ext: 'txt', mime: 'text/plain' };
      case 'md': return { content: toMarkdown(cues, meta), ext: 'md', mime: 'text/markdown' };
      case 'csv': return { content: toCSV(cues), ext: 'csv', mime: 'text/csv' };
      case 'json': return { content: toJSON(cues, meta), ext: 'json', mime: 'application/json' };
      default: return { content: toSRT(cues), ext: 'srt', mime: 'text/plain' };
    }
  }

  function sanitizeFilename(name) {
    return (name || 'subtitulos')
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 80) || 'subtitulos';
  }

  global.SubtitleExporters = {
    exportFormat,
    formatShortTime,
    sanitizeFilename
  };
})(window);
