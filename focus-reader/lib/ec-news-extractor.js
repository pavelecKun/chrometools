/**
 * FocusReaderEcNewsExtractor
 * Dedicated article extractor for the 9 main Ecuadorian written news outlets:
 * eluniverso.com, expreso.ec, elcomercio.com, primicias.ec,
 * lahora.com.ec, eltelegrafo.com.ec, gk.city, elmercurio.com.ec, vistazo.com
 */
(function (global) {
  'use strict';

  const ALLOWED_TAGS = new Set([
    'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'P', 'BR', 'HR', 'BLOCKQUOTE', 'Q', 'CITE', 'PRE', 'CODE',
    'UL', 'OL', 'LI', 'DL', 'DT', 'DD',
    'STRONG', 'B', 'EM', 'I', 'U', 'S', 'MARK', 'SMALL', 'SUB', 'SUP',
    'A', 'IMG', 'FIGURE', 'FIGCAPTION',
    'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TH', 'TD',
    'DIV', 'SECTION', 'SPAN'
  ]);

  const DROP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'OBJECT', 'EMBED', 'APPLET',
    'ASIDE', 'NAV', 'FOOTER', 'FORM', 'BUTTON', 'INPUT', 'SELECT',
    'TEXTAREA', 'CANVAS', 'DIALOG', 'TEMPLATE', 'SVG'
  ]);

  const PRESERVED_CLASSES = new Set([
    'fr-key-points',
    'fr-hero-figure',
    'fr-carousel',
    'fr-carousel-track',
    'fr-carousel-slide',
    'fr-carousel-prev',
    'fr-carousel-next',
    'fr-carousel-footer',
    'fr-carousel-dots',
    'fr-carousel-counter'
  ]);

  const CAROUSEL_SELECTOR = [
    '.wp-block-gallery',
    '.swiper-wrapper',
    '.slick-track',
    '.contentMedia.art-gallery',
    '.fusion-post-slideshow'
  ].join(', ');

  function getInnerText(el) {
    return el ? (el.textContent || '').replace(/\s+/g, ' ').trim() : '';
  }

  function resolveUrl(rawUrl, baseUrl) {
    if (!rawUrl) return '';
    const trimmed = String(rawUrl).trim();
    if (!trimmed || /^(javascript|vbscript):/i.test(trimmed)) return '';
    if (trimmed.startsWith('data:')) {
      return /^data:image\/svg/i.test(trimmed) ? '' : trimmed;
    }
    try {
      const base = baseUrl || (typeof location !== 'undefined' && location.href ? location.href : 'https://localhost/');
      return new URL(trimmed, base).href;
    } catch (_) {
      return trimmed;
    }
  }

  function isPlaceholderImgUrl(u) {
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
  }

  function pickFromSrcset(srcset) {
    if (!srcset) return '';
    const parts = String(srcset)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return '';
    let bestUrl = '';
    let bestScore = -1;
    for (let i = 0; i < parts.length; i++) {
      const tokens = parts[i].split(/\s+/);
      const url = tokens[0] || '';
      if (!url || isPlaceholderImgUrl(url)) continue;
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
  }

  function getImageSrc(imgEl, baseUrl) {
    if (!imgEl) return '';
    const attrCandidates = ['data-full-src', 'data-src', 'data-lazy-src', 'data-original'];
    let raw = '';
    for (let i = 0; i < attrCandidates.length; i++) {
      const val = imgEl.getAttribute(attrCandidates[i]);
      if (val && !isPlaceholderImgUrl(val)) {
        raw = val;
        break;
      }
    }
    if (!raw) {
      const dataSrcset = pickFromSrcset(imgEl.getAttribute('data-srcset') || '');
      const srcset = !dataSrcset ? pickFromSrcset(imgEl.getAttribute('srcset') || '') : '';
      raw = dataSrcset || srcset || '';
    }
    if (!raw) {
      const srcAttr = imgEl.getAttribute('src') || '';
      if (srcAttr && !isPlaceholderImgUrl(srcAttr)) {
        raw = srcAttr;
      }
    }
    if (!raw) return '';
    const resolved = resolveUrl(raw, baseUrl);
    if (!resolved || isPlaceholderImgUrl(resolved)) return '';
    return resolved;
  }

  function isValidAuthorImage(url) {
    if (isPlaceholderImgUrl(url)) return false;
    const lower = String(url).toLowerCase();
    if (/[?&](?:d|default)=(?:mm|mp|identicon)(?:&|$)/i.test(lower)) return false;
    return true;
  }

  function getMetaContent(doc, names) {
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      const el = doc.querySelector(`meta[name="${name}"], meta[property="${name}"]`);
      if (el) {
        const content = el.getAttribute('content');
        if (content && content.trim()) return content.trim();
      }
    }
    return '';
  }

  function normalizeHostname(hostname) {
    return String(hostname || '').toLowerCase().replace(/\.+$/, '');
  }

  function matchesDomain(hostname, domain) {
    const h = normalizeHostname(hostname);
    return h === domain || h.endsWith(`.${domain}`);
  }

  function collectJsonLdNodes(node, allNodes) {
    if (!node) return;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        collectJsonLdNodes(node[i], allNodes);
      }
      return;
    }
    if (typeof node !== 'object') return;
    allNodes.push(node);
    if (Array.isArray(node['@graph'])) {
      collectJsonLdNodes(node['@graph'], allNodes);
    }
  }

  function hasType(node, targetTypes) {
    if (!node || !node['@type']) return false;
    const types = Array.isArray(node['@type']) ? node['@type'] : [node['@type']];
    for (let i = 0; i < types.length; i++) {
      const t = String(types[i] || '').toLowerCase();
      for (let j = 0; j < targetTypes.length; j++) {
        if (t === targetTypes[j].toLowerCase()) return true;
      }
    }
    return false;
  }

  function extractImageFromLd(imageVal, baseUrl) {
    if (!imageVal) return '';
    if (typeof imageVal === 'string') return resolveUrl(imageVal, baseUrl);
    if (Array.isArray(imageVal)) {
      for (let i = 0; i < imageVal.length; i++) {
        const found = extractImageFromLd(imageVal[i], baseUrl);
        if (found) return found;
      }
      return '';
    }
    if (typeof imageVal === 'object') {
      const raw = imageVal.url || imageVal.contentUrl || '';
      return raw ? resolveUrl(raw, baseUrl) : '';
    }
    return '';
  }

  function parseJsonLd(doc) {
    const result = {
      title: '',
      byline: '',
      authorImage: '',
      kicker: '',
      lead: '',
      heroImage: '',
      siteName: ''
    };
    if (!doc) return result;

    const baseUrl = doc.location ? doc.location.href : '';
    const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
    const allNodes = [];

    for (let i = 0; i < scripts.length; i++) {
      const raw = (scripts[i].textContent || '').trim();
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        collectJsonLdNodes(parsed, allNodes);
      } catch (_) {
        // Ignore malformed JSON-LD blocks
      }
    }

    if (allNodes.length === 0) return result;

    const personById = new Map();
    for (let i = 0; i < allNodes.length; i++) {
      const node = allNodes[i];
      if (node['@id'] && hasType(node, ['Person'])) {
        personById.set(node['@id'], node);
      }
    }

    const articleNode = allNodes.find((n) =>
      hasType(n, ['NewsArticle', 'Article', 'ReportageNewsArticle', 'OpinionNewsArticle'])
    );
    if (!articleNode) return result;

    if (typeof articleNode.headline === 'string') {
      result.title = articleNode.headline.trim();
    } else if (typeof articleNode.name === 'string') {
      result.title = articleNode.name.trim();
    }

    if (typeof articleNode.description === 'string') {
      result.lead = articleNode.description.trim();
    } else if (typeof articleNode.alternativeHeadline === 'string') {
      result.lead = articleNode.alternativeHeadline.trim();
    }

    if (articleNode.articleSection) {
      result.kicker = Array.isArray(articleNode.articleSection)
        ? String(articleNode.articleSection[0] || '').trim()
        : String(articleNode.articleSection).trim();
    }

    if (articleNode.publisher && typeof articleNode.publisher === 'object' && articleNode.publisher.name) {
      result.siteName = String(articleNode.publisher.name).trim();
    }

    result.heroImage = extractImageFromLd(articleNode.image, baseUrl);

    if (articleNode.author) {
      const authors = Array.isArray(articleNode.author) ? articleNode.author : [articleNode.author];
      const names = [];
      for (let i = 0; i < authors.length; i++) {
        let auth = authors[i];
        if (!auth) continue;
        if (typeof auth === 'string') {
          if (personById.has(auth)) {
            auth = personById.get(auth);
          } else {
            names.push(auth.trim());
            continue;
          }
        } else if (typeof auth === 'object' && auth['@id'] && !auth.name && personById.has(auth['@id'])) {
          auth = personById.get(auth['@id']);
        }
        if (auth && typeof auth === 'object') {
          if (auth.name) names.push(String(auth.name).trim());
          if (!result.authorImage && auth.image) {
            const candidateImg = extractImageFromLd(auth.image, baseUrl);
            if (isValidAuthorImage(candidateImg)) {
              result.authorImage = candidateImg;
            }
          }
        }
      }
      result.byline = names.filter(Boolean).join(', ');
    }

    return result;
  }

  function removeMatching(root, selector) {
    if (!root || !selector) return;
    const nodes = root.querySelectorAll(selector);
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].remove();
    }
  }

  const AD_LABEL_RE = /^(publicidad|advertisement|advertising|sponsored|contenido\s+patrocinado)$/i;

  function removeAdLabels(root) {
    if (!root) return;
    const nodes = root.querySelectorAll('p, div, span, small');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!root.contains(el)) continue;
      if (el.querySelector('a, img, picture, video, figure')) continue;
      if (AD_LABEL_RE.test(getInnerText(el))) {
        el.remove();
      }
    }
  }

  function removeNodeAndFollowingUl(el) {
    if (!el) return;
    const next = el.nextElementSibling;
    if (next && next.tagName === 'UL') {
      next.remove();
    }
    el.remove();
  }

  function collectRelatedLinksFromEl(el, baseUrl, collector) {
    if (!el || !collector || collector.items.length >= 15) return;
    const anchors = [];
    if (el.tagName === 'A' && el.hasAttribute('href')) {
      anchors.push(el);
    }
    const found = el.querySelectorAll ? el.querySelectorAll('a[href]') : [];
    for (let i = 0; i < found.length; i++) {
      anchors.push(found[i]);
    }
    for (let i = 0; i < anchors.length; i++) {
      if (collector.items.length >= 15) break;
      const a = anchors[i];
      const rawHref = (a.getAttribute('href') || '').trim();
      if (!rawHref || rawHref === '#' || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) {
        continue;
      }
      const href = resolveUrl(rawHref, baseUrl);
      if (!href || collector.seen.has(href)) continue;

      let text = getInnerText(a);
      text = text.replace(
        /^(LEA TAMBI[ÉE]N|LEA\s+ESTO\s+TAMBI[ÉE]N|ESTA\s+INFORMACI[ÓO]N\s+LE\s+PUEDE\s+INTERESAR|TE PUEDE INTERESAR|MIRA TAMBI[ÉE]N|LEA M[ÁA]S|LE PUEDE INTERESAR|TAMBI[ÉE]N PUEDE LEER|TE INVITAMOS A LEER)\s*[:|]\s*/i,
        ''
      ).trim();

      if (!text) continue;
      if (text.length < 8 || /^(aqu[ií]|ver\s+m[aá]s)$/i.test(text)) continue;

      collector.seen.add(href);
      collector.items.push({ href, text });
    }
  }

  function appendRelatedReadsSection(wrapper, relatedLinks) {
    if (!wrapper || !Array.isArray(relatedLinks) || relatedLinks.length === 0) return;
    const doc = wrapper.ownerDocument;
    if (!doc) return;

    const section = doc.createElement('section');
    section.className = 'fr-related-reads';

    const title = doc.createElement('div');
    title.className = 'fr-related-reads-title';
    title.textContent = 'Sugerencias de lectura';
    section.appendChild(title);

    const list = doc.createElement('ul');
    list.className = 'fr-related-reads-list';

    for (let i = 0; i < relatedLinks.length; i++) {
      const item = relatedLinks[i];
      if (!item || !item.href || !item.text) continue;
      const li = doc.createElement('li');
      const a = doc.createElement('a');
      a.setAttribute('href', item.href);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      a.textContent = item.text;
      li.appendChild(a);
      list.appendChild(li);
    }

    if (list.children.length === 0) return;
    section.appendChild(list);
    wrapper.appendChild(section);
  }

  const SITE_PROFILES = [
    {
      domain: 'eluniverso.com',
      siteName: 'El Universo',
      kickerSelector: 'a.primary_section',
      titleSelector: 'h1',
      leadSelector: '.region.region-content p.text-start.text-lg',
      bylineSelector: '.author .credits .author-data .author-name, .author .credits .author-data',
      authorImageSelector: '.author .credits .author-data figure img',
      bodySelector: 'section.article-body',
      heroSelectors: ['.region.region-content figure.image img, .article-header figure img, .lead-media figure img, figure.main-image img'],
      relatedSelector: '.related-header-body, .inline-element.related',
      cleanSelector: [
        '.related-header-body', '.inline-element.related', '.inline-element[id*="ad-"]',
        '[class*="ad-"]', '[data-testid*="ad-"]',
        '.RawHtml', '#connatix', '#active-campaing-form', '#active-campaing-form-marcador',
        '.grbody', '.piano-alert-container', '#article-piano-container', '#ofertUserFirstView',
        '.normal-social-share', '#whatsapp-channel-container', '#google-channel-container',
        'span.badge', '.region.region-sidebar'
      ].join(', ')
    },
    {
      domain: 'expreso.ec',
      siteName: 'Expreso',
      kickerSelector: '.c-detail__bar__category a',
      titleSelector: 'h1.c-detail__title',
      leadSelector: 'p.c-detail__subtitle',
      bylineSelector: '.c-detail__author__name, .c-detail__author',
      authorImageSelector: '.c-detail__author__thumb figure img',
      keyPointsSelector: '.c-detail__key',
      keyPointsTitle: 'Lo que debes saber',
      bodySelector: '.c-detail__body',
      heroSelectors: ['.c-detail__media figure img, .c-detail__media img, figure.c-detail__photo img'],
      relatedSelector: '.c-detail__box',
      cleanSelector: [
        '.c-detail__box', 'article.c-detail__sumario', '.c-detail__tags-content',
        '.c-detail__tags', 'nav.c-social', 'nav.c-detail__share', '.c-nav__share__bottom',
        '.c-add', '.c-add-sky', '.c-add-wall', '[id$="_ad"]',
        '.u-show-xs-only', '.c-detail-sidebar'
      ].join(', '),
      customClean: function (bodyClone, relatedCollector, baseUrl) {
        const paragraphs = bodyClone.querySelectorAll('p');
        for (let i = 0; i < paragraphs.length; i++) {
          if (getInnerText(paragraphs[i]).includes('Te invitamos a leer |')) {
            collectRelatedLinksFromEl(paragraphs[i], baseUrl, relatedCollector);
            paragraphs[i].remove();
          }
        }
      }
    },
    {
      domain: 'elcomercio.com',
      siteName: 'El Comercio',
      kickerSelector: 'a.single-layout__taxonomy-header',
      titleSelector: 'h1.single-layout__title, [data-wp-single-source] h1',
      leadSelector: 'p.single-layout__excerpt, [data-wp-single-source] h2',
      bylineSelector: '.single-layout__author a, .single-layout__author',
      authorImageSelector: '.single-layout__author img',
      bodySelector: '.single-layout__article, [data-wp-single-source] .noscript__content',
      heroSelectors: ['.single-layout__featured figure img, .single-layout__featured img, .single-layout__media figure img'],
      relatedSelector: '.single-layout__related, .feed-related',
      cleanSelector: [
        'ned-ad', '.layout-rev', '.ned-ad-dynamic', 'x-frame', 'x-live-blog',
        '.single-layout__author',
        '.single-layout__navigation', '.single-layout__tip', '.single-layout__community',
        '.single-layout__community-social', '.single-layout__community-follow',
        '.social-communities', '.feed', 'x-swiper', 'wp-posts',
        '.single-layout__related', '.feed-related', '.tag-layout'
      ].join(', '),
      customClean: function (bodyClone, relatedCollector, baseUrl) {
        const relatedHeadingRe = /^(m[áa]s\s+noticias|te\s+recomendamos)\s*:?$/i;
        const headings = bodyClone.querySelectorAll('h2, h3, h4');
        for (let i = 0; i < headings.length; i++) {
          const h = headings[i];
          if (!bodyClone.contains(h)) continue;
          const id = (h.getAttribute('id') || '').trim().toLowerCase();
          const text = getInnerText(h);
          if (id !== 'h-mas-noticias' && id !== 'te-recomendamos' && !relatedHeadingRe.test(text)) {
            continue;
          }

          const prev = h.previousElementSibling;
          if (prev && prev.tagName === 'HR') {
            prev.remove();
          }

          collectRelatedLinksFromEl(h, baseUrl, relatedCollector);

          let cur = h.nextElementSibling;
          if (cur && cur.tagName === 'HR') {
            const hr = cur;
            cur = cur.nextElementSibling;
            hr.remove();
          }
          while (cur && !/^H[1-6]$/.test(cur.tagName)) {
            if (cur.tagName === 'UL' || cur.tagName === 'OL') {
              collectRelatedLinksFromEl(cur, baseUrl, relatedCollector);
              const list = cur;
              cur = cur.nextElementSibling;
              list.remove();
              if (cur && cur.tagName === 'HR') {
                const hr = cur;
                cur = cur.nextElementSibling;
                hr.remove();
              }
              break;
            }
            if (cur.tagName === 'HR') {
              const hr = cur;
              cur = cur.nextElementSibling;
              hr.remove();
              continue;
            }
            break;
          }

          h.remove();
        }

        const relatedItemRe = /^(lea\s+m[áa]s|lea\s+esto\s+tambi[ée]n|esta\s+informaci[óo]n\s+le\s+puede\s+interesar|le\s+puede\s+interesar|tambi[ée]n\s+puede\s+leer)\s*:/i;
        const relatedInfoRe = /^informaci[óo]n\s+detallada\s+sobre\b/i;
        const searchHrefRe = /[?&]s=/i;
        const items = bodyClone.querySelectorAll('li');
        for (let i = 0; i < items.length; i++) {
          const li = items[i];
          if (!bodyClone.contains(li)) continue;
          const text = getInnerText(li);
          let hasSearchLink = false;
          const liLinks = li.querySelectorAll('a[href]');
          for (let j = 0; j < liLinks.length; j++) {
            const href = liLinks[j].getAttribute('href') || '';
            if (searchHrefRe.test(href)) {
              hasSearchLink = true;
              break;
            }
          }
          if (relatedItemRe.test(text) || relatedInfoRe.test(text) || hasSearchLink) {
            collectRelatedLinksFromEl(li, baseUrl, relatedCollector);
            const parentList = li.parentElement;
            li.remove();
            if (
              parentList &&
              (parentList.tagName === 'UL' || parentList.tagName === 'OL') &&
              parentList.querySelectorAll('li').length === 0
            ) {
              const prev = parentList.previousElementSibling;
              const next = parentList.nextElementSibling;
              parentList.remove();
              if (next && next.tagName === 'HR') {
                next.remove();
              }
              if (prev && prev.tagName === 'HR' && !prev.nextElementSibling) {
                prev.remove();
              }
            }
          }
        }
      }
    },
    {
      domain: 'primicias.ec',
      siteName: 'Primicias',
      kickerSelector: 'p.c-detail__epigraph a',
      titleSelector: 'h1.c-detail__title',
      leadSelector: '.c-detail__intro p.c-detail__subtitle',
      bylineSelector: '.c-detail__author-opinion--name, .c-detail__author',
      authorImageSelector: 'figure.c-detail__author-opinion--thumb img',
      keyPointsSelector: '.c-detail__intro ul.c-detail__list',
      bodySelector: 'div.c-detail__body',
      heroSelectors: ['.c-detail__media figure img, .c-detail__media img, figure.c-detail__figure img'],
      relatedSelector: 'div.c-related, div.c-related-news',
      cleanSelector: [
        '.c-detail__toolbar', 'div.c-related', 'div.c-sponsored', 'div.c-related-news',
        '.ad-unit', '.u-flex.c-add', '.container-freehtml', 'img.img-tracking',
        '[id^="taboola-"]', 'aside.c-detail__sidebar', '.c-detail__author-opinion'
      ].join(', ')
    },
    {
      domain: 'lahora.com.ec',
      siteName: 'La Hora',
      kickerSelector: 'a[class*="styles_sectionDescription__"]',
      titleSelector: 'h1[class*="styles_articule__"]',
      leadSelector: 'p[class*="styles_description__"]',
      bylineSelector: '[class*="styles_journalistSection__"]',
      authorImageSelector: '[class*="styles_journalistSection__"] img[src*="cmsMedios/users"]',
      bodySelector: '#content-news-section, div[class*="styles_contentNews__"]',
      heroSelectors: ['figure[class*="styles_image__"] img, [class*="styles_mainImage__"] img'],
      relatedSelector: '.ck-related-news, [id^="relatedNews-"]',
      cleanSelector: [
        'img[style*="display:none"]', '.banner-context', '.bannersaas',
        '[id^="article_desktop_"]', '[id^="article_mobile_"]', '#vimofy_desktop',
        '#vimofy_mobile', 'a[class*="styles_whatsappLink__"]', '.ck-related-news',
        '[id^="relatedNews-"]', '[class*="styles_commercial__"]', '#block-notes-list',
        '#comentarios', '[class*="styles_tagContent__"]'
      ].join(', '),
      customClean: function (bodyClone, relatedCollector, baseUrl) {
        const paragraphs = bodyClone.querySelectorAll('p');
        for (let i = 0; i < paragraphs.length; i++) {
          if (/Te puede interesar:/i.test(getInnerText(paragraphs[i]))) {
            collectRelatedLinksFromEl(paragraphs[i], baseUrl, relatedCollector);
            paragraphs[i].remove();
          }
        }
      }
    },
    {
      domain: 'eltelegrafo.com.ec',
      siteName: 'El Telégrafo',
      kickerSelector: '.item-hero-category.story-category a, .top p.story-category',
      titleSelector: 'h1.item-hero-heading.story-heading, article.full-article > h1.story-heading',
      excludeTitleClosest: 'aside.related',
      leadSelector: '.story-introtext.article-introtext-lead:not(.article-introtext-lead--mobile)',
      bylineSelector: 'a.et-editorialist-author-name, .story-author, .item-author',
      authorImageSelector: 'a.et-editorialist-author-avatar img',
      bodySelector: 'article.full-article div.body',
      heroSelectors: ['.item-hero-image figure img, .item-hero-image img, article.full-article figure.item-image img'],
      relatedSelector: 'aside.related, aside.editor-k2-related-box',
      cleanSelector: [
        'aside.related', 'aside.editor-k2-related-box', '.publicidad-popup-shell',
        '#advertising-content-popup', '.ad-slot', 'ins[data-revive-zoneid]',
        '.addon-links-streaming', '.story-share', '.story-share-desktop',
        '.story-whatsapp-channel', '.article-infinite-loader', '.article-infinite-sentinel',
        'section#recetas', '.article-introtext-lead--mobile', 'details.mobile-image-caption'
      ].join(', '),
      customClean: function (bodyClone, relatedCollector, baseUrl) {
        const headings = bodyClone.querySelectorAll('h3');
        for (let i = 0; i < headings.length; i++) {
          if (/^Te puede interesar$/i.test(getInnerText(headings[i]))) {
            collectRelatedLinksFromEl(headings[i], baseUrl, relatedCollector);
            headings[i].remove();
          }
        }
      }
    },
    {
      domain: 'gk.city',
      siteName: 'GK',
      kickerSelector: '.top-single-title-area h3 a.category',
      titleSelector: 'h1.entry-title.fusion-post-title, main#main h1',
      leadSelector: '.top-single-title-area .subtitle',
      bylineSelector: '.fusion-author-widget-name, .autor-datos .fusion-author-title',
      authorImageSelector: '.fusion-author-widget-avatar img',
      bodySelector: 'article[id^="post-"] .post-content, main#main .post-content, #content .post-content, .post-content',
      heroSelectors: ['article[id^="post-"] .fusion-featured-image-wrapper img, .top-single-image figure img, .fusion-post-slideshow img'],
      relatedSelector: '.fusion-recent-posts',
      cleanSelector: [
        '.ai-viewports', '[class*="ai-insert-"]', '.ai-lazy', '.code-block',
        '.subscrib-single', '.fusion-recent-posts', '.fusion-builder-row-4 article.post',
        '.fusion-builder-row-7', '.fusion-builder-row-8', '.fusion-builder-row-9',
        '#comentarios-miembros', '.fusion-widget-area.autor-datos',
        '.fusion-header-wrapper', '.fusion-tb-header', '.fusion-tb-footer',
        '#cookie-law-info-bar', '[class*="cookie"]', '.skip-link'
      ].join(', '),
      customClean: function (bodyClone) {
        const blocks = bodyClone.querySelectorAll('.fusion-text-2');
        for (let i = 0; i < blocks.length; i++) {
          if (blocks[i].innerHTML.includes('gk.city/membresia')) {
            blocks[i].remove();
          }
        }
        const titles = bodyClone.querySelectorAll('.fusion-title, .plantilla-notas-titulos');
        for (let i = 0; i < titles.length; i++) {
          if (/otros\s+(contenidos|reportajes|art[íi]culos|temas|enlaces)|ver\s+m[áa]s\s+contenido\s+similar|[úu]ltimos\s+contenidos/i.test(getInnerText(titles[i]))) {
            titles[i].remove();
          }
        }
      }
    },
    {
      domain: 'elmercurio.com.ec',
      siteName: 'El Mercurio',
      kickerSelector: '.elementor-widget-cmsmasters-meta-data span[data-taxonomy="category"] a.term',
      titleSelector: 'h2.entry-title.cmsmasters-widget-title__heading',
      leadSelector: '',
      bylineSelector: '.elementor-widget-cmsmasters-author-box__name, .elementor-widget-cmsmasters-meta-data [data-taxonomy="author"]',
      authorImageSelector: '.elementor-widget-cmsmasters-author-box__avatar img',
      bodySelector: '.elementor-widget-cmsmasters-post-content .entry-content',
      heroSelectors: ['.elementor-widget-cmsmasters-featured-image figure img, .elementor-widget-cmsmasters-featured-image img, .elementor-widget-theme-post-featured-image img'],
      relatedSelector: '.elementor-widget-cmsmasters-blog-similar',
      cleanSelector: [
        '.elmer-entity-placement', '[data-advanced-ads-id]', 'ins.adsbygoogle',
        '#taboola-below-article-thumbnails', '.elementor-widget-cmsmasters-share-buttons',
        '.elementor-widget-cmsmasters-post-navigation', '.elementor-widget-cmsmasters-blog-grid',
        '.elementor-widget-cmsmasters-blog-similar', '.cmsmasters-ticker',
        '.elementor-widget-cmsmasters-progress-tracker'
      ].join(', '),
      customClean: function (bodyClone, relatedCollector, baseUrl) {
        const paragraphs = bodyClone.querySelectorAll('p');
        for (let i = 0; i < paragraphs.length; i++) {
          if (/^Más noticias\b/i.test(getInnerText(paragraphs[i]))) {
            collectRelatedLinksFromEl(paragraphs[i], baseUrl, relatedCollector);
            const next = paragraphs[i].nextElementSibling;
            if (next && next.tagName === 'UL') {
              collectRelatedLinksFromEl(next, baseUrl, relatedCollector);
            }
            removeNodeAndFollowingUl(paragraphs[i]);
          }
        }
      }
    },
    {
      domain: 'vistazo.com',
      siteName: 'Vistazo',
      kickerSelector: '.article-section a, .article-section',
      titleSelector: 'h1.headline.titulo_nota, h1[itemprop="headline"]',
      leadSelector: 'h2.subheadline.artit, h2[itemprop="description"]',
      bylineSelector: '.content_info_author .autor-name-subtitle h2, .content_info_author .byline a',
      authorImageSelector: '.content_info_author .image_author img',
      bodySelector: '.text_detail.R_TEXT [itemprop="articleBody"], .text_detail.R_TEXT, [itemprop="articleBody"]',
      heroSelectors: ['.contentMedia.art-gallery figure img, .contentMedia.art-gallery img'],
      relatedSelector: '.lea-tambien-card, [class*="lea-tambien"]',
      cleanSelector: '.r-social-icons, .google_news_img, .google_news_img_mobile, .multimediaIconMacroWrapper, .R_IMG_SEC_DATE_TIT, .footer-right, .subtitle_author, section.noticias, .noticias, .lea-tambien-card, [class*="lea-tambien"], .lea-tambien-body, .lea-tambien-thumb',
      customClean: function (bodyClone, relatedCollector, baseUrl) {
        const authorBoxes = bodyClone.querySelectorAll('.content_info_author');
        for (let i = 0; i < authorBoxes.length; i++) {
          authorBoxes[i].remove();
        }
        const relatedRe = /^(LEA\s+TAMBI[ÉE]N|TE\s+PUEDE\s+INTERESAR|MIRA\s+TAMBI[ÉE]N)\s*[:|\-]?\s*/i;
        const relatedOnlyRe = /^(LEA\s+TAMBI[ÉE]N|TE\s+PUEDE\s+INTERESAR|MIRA\s+TAMBI[ÉE]N)\s*[:|\-]?\s*$/i;
        const blocks = bodyClone.querySelectorAll('p, div.paragraph, h2, h3, h4, blockquote');
        for (let i = 0; i < blocks.length; i++) {
          const el = blocks[i];
          const text = getInnerText(el);
          if (relatedRe.test(text) && (el.querySelector('a[href]') || relatedOnlyRe.test(text) || text.length <= 40)) {
            collectRelatedLinksFromEl(el, baseUrl, relatedCollector);
            el.remove();
          }
        }
        const paragraphs = bodyClone.querySelectorAll('p');
        for (let i = 0; i < paragraphs.length; i++) {
          const p = paragraphs[i];
          const labels = p.querySelectorAll('b, strong');
          let hasLeaTambien = false;
          for (let j = 0; j < labels.length; j++) {
            if (/LEA\s+TAMBI[ÉE]N/i.test(getInnerText(labels[j]))) {
              hasLeaTambien = true;
              break;
            }
          }
          if (hasLeaTambien) {
            collectRelatedLinksFromEl(p, baseUrl, relatedCollector);
            p.remove();
          }
        }
      }
    }
  ];

  function getProfileForHost(hostname) {
    const h = normalizeHostname(hostname);
    if (!h) return null;
    for (let i = 0; i < SITE_PROFILES.length; i++) {
      if (matchesDomain(h, SITE_PROFILES[i].domain)) {
        return SITE_PROFILES[i];
      }
    }
    return null;
  }

  function isEcNewsPage(hostnameOverride) {
    const host = hostnameOverride || (typeof location !== 'undefined' ? location.hostname : '');
    return Boolean(getProfileForHost(host));
  }

  function queryFirstValid(doc, selector, excludeClosest) {
    if (!doc || !selector) return null;
    const nodes = doc.querySelectorAll(selector);
    for (let i = 0; i < nodes.length; i++) {
      if (excludeClosest && nodes[i].closest(excludeClosest)) continue;
      return nodes[i];
    }
    return null;
  }

  function sanitizeCarouselChild(node, doc, baseUrl) {
    if (!node) return null;
    if (node.nodeType === Node.TEXT_NODE) {
      return doc.createTextNode(node.textContent);
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const tag = node.tagName.toUpperCase();
    if (tag !== 'DIV' && tag !== 'BUTTON' && tag !== 'IMG' && tag !== 'SPAN') {
      return null;
    }

    const cleanEl = doc.createElement(tag);
    if (node.classList && node.classList.length > 0) {
      const kept = [];
      for (let i = 0; i < node.classList.length; i++) {
        const cls = node.classList[i];
        if (PRESERVED_CLASSES.has(cls)) kept.push(cls);
      }
      if (kept.length > 0) {
        cleanEl.setAttribute('class', kept.join(' '));
      }
    }

    if (tag === 'IMG') {
      const src = getImageSrc(node, baseUrl);
      if (!src) return null;
      cleanEl.setAttribute('src', src);
      const alt = node.getAttribute('alt');
      if (alt) cleanEl.setAttribute('alt', alt.trim());
      cleanEl.setAttribute('loading', 'lazy');
      return cleanEl;
    }

    if (tag === 'BUTTON') {
      cleanEl.setAttribute('type', node.getAttribute('type') === 'submit' ? 'button' : (node.getAttribute('type') || 'button'));
      const ariaLabel = node.getAttribute('aria-label');
      if (ariaLabel) cleanEl.setAttribute('aria-label', ariaLabel);
    }

    for (let i = 0; i < node.childNodes.length; i++) {
      const child = sanitizeCarouselChild(node.childNodes[i], doc, baseUrl);
      if (child) cleanEl.appendChild(child);
    }

    return cleanEl;
  }

  function transformCarousels(root, doc, baseUrl) {
    if (!root || !root.querySelectorAll) return;
    const containers = root.querySelectorAll(CAROUSEL_SELECTOR);
    for (let i = 0; i < containers.length; i++) {
      const container = containers[i];
      if (!container.parentNode || !root.contains(container)) continue;

      const imgs = container.querySelectorAll('img');
      const seen = new Set();
      const uniqueImages = [];
      for (let j = 0; j < imgs.length; j++) {
        const src = getImageSrc(imgs[j], baseUrl);
        if (!src || seen.has(src)) continue;
        seen.add(src);
        uniqueImages.push({
          src,
          alt: (imgs[j].getAttribute('alt') || '').trim()
        });
      }

      if (uniqueImages.length < 2) continue;

      const carousel = doc.createElement('div');
      carousel.className = 'fr-carousel';

      const track = doc.createElement('div');
      track.className = 'fr-carousel-track';
      for (let j = 0; j < uniqueImages.length; j++) {
        const slide = doc.createElement('div');
        slide.className = 'fr-carousel-slide';
        const img = doc.createElement('img');
        img.setAttribute('src', uniqueImages[j].src);
        if (uniqueImages[j].alt) {
          img.setAttribute('alt', uniqueImages[j].alt);
        }
        img.setAttribute('loading', 'lazy');
        slide.appendChild(img);
        track.appendChild(slide);
      }
      carousel.appendChild(track);

      const prevBtn = doc.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'fr-carousel-prev';
      prevBtn.setAttribute('aria-label', 'Anterior');
      prevBtn.textContent = '\u2039';
      carousel.appendChild(prevBtn);

      const nextBtn = doc.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'fr-carousel-next';
      nextBtn.setAttribute('aria-label', 'Siguiente');
      nextBtn.textContent = '\u203A';
      carousel.appendChild(nextBtn);

      const footer = doc.createElement('div');
      footer.className = 'fr-carousel-footer';

      const dots = doc.createElement('div');
      dots.className = 'fr-carousel-dots';
      footer.appendChild(dots);

      const counter = doc.createElement('span');
      counter.className = 'fr-carousel-counter';
      counter.textContent = `1 / ${uniqueImages.length}`;
      footer.appendChild(counter);

      carousel.appendChild(footer);
      container.parentNode.replaceChild(carousel, container);
    }
  }

  function sanitizeNode(node, doc, baseUrl) {
    if (!node) return null;

    if (node.nodeType === Node.TEXT_NODE) {
      return doc.createTextNode(node.textContent);
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    if (node.classList && node.classList.contains('fr-carousel')) {
      return sanitizeCarouselChild(node, doc, baseUrl);
    }

    const igEmbed = global.FocusReaderExtractor?.createInstagramEmbed?.(node, doc);
    if (igEmbed) return igEmbed;

    const tag = node.tagName.toUpperCase();
    if (DROP_TAGS.has(tag)) return null;

    const style = node.getAttribute('style') || '';
    if (/display\s*:\s*none|visibility\s*:\s*hidden/i.test(style)) return null;

    const outTag = ALLOWED_TAGS.has(tag) ? tag : 'DIV';
    const cleanEl = doc.createElement(outTag);

    if (node.classList && node.classList.length > 0) {
      const kept = [];
      for (let i = 0; i < node.classList.length; i++) {
        const cls = node.classList[i];
        if (PRESERVED_CLASSES.has(cls)) kept.push(cls);
      }
      if (kept.length > 0) {
        cleanEl.setAttribute('class', kept.join(' '));
      }
    }

    if (outTag === 'A') {
      const href = node.getAttribute('href') || '';
      if (href && !/^\s*javascript:/i.test(href)) {
        cleanEl.setAttribute('href', resolveUrl(href, baseUrl));
        cleanEl.setAttribute('target', '_blank');
        cleanEl.setAttribute('rel', 'noopener noreferrer');
      }
    } else if (outTag === 'IMG') {
      const src = getImageSrc(node, baseUrl);
      if (!src) return null;
      cleanEl.setAttribute('src', src);
      const alt = node.getAttribute('alt');
      if (alt) cleanEl.setAttribute('alt', alt.trim());
      cleanEl.setAttribute('loading', 'lazy');
    } else if (outTag === 'TH' || outTag === 'TD') {
      const colspan = node.getAttribute('colspan');
      const rowspan = node.getAttribute('rowspan');
      if (colspan) cleanEl.setAttribute('colspan', colspan);
      if (rowspan) cleanEl.setAttribute('rowspan', rowspan);
    }

    for (let i = 0; i < node.childNodes.length; i++) {
      const child = sanitizeNode(node.childNodes[i], doc, baseUrl);
      if (child) cleanEl.appendChild(child);
    }

    if (
      outTag !== 'IMG' &&
      outTag !== 'BR' &&
      outTag !== 'HR' &&
      !cleanEl.textContent.trim() &&
      !cleanEl.querySelector('img')
    ) {
      return null;
    }

    return cleanEl;
  }

  function isKeyPointsRelatedLinks(kpEl) {
    if (!kpEl || !kpEl.querySelectorAll) return false;
    const items = kpEl.querySelectorAll('li');
    if (items.length === 0) return false;

    const isPrimiciasIntroList = !!(
      kpEl.matches &&
      kpEl.matches('ul.c-detail__list') &&
      kpEl.closest &&
      kpEl.closest('.c-detail__intro')
    );

    let nonEmptyCount = 0;
    for (let i = 0; i < items.length; i++) {
      const li = items[i];
      const liText = getInnerText(li);
      if (!liText) continue;
      nonEmptyCount++;

      const anchors = li.querySelectorAll('a[href]');
      let hasValidHref = false;
      let hasDominantLink = false;
      for (let j = 0; j < anchors.length; j++) {
        const rawHref = (anchors[j].getAttribute('href') || '').trim();
        if (!rawHref || rawHref === '#' || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) {
          continue;
        }
        hasValidHref = true;
        const aText = getInnerText(anchors[j]);
        if (aText && aText.length / liText.length >= 0.65) {
          hasDominantLink = true;
          break;
        }
      }
      if (!hasValidHref) return false;
      if (!isPrimiciasIntroList && !hasDominantLink) return false;
    }

    return nonEmptyCount > 0;
  }

  function buildKeyPointsElement(sourceEl, doc, defaultTitle) {
    if (!sourceEl || isKeyPointsRelatedLinks(sourceEl)) return null;
    const container = doc.createElement('div');
    container.className = 'fr-key-points';

    if (sourceEl.tagName === 'UL' || sourceEl.tagName === 'OL') {
      if (defaultTitle) {
        const h = doc.createElement('h3');
        h.textContent = defaultTitle;
        container.appendChild(h);
      }
      container.appendChild(sourceEl.cloneNode(true));
      return container;
    }

    const clone = sourceEl.cloneNode(true);
    if (defaultTitle && !clone.querySelector('h1, h2, h3, h4, strong')) {
      const h = doc.createElement('h3');
      h.textContent = defaultTitle;
      container.appendChild(h);
    }
    while (clone.firstChild) {
      container.appendChild(clone.firstChild);
    }
    return container;
  }

  function findHeroMedia(doc, profile, baseUrl, jsonLdHero) {
    if (profile && Array.isArray(profile.heroSelectors)) {
      for (let i = 0; i < profile.heroSelectors.length; i++) {
        const img = queryFirstValid(doc, profile.heroSelectors[i], profile.excludeTitleClosest);
        if (img) {
          const src = getImageSrc(img, baseUrl);
          if (src) {
            const figure = img.closest('figure');
            const captionEl = figure ? figure.querySelector('figcaption') : null;
            return {
              src,
              alt: (img.getAttribute('alt') || '').trim(),
              caption: captionEl ? getInnerText(captionEl) : ''
            };
          }
        }
      }
    }

    const ogImg = getMetaContent(doc, ['og:image', 'twitter:image']);
    const fallbackSrc = resolveUrl(ogImg, baseUrl) || jsonLdHero || '';
    if (fallbackSrc) {
      return { src: fallbackSrc, alt: '', caption: '' };
    }
    return null;
  }

  function bodyContainsImage(wrapper, targetSrc) {
    if (!wrapper || !targetSrc) return false;
    const stripQuery = (u) => String(u).split('?')[0];
    const targetNoQuery = stripQuery(targetSrc);
    const imgs = wrapper.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) {
      const src = imgs[i].getAttribute('src') || '';
      if (src === targetSrc || stripQuery(src) === targetNoQuery) {
        return true;
      }
    }
    return false;
  }

  function slugify(text, usedIds) {
    const base = String(text || '')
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

  function extract(doc) {
    const sourceDoc = doc || document;
    const baseUrl = sourceDoc.location ? sourceDoc.location.href : (typeof location !== 'undefined' ? location.href : '');
    let hostname = '';
    if (sourceDoc.location && sourceDoc.location.hostname) {
      hostname = sourceDoc.location.hostname;
    } else if (typeof location !== 'undefined') {
      hostname = location.hostname;
    }

    const profile = getProfileForHost(hostname);
    const ld = parseJsonLd(sourceDoc);

    const kickerEl = profile ? queryFirstValid(sourceDoc, profile.kickerSelector) : null;
    const kicker = (kickerEl ? getInnerText(kickerEl) : '') || ld.kicker || getMetaContent(sourceDoc, ['article:section']) || '';

    const titleEl = profile ? queryFirstValid(sourceDoc, profile.titleSelector, profile.excludeTitleClosest) : null;
    const title = (titleEl ? getInnerText(titleEl) : '') || ld.title || getMetaContent(sourceDoc, ['og:title', 'twitter:title']) || sourceDoc.title || 'Artículo sin título';

    const leadEl = profile ? queryFirstValid(sourceDoc, profile.leadSelector) : null;
    const lead = (leadEl ? getInnerText(leadEl) : '') || ld.lead || getMetaContent(sourceDoc, ['description', 'og:description']) || '';

    const bylineEl = profile ? queryFirstValid(sourceDoc, profile.bylineSelector) : null;
    const byline = ld.byline || (bylineEl ? getInnerText(bylineEl).slice(0, 120) : '') || getMetaContent(sourceDoc, ['author', 'article:author']) || '';

    const authorImgEl = profile ? queryFirstValid(sourceDoc, profile.authorImageSelector) : null;
    const domAuthorImg = authorImgEl ? getImageSrc(authorImgEl, baseUrl) : '';
    const authorImage = isValidAuthorImage(domAuthorImg)
      ? domAuthorImg
      : (isValidAuthorImage(ld.authorImage) ? ld.authorImage : '');

    const siteName = (profile && profile.siteName) || ld.siteName || getMetaContent(sourceDoc, ['og:site_name']) || normalizeHostname(hostname).replace(/^www\./, '');

    const bodyEl = profile ? queryFirstValid(sourceDoc, profile.bodySelector) : null;
    const bodyClone = bodyEl ? bodyEl.cloneNode(true) : sourceDoc.body.cloneNode(true);
    if (!bodyEl) {
      removeMatching(bodyClone, 'header, footer, nav');
    }
    const relatedCollector = { seen: new Set(), items: [] };
    let handledKeyPoints = false;

    if (profile) {
      if (profile.relatedSelector) {
        const relatedNodes = bodyClone.querySelectorAll(profile.relatedSelector);
        for (let i = 0; i < relatedNodes.length; i++) {
          collectRelatedLinksFromEl(relatedNodes[i], baseUrl, relatedCollector);
          relatedNodes[i].remove();
        }
      }
      removeMatching(bodyClone, profile.cleanSelector);
      if (typeof profile.customClean === 'function') {
        profile.customClean(bodyClone, relatedCollector, baseUrl);
      }
      if (profile.keyPointsSelector) {
        const inBodyKp = bodyClone.querySelector(profile.keyPointsSelector);
        if (inBodyKp) {
          handledKeyPoints = true;
          if (isKeyPointsRelatedLinks(inBodyKp)) {
            collectRelatedLinksFromEl(inBodyKp, baseUrl, relatedCollector);
            inBodyKp.remove();
          } else {
            const kpNode = buildKeyPointsElement(inBodyKp, sourceDoc, profile.keyPointsTitle);
            if (kpNode && inBodyKp.parentNode) {
              inBodyKp.parentNode.replaceChild(kpNode, inBodyKp);
            }
          }
        }
      }
    }
    removeAdLabels(bodyClone);
    transformCarousels(bodyClone, sourceDoc, baseUrl);

    const sanitizedBody = sanitizeNode(bodyClone, sourceDoc, baseUrl);
    const wrapper = sourceDoc.createElement('div');
    if (sanitizedBody) {
      wrapper.appendChild(sanitizedBody);
    }

    // Remove duplicate H1 if it matches title
    const firstH1 = wrapper.querySelector('h1');
    if (firstH1 && getInnerText(firstH1).toLowerCase() === title.toLowerCase()) {
      firstH1.remove();
    }

    // Prepend key points if it lived outside the body container
    if (profile && profile.keyPointsSelector && !handledKeyPoints && !wrapper.querySelector('.fr-key-points')) {
      const outsideKp = queryFirstValid(sourceDoc, profile.keyPointsSelector);
      if (outsideKp) {
        if (isKeyPointsRelatedLinks(outsideKp)) {
          collectRelatedLinksFromEl(outsideKp, baseUrl, relatedCollector);
        } else {
          const kpNode = buildKeyPointsElement(outsideKp, sourceDoc, profile.keyPointsTitle);
          const sanitizedKp = sanitizeNode(kpNode, sourceDoc, baseUrl);
          if (sanitizedKp) {
            wrapper.insertBefore(sanitizedKp, wrapper.firstChild);
          }
        }
      }
    }

    // Prepend hero image if not already in body and not equal to authorImage
    const hero = findHeroMedia(sourceDoc, profile, baseUrl, ld.heroImage);
    if (hero && hero.src && hero.src !== authorImage && !bodyContainsImage(wrapper, hero.src)) {
      const fig = sourceDoc.createElement('figure');
      fig.className = 'fr-hero-figure';
      const img = sourceDoc.createElement('img');
      img.setAttribute('src', hero.src);
      img.setAttribute('alt', hero.alt || title);
      img.setAttribute('loading', 'lazy');
      fig.appendChild(img);
      if (hero.caption) {
        const cap = sourceDoc.createElement('figcaption');
        cap.textContent = hero.caption;
        fig.appendChild(cap);
      }
      wrapper.insertBefore(fig, wrapper.firstChild);
    }

    const outline = buildOutlineAndIds(wrapper);
    appendRelatedReadsSection(wrapper, relatedCollector.items);
    const plainText = getInnerText(wrapper);
    const wordCount = plainText ? plainText.split(/\s+/).length : 0;
    const readingTimeMinutes = Math.max(1, Math.round(wordCount / 200));

    return {
      title,
      byline,
      authorImage,
      kicker,
      lead,
      siteName,
      lang: 'es',
      html: wrapper.innerHTML,
      outline,
      wordCount,
      readingTimeMinutes,
      isSelection: false,
      isEcNews: true
    };
  }

  global.FocusReaderEcNewsExtractor = {
    isEcNewsPage,
    extract
  };
})(window);
