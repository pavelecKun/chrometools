/**
 * SubtitleParser
 * Parses YouTube json3, YouTube timedtext XML, WebVTT, and SRT
 * into normalized cues: [{ startMs, endMs, text }]
 */
(function (global) {
  'use strict';

  function decodeHtmlEntities(str) {
    const txt = document.createElement('textarea');
    txt.innerHTML = str;
    return txt.value;
  }

  function cleanText(str) {
    return decodeHtmlEntities(str || '')
      .replace(/<[^>]+>/g, '')
      .replace(/\r?\n+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseJson3(rawJson) {
    const data = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
    const events = data?.events || [];
    const cues = [];

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev.segs || ev.tStartMs === undefined) continue;
      const text = ev.segs.map((s) => s.utf8 || '').join('').replace(/\r?\n+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!text) continue;

      const startMs = Number(ev.tStartMs) || 0;
      let endMs = startMs + (Number(ev.dDurationMs) || 2500);

      // Avoid overlap with next cue
      const next = events[i + 1];
      if (next && next.tStartMs !== undefined && next.tStartMs > startMs && next.tStartMs < endMs) {
        endMs = Number(next.tStartMs);
      }

      cues.push({ startMs, endMs, text });
    }
    return cues;
  }

  function parseYouTubeXml(xmlStr) {
    const doc = new DOMParser().parseFromString(xmlStr, 'text/xml');
    const nodes = doc.querySelectorAll('text, p');
    const cues = [];

    nodes.forEach((node) => {
      const text = cleanText(node.textContent);
      if (!text) return;

      let startMs = 0;
      let endMs = 2500;
      if (node.hasAttribute('t')) {
        startMs = Number(node.getAttribute('t')) || 0;
        const dur = Number(node.getAttribute('d')) || 2500;
        endMs = startMs + dur;
      } else {
        startMs = Math.round(( parseFloat(node.getAttribute('start') || '0') ) * 1000);
        const dur = Math.round(( parseFloat(node.getAttribute('dur') || '2.5') ) * 1000);
        endMs = startMs + dur;
      }
      cues.push({ startMs, endMs, text });
    });
    return cues;
  }

  function timeStringToMs(ts) {
    const clean = ts.trim().replace(',', '.');
    const parts = clean.split(':');
    let hours = 0;
    let mins = 0;
    let secs = 0;
    if (parts.length === 3) {
      hours = parseInt(parts[0], 10) || 0;
      mins = parseInt(parts[1], 10) || 0;
      secs = parseFloat(parts[2]) || 0;
    } else if (parts.length === 2) {
      mins = parseInt(parts[0], 10) || 0;
      secs = parseFloat(parts[1]) || 0;
    }
    return Math.round((hours * 3600 + mins * 60 + secs) * 1000);
  }

  function parseVttOrSrt(raw) {
    const blocks = raw.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/i, '').split(/\n{2,}/);
    const cues = [];

    for (const block of blocks) {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      if (lines.length === 0) continue;

      const timeLineIdx = lines.findIndex((l) => l.includes('-->'));
      if (timeLineIdx === -1) continue;

      const [startStr, endStr] = lines[timeLineIdx].split('-->').map((s) => s.trim().split(' ')[0]);
      const startMs = timeStringToMs(startStr);
      const endMs = timeStringToMs(endStr);
      const text = cleanText(lines.slice(timeLineIdx + 1).join(' '));
      if (!text) continue;

      cues.push({ startMs, endMs: Math.max(endMs, startMs + 500), text });
    }
    return cues;
  }

  function parseAuto(raw) {
    const trimmed = (raw || '').trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('{')) {
      return parseJson3(trimmed);
    }
    if (trimmed.startsWith('<')) {
      return parseYouTubeXml(trimmed);
    }
    return parseVttOrSrt(trimmed);
  }

  global.SubtitleParser = {
    parseAuto,
    parseJson3,
    parseYouTubeXml,
    parseVttOrSrt
  };
})(window);
