/**
 * FocusReaderExtractor
 * Clean, self-contained article extractor inspired by Readability.
 * Scores DOM containers by text density, semantic tags, and link density,
 * strips sidebars/ads/navs/clutter, and returns sanitized HTML + metadata.
 */
(function (global) {
  'use strict';

  const UNLIKELY_CANDIDATES = /combx|comment|community|disqus|extra|foot|header|menu|remark|rss|shoutbox|sidebar|sponsor|ad-break|agegate|pagination|pager|popup|tweet|twitter|social|share|newsletter|cookie|consent|modal|promo|related|recommend|widget|breadcrumb|nav|topbar|toolbar/i;
  const OK_MAYBE_CANDIDATE = /and|article|body|column|content|main|shadow|post|entry|story|text/i;
  const POSITIVE_PATTERN = /article|body|content|entry|hentry|h-entry|main|page|pagination|post|text|blog|story/i;
  const NEGATIVE_PATTERN = /hidden|^hid$|hid$|hid$|^hid|banner|combx|comment|com-|contact|foot|footer|footnote|gdpr|masthead|media|meta|outbrain|promo|related|scroll|share|shoutbox|sidebar|skyscraper|sponsor|shopping|tags|tool|widget|aside|nav/i;

  const BLOCK_TAGS = new Set(['DIV', 'SECTION', 'ARTICLE', 'MAIN', 'P', 'TD', 'PRE', 'BLOCKQUOTE']);
  const STRIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'APPLET',
    'ASIDE', 'NAV', 'FOOTER', 'HEADER', 'FORM', 'BUTTON', 'INPUT', 'SELECT',
    'TEXTAREA', 'CANVAS', 'DIALOG', 'TEMPLATE'
  ]);

  const ALLOWED_TAGS = new Set([
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'P', 'BR', 'HR', 'BLOCKQUOTE', 'Q', 'CITE', 'PRE', 'CODE',
    'UL', 'OL', 'LI', 'DL', 'DT', 'DD',
    'STRONG', 'B', 'EM', 'I', 'U', 'S', 'MARK', 'SMALL', 'SUB', 'SUP',
    'A', 'IMG', 'FIGURE', 'FIGCAPTION',
    'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
    'DIV', 'SECTION', 'SPAN',
    'MATH', 'SEMANTICS', 'MROW', 'MI', 'MO', 'MN', 'MTEXT',
    'MSUP', 'MSUB', 'MSUBSUP', 'MFRAC', 'MSQRT', 'MROOT',
    'MOVER', 'MUNDER', 'MUNDEROVER', 'MTABLE', 'MTR', 'MTD',
    'MFENCED', 'ANNOTATION', 'MJX-CONTAINER'
  ]);

  const PRESERVED_CLASS_RE = /abcjs|katex|MathJax|mjx|quote|citation|math/i;

  function getInnerText(el) {
    return (el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function getLinkDensity(el) {
    const textLen = getInnerText(el).length;
    if (textLen === 0) return 0;
    let linkLen = 0;
    const links = el.querySelectorAll('a');
    for (let i = 0; i < links.length; i++) {
      linkLen += getInnerText(links[i]).length;
    }
    return linkLen / textLen;
  }

  function isVisible(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
    const style = el.getAttribute('style') || '';
    if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(style)) return false;
    return true;
  }

  function getMetaContent(doc, names) {
    for (const name of names) {
      const el = doc.querySelector(`meta[name="${name}"], meta[property="${name}"]`);
      if (el && el.getAttribute('content')) {
        return el.getAttribute('content').trim();
      }
    }
    return '';
  }

  function extractMetadata(doc) {
    const ogTitle = getMetaContent(doc, ['og:title', 'twitter:title']);
    const h1 = doc.querySelector('article h1, main h1, h1');
    const h1Text = h1 ? getInnerText(h1) : '';
    const title = (h1Text && h1Text.length > 10 && h1Text.length < 180)
      ? h1Text
      : (ogTitle || doc.title || 'Artículo sin título');

    const bylineEl = doc.querySelector('[rel="author"], [itemprop="author"], .author, .byline, .post-author');
    const byline = getMetaContent(doc, ['author', 'article:author']) ||
      (bylineEl ? getInnerText(bylineEl).slice(0, 100) : '');

    const siteName = getMetaContent(doc, ['og:site_name']) || (global.location ? global.location.hostname.replace(/^www\./, '') : '');
    const rawLang = doc.documentElement.lang || getMetaContent(doc, ['og:locale']) || '';

    return { title, byline, siteName, lang: rawLang };
  }

  function detectLanguage(rawLang, text) {
    const sample = String(text || '').slice(0, 1800).toLowerCase();
    const words = sample.match(/\b[a-záéíóúñü]+\b/g) || [];
    if (words.length >= 15) {
      const enStop = new Set(['the', 'and', 'that', 'with', 'for', 'this', 'from', 'are', 'was', 'have', 'not', 'you', 'but', 'which', 'they', 'their']);
      const esStop = new Set(['el', 'la', 'los', 'las', 'de', 'del', 'que', 'en', 'por', 'con', 'para', 'una', 'como', 'pero', 'sus', 'más']);
      let enScore = 0;
      let esScore = 0;
      for (const w of words) {
        if (enStop.has(w)) enScore++;
        if (esStop.has(w)) esScore++;
      }
      if (enScore >= 4 && enScore > esScore * 1.5) return 'en';
      if (esScore >= 4 && esScore > enScore * 1.5) return 'es';
    }
    const norm = String(rawLang || '').trim().toLowerCase();
    if (norm) return norm.split(/[-_]/)[0];
    return 'es';
  }

  function scoreElement(el) {
    let score = 0;
    const tag = el.tagName;
    if (tag === 'ARTICLE') score += 30;
    else if (tag === 'MAIN') score += 25;
    else if (tag === 'SECTION') score += 10;
    else if (tag === 'DIV') score += 5;

    if (el.getAttribute('role') === 'main') score += 25;
    if (el.getAttribute('itemprop') === 'articleBody') score += 35;

    const classAndId = `${el.className || ''} ${el.id || ''}`;
    if (POSITIVE_PATTERN.test(classAndId)) score += 25;
    if (NEGATIVE_PATTERN.test(classAndId)) score -= 25;

    return score;
  }

  function findBestContainer(cloneDoc) {
    // Fast path for explicit semantic article body
    const explicit = cloneDoc.querySelector('[itemprop="articleBody"], article .post-content, article .entry-content, .article-content, .article-body');
    if (explicit && getInnerText(explicit).length > 350 && getLinkDensity(explicit) < 0.35) {
      return explicit;
    }

    const candidates = new Map();
    const paragraphs = cloneDoc.querySelectorAll('p, pre, blockquote, h2, h3');

    for (let i = 0; i < paragraphs.length; i++) {
      const p = paragraphs[i];
      const text = getInnerText(p);
      if (text.length < 25) continue;

      const parent = p.parentElement;
      const grandParent = parent ? parent.parentElement : null;
      if (!parent) continue;

      const contentScore = 1 + Math.min(Math.floor(text.length / 80), 4) + (text.split(',').length - 1);

      [parent, grandParent].forEach((node, idx) => {
        if (!node || !BLOCK_TAGS.has(node.tagName)) return;
        const divisor = idx === 0 ? 1 : 2;
        if (!candidates.has(node)) {
          candidates.set(node, scoreElement(node));
        }
        candidates.set(node, candidates.get(node) + contentScore / divisor);
      });
    }

    let bestNode = null;
    let bestScore = -Infinity;

    candidates.forEach((rawScore, node) => {
      const density = getLinkDensity(node);
      const finalScore = rawScore * (1 - Math.min(density, 0.85));
      if (finalScore > bestScore) {
        bestScore = finalScore;
        bestNode = node;
      }
    });

    if (!bestNode || getInnerText(bestNode).length < 150) {
      return cloneDoc.querySelector('main, article, [role="main"]') || cloneDoc.body;
    }
    return bestNode;
  }

  function getClassString(node) {
    if (!node) return '';
    if (typeof node.className === 'string') return node.className;
    if (node.className && typeof node.className.baseVal === 'string') return node.className.baseVal;
    return node.getAttribute ? (node.getAttribute('class') || '') : '';
  }

  function isAllowedSvg(node) {
    if (node.closest && node.closest('.abcjs-container, .katex, .MathJax, mjx-container')) {
      return true;
    }
    const cls = getClassString(node);
    if (/\b(abcjs-|mjx-)/i.test(cls)) {
      return true;
    }
    return false;
  }

  function cloneSafeSvg(node) {
    const svgClone = node.cloneNode(true);
    const scripts = svgClone.querySelectorAll('script');
    for (let i = 0; i < scripts.length; i++) {
      scripts[i].remove();
    }
    const allEls = [svgClone, ...svgClone.querySelectorAll('*')];
    for (let i = 0; i < allEls.length; i++) {
      const el = allEls[i];
      if (!el.attributes) continue;
      for (let j = el.attributes.length - 1; j >= 0; j--) {
        const attrName = el.attributes[j].name;
        if (attrName.toLowerCase().startsWith('on')) {
          el.removeAttribute(attrName);
        }
      }
    }
    return svgClone;
  }

  function extractInstagramInfo(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return null;
    const tag = (node.tagName || '').toUpperCase();
    const IG_RE = /https?:\/\/(?:www\.)?(?:instagram\.com|instagr\.am)\/(p|reel|tv)\/([A-Za-z0-9_-]+)/i;

    if (tag === 'IFRAME') {
      const src = node.getAttribute('src') || node.getAttribute('data-src') || '';
      const m = IG_RE.exec(src);
      return m ? { type: m[1].toLowerCase(), code: m[2] } : null;
    }

    const cls = getClassString(node);
    const isIgBlock =
      (tag === 'BLOCKQUOTE' && (/\binstagram-media\b/i.test(cls) || node.hasAttribute('data-instgrm-permalink'))) ||
      (/\bwp-block-embed-instagram\b/i.test(cls));
    if (!isIgBlock) return null;

    const permalink = node.getAttribute('data-instgrm-permalink') || '';
    const mPerm = IG_RE.exec(permalink);
    if (mPerm) return { type: mPerm[1].toLowerCase(), code: mPerm[2] };

    const anchors = node.querySelectorAll('a[href]');
    for (let i = 0; i < anchors.length; i++) {
      const m = IG_RE.exec(anchors[i].getAttribute('href') || '');
      if (m) return { type: m[1].toLowerCase(), code: m[2] };
    }
    return null;
  }

  function createInstagramEmbed(node, doc) {
    const info = extractInstagramInfo(node);
    if (!info) return null;
    const targetDoc = doc || document;
    const figure = targetDoc.createElement('figure');
    figure.className = 'fr-instagram-embed';

    const iframe = targetDoc.createElement('iframe');
    iframe.setAttribute('src', `https://www.instagram.com/${info.type}/${info.code}/embed/captioned/`);
    iframe.setAttribute('loading', 'lazy');
    iframe.setAttribute('allowfullscreen', 'true');
    iframe.setAttribute('allowtransparency', 'true');
    iframe.setAttribute('frameborder', '0');
    iframe.setAttribute('scrolling', 'no');
    iframe.setAttribute('title', 'Publicación de Instagram');
    figure.appendChild(iframe);

    const caption = targetDoc.createElement('figcaption');
    caption.className = 'fr-instagram-caption';
    const link = targetDoc.createElement('a');
    link.setAttribute('href', `https://www.instagram.com/${info.type}/${info.code}/`);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.textContent = 'Ver publicación en Instagram';
    caption.appendChild(link);
    figure.appendChild(caption);

    return figure;
  }

  function cleanClone(root) {
    const toRemove = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, null);
    let node = walker.nextNode();
    while (node) {
      const tag = (node.tagName || '').toUpperCase();
      const matchStr = `${getClassString(node)} ${node.id || ''}`;
      if (
        !extractInstagramInfo(node) &&
        (
          STRIP_TAGS.has(tag) ||
          !isVisible(node) ||
          (UNLIKELY_CANDIDATES.test(matchStr) && !OK_MAYBE_CANDIDATE.test(matchStr) && tag !== 'BODY' && tag !== 'ARTICLE' && tag !== 'MAIN')
        )
      ) {
        toRemove.push(node);
      }
      node = walker.nextNode();
    }
    for (const el of toRemove) {
      el.remove();
    }
  }

  function sanitizeNode(node, baseUrl) {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const igEmbed = createInstagramEmbed(node, document);
    if (igEmbed) return igEmbed;

    const tag = (node.tagName || '').toUpperCase();
    if (STRIP_TAGS.has(tag)) return null;

    if (tag === 'SVG') {
      return isAllowedSvg(node) ? cloneSafeSvg(node) : null;
    }

    // Remove high-link-density clutter blocks inside the article
    if ((tag === 'DIV' || tag === 'SECTION' || tag === 'UL') && getLinkDensity(node) > 0.65 && getInnerText(node).length < 400) {
      return null;
    }

    const outTag = ALLOWED_TAGS.has(tag) ? tag : 'DIV';
    const cleanEl = document.createElement(outTag);

    const rawClass = getClassString(node);
    if (rawClass) {
      const keptClasses = rawClass.trim().split(/\s+/).filter((c) => PRESERVED_CLASS_RE.test(c));
      if (keptClasses.length > 0) {
        cleanEl.setAttribute('class', keptClasses.join(' '));
      }
    }

    if (outTag === 'A') {
      const href = node.getAttribute('href') || '';
      if (href && !/^\s*javascript:/i.test(href)) {
        try {
          cleanEl.setAttribute('href', new URL(href, baseUrl).href);
        } catch (_) {
          cleanEl.setAttribute('href', href);
        }
        cleanEl.setAttribute('target', '_blank');
        cleanEl.setAttribute('rel', 'noopener noreferrer');
      }
    } else if (outTag === 'IMG') {
      const isPlaceholderImg = (u) => {
        if (!u) return true;
        const lower = String(u).trim().toLowerCase();
        if (!lower) return true;
        return (
          lower.startsWith('data:image/svg') ||
          /^chrome-extension:|^moz-extension:/i.test(lower) ||
          lower.includes('/placeholder/svg') ||
          lower.includes('svg/viewbox') ||
          lower.includes('blank.gif') ||
          lower.includes('spacer.gif')
        );
      };
      const pickSrcset = (attrVal) => {
        if (!attrVal) return '';
        const parts = String(attrVal).split(',').map((s) => s.trim()).filter(Boolean);
        let bestUrl = '';
        let bestScore = -1;
        for (let i = 0; i < parts.length; i++) {
          const tokens = parts[i].split(/\s+/);
          const url = tokens[0] || '';
          if (!url || isPlaceholderImg(url)) continue;
          const descriptor = tokens[1] || '';
          const widthMatch = /^(\d+)w$/i.exec(descriptor);
          const densityMatch = /^([\d.]+)x$/i.exec(descriptor);
          const score = widthMatch
            ? Number(widthMatch[1])
            : (densityMatch ? Number(densityMatch[1]) * 1000 : i);
          if (score >= bestScore) {
            bestScore = score;
            bestUrl = url;
          }
        }
        return bestUrl;
      };

      const attrCandidates = ['data-full-src', 'data-src', 'data-lazy-src', 'data-original'];
      let src = '';
      for (let i = 0; i < attrCandidates.length; i++) {
        const val = node.getAttribute(attrCandidates[i]);
        if (val && !isPlaceholderImg(val)) {
          src = val;
          break;
        }
      }
      if (!src) {
        src = pickSrcset(node.getAttribute('data-srcset') || '') || pickSrcset(node.getAttribute('srcset') || '');
      }
      if (!src) {
        const rawSrc = node.getAttribute('src') || '';
        if (rawSrc && !isPlaceholderImg(rawSrc)) {
          src = rawSrc;
        }
      }
      if (!src || isPlaceholderImg(src)) return null;
      try {
        cleanEl.setAttribute('src', new URL(src, baseUrl).href);
      } catch (_) {
        cleanEl.setAttribute('src', src);
      }
      const alt = node.getAttribute('alt');
      if (alt) cleanEl.setAttribute('alt', alt);
      cleanEl.setAttribute('loading', 'lazy');
    } else if (outTag === 'MATH' || outTag === 'MJX-CONTAINER') {
      const displayAttr = node.getAttribute('display');
      if (displayAttr) cleanEl.setAttribute('display', displayAttr);
    }

    for (let i = 0; i < node.childNodes.length; i++) {
      const child = sanitizeNode(node.childNodes[i], baseUrl);
      if (child) cleanEl.appendChild(child);
    }

    // Prune empty non-void elements
    if (outTag !== 'IMG' && outTag !== 'BR' && outTag !== 'HR' && !cleanEl.textContent.trim() && !cleanEl.querySelector('img, svg, math')) {
      return null;
    }

    return cleanEl;
  }

  function slugify(text, usedIds) {
    let base = String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-') || 'section';
    let slug = base;
    let i = 2;
    while (usedIds.has(slug)) {
      slug = `${base}-${i++}`;
    }
    usedIds.add(slug);
    return slug;
  }

  function buildOutlineAndIds(wrapper) {
    const usedIds = new Set();
    const outline = [];
    const headings = wrapper.querySelectorAll('h1, h2, h3, h4');
    for (let i = 0; i < headings.length; i++) {
      const h = headings[i];
      const text = getInnerText(h);
      if (!text) continue;
      const id = h.id && !usedIds.has(h.id) ? (usedIds.add(h.id), h.id) : slugify(text, usedIds);
      h.id = id;
      outline.push({
        id,
        text,
        level: Number(h.tagName.slice(1))
      });
    }
    return outline;
  }

  function getSelectionContainer(doc) {
    const win = doc.defaultView || window;
    const sel = win.getSelection ? win.getSelection() : null;
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return null;
    const selectedText = sel.toString().trim();
    if (selectedText.length < 20) return null;

    const container = doc.createElement('div');
    for (let i = 0; i < sel.rangeCount; i++) {
      container.appendChild(sel.getRangeAt(i).cloneContents());
    }
    return container;
  }

  function extract(doc, options = {}) {
    const sourceDoc = doc || document;
    const baseUrl = sourceDoc.location ? sourceDoc.location.href : window.location.href;
    const meta = extractMetadata(sourceDoc);

    let rootToSanitize = null;
    let isSelection = false;

    if (options.useSelection !== false) {
      const selContainer = getSelectionContainer(sourceDoc);
      if (selContainer) {
        cleanClone(selContainer);
        rootToSanitize = selContainer;
        isSelection = true;
      }
    }

    if (!rootToSanitize) {
      const cloneBody = sourceDoc.body.cloneNode(true);
      cleanClone(cloneBody);
      rootToSanitize = findBestContainer(cloneBody) || cloneBody;
    }

    const sanitized = sanitizeNode(rootToSanitize, baseUrl);

    const wrapper = document.createElement('div');
    if (sanitized) {
      wrapper.appendChild(sanitized);
    }

    if (!isSelection) {
      // Remove duplicate H1 if it matches title
      const firstH1 = wrapper.querySelector('h1');
      if (firstH1 && getInnerText(firstH1).toLowerCase() === meta.title.toLowerCase()) {
        firstH1.remove();
      }
    }

    const outline = buildOutlineAndIds(wrapper);
    const plainText = getInnerText(wrapper);
    const detectedLang = detectLanguage(meta.lang, `${meta.title} ${plainText}`);
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;
    const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));

    return {
      ...meta,
      lang: detectedLang,
      isSelection,
      outline,
      wordCount,
      readingTimeMinutes,
      html: wrapper.innerHTML,
      text: plainText
    };
  }

  global.FocusReaderExtractor = { extract, createInstagramEmbed };
})(window);
