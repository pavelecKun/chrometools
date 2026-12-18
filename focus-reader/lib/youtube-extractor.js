/**
 * FocusReaderYouTubeExtractor
 * Extracts YouTube watch page transcripts, metadata, and chapters into a
 * structured, readable HTML document with clickable timestamps for Focus Reader.
 */
(function (global) {
  'use strict';

  const YOUTUBE_HOSTS = new Set([
    'www.youtube.com',
    'youtube.com',
    'm.youtube.com'
  ]);

  function isYouTubeWatch() {
    if (!YOUTUBE_HOSTS.has(location.hostname)) return false;
    if (location.pathname !== '/watch') return false;
    return Boolean(new URLSearchParams(location.search).get('v'));
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function decodeHtmlEntities(str) {
    if (!str) return '';
    let decoded = String(str);
    if (typeof document !== 'undefined') {
      const textarea = document.createElement('textarea');
      textarea.innerHTML = decoded;
      decoded = textarea.value;
    } else {
      decoded = decoded
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
        .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }
    return decoded;
  }

  function formatTime(totalSeconds) {
    const sec = Math.max(0, Math.floor(totalSeconds));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const ss = String(s).padStart(2, '0');
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${ss}`;
    }
    return `${m}:${ss}`;
  }

  function extractJsonObjectAfter(text, markerRegex) {
    if (!text) return null;
    let searchFrom = 0;
    while (searchFrom < text.length) {
      const slice = text.slice(searchFrom);
      const match = markerRegex.exec(slice);
      if (!match) return null;

      const braceStart = searchFrom + match.index + match[0].lastIndexOf('{');
      let depth = 0;
      let inString = false;
      let quoteChar = '';
      let escaped = false;
      let parsed = null;

      for (let i = braceStart; i < text.length; i++) {
        const ch = text[i];
        if (inString) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === quoteChar) {
            inString = false;
          }
          continue;
        }

        if (ch === '"' || ch === "'") {
          inString = true;
          quoteChar = ch;
        } else if (ch === '{') {
          depth++;
        } else if (ch === '}') {
          depth--;
          if (depth === 0) {
            const jsonText = text.slice(braceStart, i + 1);
            try {
              parsed = JSON.parse(jsonText);
              return parsed;
            } catch (_) {
              break;
            }
          }
        }
      }

      searchFrom = braceStart + 1;
    }
    return null;
  }

  async function getPlayerResponse(doc, videoId) {
    const marker = /\bytInitialPlayerResponse\s*=\s*\{/;
    const scripts = doc ? doc.querySelectorAll('script') : [];

    for (let i = 0; i < scripts.length; i++) {
      const content = scripts[i].textContent || '';
      if (!content.includes('ytInitialPlayerResponse')) continue;
      const candidate = extractJsonObjectAfter(content, marker);
      if (candidate && candidate.videoDetails && candidate.videoDetails.videoId === videoId) {
        return candidate;
      }
    }

    try {
      const res = await fetch(window.location.href, { credentials: 'same-origin' });
      if (!res.ok) return null;
      const html = await res.text();
      const fetched = extractJsonObjectAfter(html, marker);
      if (fetched && (!fetched.videoDetails || !fetched.videoDetails.videoId || fetched.videoDetails.videoId === videoId)) {
        return fetched;
      }
    } catch (_) {
      return null;
    }

    return null;
  }

  function pickBestTrack(captionTracks) {
    if (!Array.isArray(captionTracks) || captionTracks.length === 0) return null;

    const navLang = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').toLowerCase();
    const navBase = navLang.split('-')[0];

    let bestTrack = captionTracks[0];
    let bestScore = -1;

    for (let i = 0; i < captionTracks.length; i++) {
      const track = captionTracks[i];
      const lang = (track.languageCode || '').toLowerCase();
      const base = lang.split('-')[0];

      let score = 0;
      if (track.kind !== 'asr') {
        score += 100;
      }
      if (lang && lang === navLang) {
        score += 40;
      } else if (base && base === navBase) {
        score += 30;
      } else if (base === 'es') {
        score += 20;
      } else if (base === 'en') {
        score += 10;
      }

      if (score > bestScore) {
        bestScore = score;
        bestTrack = track;
      }
    }

    return bestTrack;
  }

  function cleanCueText(raw) {
    if (!raw) return '';
    return decodeHtmlEntities(raw)
      .replace(/<[^>]*>/g, ' ')
      .replace(/\[(?:m[uú]sica|music|aplausos|applause)\]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseJson3Cues(data) {
    if (!data || !Array.isArray(data.events)) return [];
    const cues = [];
    for (let i = 0; i < data.events.length; i++) {
      const ev = data.events[i];
      if (!Array.isArray(ev.segs) || ev.segs.length === 0) continue;
      const rawText = ev.segs.map((s) => s.utf8 || '').join('');
      const text = cleanCueText(rawText);
      if (!text) continue;
      cues.push({
        startMs: Number(ev.tStartMs) || 0,
        durMs: Number(ev.dDurationMs) || 0,
        text
      });
    }
    return cues;
  }

  function parseXmlCues(rawXml) {
    if (!rawXml || typeof DOMParser === 'undefined') return [];
    const xmlDoc = new DOMParser().parseFromString(rawXml, 'text/xml');
    const nodes = xmlDoc.querySelectorAll('text');
    const cues = [];
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const text = cleanCueText(node.textContent || '');
      if (!text) continue;
      const startSec = parseFloat(node.getAttribute('start')) || 0;
      const durSec = parseFloat(node.getAttribute('dur')) || 0;
      cues.push({
        startMs: Math.round(startSec * 1000),
        durMs: Math.round(durSec * 1000),
        text
      });
    }
    return cues;
  }

  function parseRawCues(raw) {
    if (!raw) return [];
    try {
      const json = JSON.parse(raw);
      const cues = parseJson3Cues(json);
      if (cues.length > 0) return cues;
    } catch (_) {
      // Fallback to XML timedtext parsing below
    }

    return parseXmlCues(raw);
  }

  async function fetchCuesFromUrl(rawUrl) {
    if (!rawUrl) return [];

    let url = rawUrl;
    try {
      const parsedUrl = new URL(rawUrl, window.location.origin);
      parsedUrl.searchParams.set('fmt', 'json3');
      url = parsedUrl.toString();
    } catch (_) {
      url += (url.includes('?') ? '&' : '?') + 'fmt=json3';
    }

    try {
      const res = await fetch(url, { credentials: 'same-origin' });
      if (!res.ok) return [];
      const raw = await res.text();
      return parseRawCues(raw);
    } catch (_) {
      return [];
    }
  }

  async function fetchCues(track) {
    if (!track || !track.baseUrl) return [];
    return fetchCuesFromUrl(track.baseUrl);
  }

  function parseTranscriptJson(transcriptJson) {
    const cues = [];
    const chapters = [];
    const seenChapterSeconds = new Set();

    if (!transcriptJson || typeof transcriptJson !== 'object') {
      return { cues, chapters };
    }

    function extractSnippetText(snippet) {
      if (!snippet || typeof snippet !== 'object') return '';
      if (Array.isArray(snippet.runs)) {
        return snippet.runs.map((x) => (x && x.text) || '').join('');
      }
      return snippet.simpleText || '';
    }

    function processSegmentItem(item) {
      if (!item || typeof item !== 'object') return;

      if (item.transcriptSectionHeaderRenderer) {
        const r = item.transcriptSectionHeaderRenderer;
        const startMs = Number(r.startMs);
        const sec = Math.max(0, Math.floor((Number.isFinite(startMs) ? startMs : 0) / 1000));
        const rawTitle = r.snippet?.simpleText || extractSnippetText(r.snippet);
        const title = decodeHtmlEntities(rawTitle).replace(/\s+/g, ' ').trim();
        if (title && !seenChapterSeconds.has(sec)) {
          seenChapterSeconds.add(sec);
          chapters.push({ sec, title });
        }
      }

      if (item.transcriptSegmentRenderer) {
        const r = item.transcriptSegmentRenderer;
        const startMs = Number(r.startMs) || 0;
        const endMs = Number(r.endMs) || (startMs + 2500);
        const durMs = Math.max(0, endMs - startMs);
        const rawText = r.snippet?.runs?.map((x) => (x && x.text) || '').join('') || r.snippet?.simpleText || '';
        const text = cleanCueText(rawText);
        if (text) {
          cues.push({ startMs, durMs, text });
        }
      }
    }

    function walk(node) {
      if (!node || typeof node !== 'object') return;

      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          walk(node[i]);
        }
        return;
      }

      if (Array.isArray(node.initialSegments)) {
        for (let i = 0; i < node.initialSegments.length; i++) {
          processSegmentItem(node.initialSegments[i]);
        }
      }

      const keys = Object.keys(node);
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i];
        if (key === 'initialSegments') continue;
        walk(node[key]);
      }
    }

    walk(transcriptJson);
    chapters.sort((a, b) => a.sec - b.sec);
    return { cues, chapters };
  }

  function parseChapters(shortDescription) {
    if (!shortDescription) return [];
    const lines = String(shortDescription).split(/\r?\n/);
    const lineRe = /^\s*(?:[-*•]\s*)?[\[\(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\]\)]?\s*(?:[-–—:|]\s*)?(.+?)\s*$/;
    const chapters = [];
    const seenSeconds = new Set();

    for (let i = 0; i < lines.length; i++) {
      const match = lineRe.exec(lines[i]);
      if (!match) continue;

      const tsParts = match[1].split(':').map(Number);
      let sec = 0;
      if (tsParts.length === 3) {
        if (tsParts[1] >= 60 || tsParts[2] >= 60) continue;
        sec = tsParts[0] * 3600 + tsParts[1] * 60 + tsParts[2];
      } else if (tsParts.length === 2) {
        if (tsParts[1] >= 60) continue;
        sec = tsParts[0] * 60 + tsParts[1];
      } else {
        continue;
      }

      const title = match[2].replace(/^[\s\-–—:|]+/, '').trim();
      if (!title || seenSeconds.has(sec)) continue;
      seenSeconds.add(sec);
      chapters.push({ sec, title });
    }

    chapters.sort((a, b) => a.sec - b.sec);
    return chapters;
  }

  function buildDocument(videoId, cues, chapters) {
    const parts = [];
    const outline = [];
    const plainChunks = [];

    let buf = '';
    let paraStartMs = null;
    let prevEndMs = null;
    let nextChIdx = 0;

    function flushParagraph() {
      if (!buf) return;
      const sec = Math.max(0, Math.floor((paraStartMs || 0) / 1000));
      const href = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&t=${sec}s`;
      parts.push(
        `<p><a class="fr-yt-ts" href="${href}" data-yt-sec="${sec}">${formatTime(sec)}</a> ${escapeHtml(buf)}</p>`
      );
      plainChunks.push(buf);
      buf = '';
      paraStartMs = null;
    }

    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      const cueSec = Math.floor(cue.startMs / 1000);

      while (nextChIdx < chapters.length && cueSec >= chapters[nextChIdx].sec) {
        flushParagraph();
        const ch = chapters[nextChIdx];
        const chId = `yt-ch-${nextChIdx}`;
        parts.push(`<h2 id="${chId}">${escapeHtml(ch.title)}</h2>`);
        outline.push({ id: chId, text: ch.title, level: 2 });
        plainChunks.push(ch.title);
        nextChIdx++;
      }

      if (buf && prevEndMs !== null && (cue.startMs - prevEndMs) > 1400) {
        flushParagraph();
      }

      if (!buf) {
        paraStartMs = cue.startMs;
        buf = cue.text;
      } else {
        buf += ` ${cue.text}`;
      }

      prevEndMs = cue.startMs + (cue.durMs || 0);

      if (buf.length >= 420 || (buf.length >= 220 && /[.!?]$/.test(buf))) {
        flushParagraph();
      }
    }

    flushParagraph();

    const plainText = plainChunks.join(' ').replace(/\s+/g, ' ').trim();
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;

    return {
      html: parts.join('\n'),
      outline,
      wordCount,
      readingTimeMinutes: Math.max(1, Math.round(wordCount / 200))
    };
  }

  async function extract(doc) {
    if (!isYouTubeWatch()) return null;

    const targetDoc = doc || document;
    const videoId = new URLSearchParams(location.search).get('v');
    if (!videoId) return null;

    let payload = null;
    try {
      const payloadRaw = targetDoc?.documentElement?.dataset?.frYtPayload;
      if (targetDoc?.documentElement?.dataset) {
        delete targetDoc.documentElement.dataset.frYtPayload;
      }
      if (payloadRaw) {
        payload = JSON.parse(payloadRaw);
      }
    } catch (_) {
      payload = null;
    }

    let playerResponse = null;
    if (payload && (payload.videoDetails || payload.captions)) {
      playerResponse = {
        videoDetails: payload.videoDetails || {},
        captions: payload.captions || null
      };
    }

    if (!playerResponse || (!playerResponse.captions && !payload?.transcriptJson && !payload?.rawText && !payload?.timedtextUrl)) {
      const fallbackResp = await getPlayerResponse(targetDoc, videoId);
      if (fallbackResp) {
        playerResponse = playerResponse
          ? {
              videoDetails: playerResponse.videoDetails && Object.keys(playerResponse.videoDetails).length > 0
                ? playerResponse.videoDetails
                : (fallbackResp.videoDetails || {}),
              captions: playerResponse.captions || fallbackResp.captions || null
            }
          : fallbackResp;
      }
    }
    if (!playerResponse && !payload?.transcriptJson) return null;

    const videoDetails = (playerResponse && playerResponse.videoDetails) || {};
    const title = (videoDetails.title || targetDoc.title || 'YouTube').trim();
    const author = (videoDetails.author || '').trim();
    const shortDescription = videoDetails.shortDescription || '';

    const captions = playerResponse && playerResponse.captions;
    const renderer = captions && captions.playerCaptionsTracklistRenderer;
    const captionTracks = (renderer && renderer.captionTracks) || [];
    const bestTrack = captionTracks.length > 0 ? pickBestTrack(captionTracks) : null;

    let cues = [];
    let transcriptChapters = [];
    if (payload?.transcriptJson) {
      const parsedTranscript = parseTranscriptJson(payload.transcriptJson);
      if (parsedTranscript.cues.length > 0) {
        cues = parsedTranscript.cues;
        transcriptChapters = parsedTranscript.chapters;
      }
    }
    if ((!cues || cues.length === 0) && payload?.rawText) {
      cues = parseRawCues(payload.rawText);
    }
    if ((!cues || cues.length === 0) && payload?.timedtextUrl) {
      cues = await fetchCuesFromUrl(payload.timedtextUrl);
    }
    if ((!cues || cues.length === 0) && bestTrack) {
      cues = await fetchCues(bestTrack);
    }
    if (!cues || cues.length === 0) return null;

    const descChapters = parseChapters(shortDescription);
    const chapters = descChapters.length > 0 ? descChapters : transcriptChapters;
    const { html, outline, wordCount, readingTimeMinutes } = buildDocument(videoId, cues, chapters);
    if (!html) return null;

    const lang = (bestTrack?.languageCode || (typeof navigator !== 'undefined' && navigator.language) || 'en').split('-')[0];

    return {
      title,
      byline: author,
      siteName: 'YouTube · Transcripción',
      lang,
      html,
      outline,
      wordCount,
      readingTimeMinutes,
      isSelection: false
    };
  }

  global.FocusReaderYouTubeExtractor = {
    isYouTubeWatch,
    extract
  };
})(window);
