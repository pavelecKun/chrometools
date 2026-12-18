/**
 * FocusReaderGlobalNewsExtractor
 * Dedicated article extractor for 46 global news, business, finance,
 * culture, and lifestyle outlets and media families.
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
    'fr-key-points', 'fr-hero-figure',
    'fr-carousel', 'fr-carousel-track', 'fr-carousel-slide',
    'fr-carousel-prev', 'fr-carousel-next', 'fr-carousel-footer',
    'fr-carousel-dots', 'fr-carousel-dot', 'fr-carousel-counter'
  ]);

  const GLOBAL_DOMAINS = [
    'reuters.com', 'apnews.com', 'bbc.com', 'bbc.co.uk', 'nytimes.com',
    'cnn.com', 'theguardian.com', 'foxnews.com', 'dailymail.co.uk',
    'lemonde.fr', 'infobae.com', 'huffpost.com', 'time.com', 'politico.com',
    'theintercept.com', 'fivethirtyeight.com', 'economist.com', 'bloomberg.com',
    'wsj.com', 'lesechos.fr', 'handelsblatt.com', 'business-standard.com',
    'forbes.com', 'hbr.org', 'businessinsider.com', 'fastcompany.com',
    'cnbc.com', 'marketwatch.com', 'economictimes.indiatimes.com',
    'economipedia.com', 'elblogsalmon.com', 'artnews.com', 'vanityfair.com',
    'openculture.com', 'smithsonianmag.com', 'elespanol.com', 'rollingstone.com',
    'variety.com', 'ew.com', 'pitchfork.com', 'billboard.com', 'vogue.com',
    'vogue.co.uk', 'fashionista.com', 'elle.com', 'gq.com'
  ];

  const SITE_NAMES = {
    'reuters.com': 'Reuters',
    'apnews.com': 'AP News',
    'bbc.com': 'BBC',
    'bbc.co.uk': 'BBC',
    'nytimes.com': 'The New York Times',
    'cnn.com': 'CNN',
    'theguardian.com': 'The Guardian',
    'foxnews.com': 'Fox News',
    'dailymail.co.uk': 'Daily Mail',
    'lemonde.fr': 'Le Monde',
    'infobae.com': 'Infobae',
    'huffpost.com': 'HuffPost',
    'time.com': 'TIME',
    'politico.com': 'POLITICO',
    'theintercept.com': 'The Intercept',
    'fivethirtyeight.com': 'FiveThirtyEight',
    'economist.com': 'The Economist',
    'bloomberg.com': 'Bloomberg',
    'wsj.com': 'The Wall Street Journal',
    'lesechos.fr': 'Les Echos',
    'handelsblatt.com': 'Handelsblatt',
    'business-standard.com': 'Business Standard',
    'forbes.com': 'Forbes',
    'hbr.org': 'Harvard Business Review',
    'businessinsider.com': 'Business Insider',
    'fastcompany.com': 'Fast Company',
    'cnbc.com': 'CNBC',
    'marketwatch.com': 'MarketWatch',
    'economictimes.indiatimes.com': 'The Economic Times',
    'economipedia.com': 'Economipedia',
    'elblogsalmon.com': 'El Blog Salmón',
    'artnews.com': 'ARTnews',
    'vanityfair.com': 'Vanity Fair',
    'openculture.com': 'Open Culture',
    'smithsonianmag.com': 'Smithsonian Magazine',
    'elespanol.com': 'El Español',
    'rollingstone.com': 'Rolling Stone',
    'variety.com': 'Variety',
    'ew.com': 'Entertainment Weekly',
    'pitchfork.com': 'Pitchfork',
    'billboard.com': 'Billboard',
    'vogue.com': 'Vogue',
    'vogue.co.uk': 'British Vogue',
    'fashionista.com': 'Fashionista',
    'elle.com': 'ELLE',
    'gq.com': 'GQ'
  };

  const GLOBAL_NOISE_SELECTOR = [
    '.OUTBRAIN', '.outbrain-module', '[id^="taboola-"]', '.taboola', '.taboola-container',
    'ins.adsbygoogle', '.adsbygoogle', '.ad-slot', '.ad-container', '.ad-wrapper',
    '.newsletter-signup', '.newsletter-box', '.social-share', '.share-buttons',
    '.related-articles', '.related-stories', '.comments-section', '#comments'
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
      if (!url) continue;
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
    const raw =
      imgEl.getAttribute('data-full-src') ||
      imgEl.getAttribute('data-src') ||
      imgEl.getAttribute('data-lazy-src') ||
      imgEl.getAttribute('src') ||
      pickFromSrcset(imgEl.getAttribute('srcset') || '');
    if (!raw) return '';
    const resolved = resolveUrl(raw, baseUrl);
    if (!resolved || /^data:image\/svg|^chrome-extension:|^moz-extension:/i.test(resolved)) return '';
    return resolved;
  }

  function isValidAuthorImage(url) {
    if (!url) return false;
    const lower = String(url).toLowerCase();
    if (lower.startsWith('data:image/svg')) return false;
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

  function extractInLanguage(val) {
    if (!val) return '';
    if (typeof val === 'string') return val.trim();
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) {
        const lang = extractInLanguage(val[i]);
        if (lang) return lang;
      }
      return '';
    }
    if (typeof val === 'object') {
      return String(val.alternateName || val.name || '').trim();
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
      siteName: '',
      inLanguage: ''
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
      hasType(n, [
        'NewsArticle',
        'ReportageNewsArticle',
        'Article',
        'BlogPosting',
        'Review',
        'OpinionNewsArticle'
      ])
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

    result.inLanguage = extractInLanguage(articleNode.inLanguage);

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

  const RELATED_PREFIX_RE = /^(Read\s+more|Related|See\s+also|Lea\s+tambi[ée]n|Te\s+puede\s+interesar|M[áa]s\s+noticias)\s*[:|]\s*/i;

  const INLINE_RELATED_SELECTOR = [
    '.injected-related-story',
    '.article-related-links',
    '.promote-related-post',
    '.cli-related-articles',
    '.desvio',
    '[data-testid="time-inline-recommended-stories"]',
    '[data-testid="marfeel-inline-recirc-wrapper"]',
    '.recirc-list__items',
    '.callout--group',
    '.related-posts',
    '.marfeel-recommender',
    '.article-related-artists'
  ].join(', ');

  function collectRelatedLinksFromEl(el, baseUrl, collector) {
    if (!el || !collector) return;
    if (!collector.seen) collector.seen = new Set();
    if (!collector.items) collector.items = [];
    if (collector.items.length >= 15) return;

    const links = el.tagName === 'A' ? [el] : el.querySelectorAll('a[href]');
    for (let i = 0; i < links.length; i++) {
      if (collector.items.length >= 15) break;
      const a = links[i];
      const rawHref = (a.getAttribute('href') || '').trim();
      if (!rawHref || rawHref === '#' || rawHref.startsWith('#') || /^javascript:/i.test(rawHref)) continue;
      const href = resolveUrl(rawHref, baseUrl);
      if (!href) continue;
      const text = getInnerText(a).replace(RELATED_PREFIX_RE, '').trim();
      if (text.length < 8) continue;
      if (collector.seen.has(href)) continue;
      collector.seen.add(href);
      collector.items.push({ href, text });
    }
  }

  function appendRelatedReadsSection(wrapper, items) {
    if (!wrapper || !Array.isArray(items) || items.length === 0) return;
    const doc = wrapper.ownerDocument || document;
    const section = doc.createElement('section');
    section.className = 'fr-related-reads';

    const titleEl = doc.createElement('div');
    titleEl.className = 'fr-related-reads-title';
    titleEl.textContent = 'Sugerencias de lectura';

    const listEl = doc.createElement('ul');
    listEl.className = 'fr-related-reads-list';

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || !item.href || !item.text) continue;
      const li = doc.createElement('li');
      const a = doc.createElement('a');
      a.setAttribute('href', item.href);
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      a.textContent = item.text;
      li.appendChild(a);
      listEl.appendChild(li);
    }

    if (!listEl.children.length) return;
    section.appendChild(titleEl);
    section.appendChild(listEl);
    wrapper.appendChild(section);
  }

  function removeMatching(root, selector) {
    if (!root || !selector) return;
    const nodes = root.querySelectorAll(selector);
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const className = typeof el.className === 'string' ? el.className : (el.getAttribute('class') || '');
      const classAndId = `${className} ${el.id || ''}`;
      if (/paywall/i.test(classAndId)) {
        const paragraphs = el.querySelectorAll('p');
        if (paragraphs.length >= 2) {
          let totalChars = 0;
          for (let j = 0; j < paragraphs.length; j++) {
            totalChars += getInnerText(paragraphs[j]).length;
            if (totalChars >= 200) break;
          }
          if (totalChars >= 200) continue;
        }
      }
      el.remove();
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

  const PROFILES = [
    {
      name: 'Conde Nast',
      domains: ['vanityfair.com', 'pitchfork.com', 'vogue.com', 'vogue.co.uk', 'gq.com'],
      kicker: '.rubric__name',
      lead: '.ContentHeaderDek, .SplitScreenContentHeaderDekDown, .RibbonDek',
      hero: '.ContentHeaderLeadAsset, .SplitScreenContentHeaderLeadWrapper',
      body: '.BodyWrapper.article__body, .body__inner-container',
      cleanSelector: [
        '.paywall-modal', '.paywall-bar', '.body__inline-barrier',
        '.PaywallInlineBarrierWrapper', '.consumer-marketing-unit', '.ad__slot',
        '.AdWrapper', '.ad-stickyhero', '.recirc-most-popular-wrapper',
        '.recirc-list__items', '.OverlaySummaryItemWrapper', '.callout--group',
        '.asset-embed', '.product-offer', '.UnifiedProductCardWrapper',
        '.ProductSummaryWrapper'
      ].join(', ')
    },
    {
      name: 'Penske/PMC',
      domains: ['artnews.com', 'rollingstone.com', 'variety.com', 'billboard.com'],
      kicker: '.article-kicker',
      lead: '.article-excerpt',
      hero: '.featured-image figure.o-figure',
      body: '.a-content',
      cleanSelector: [
        '.pmc-paywall-gate', '.pmc-paywall-banner', '.pmc-paywall-modal',
        '.trinityAudioPlaceholder', '.trinity-audio', '.admz',
        '.pmc-adm-boomerang-pub-div', '.pmc-admiral', '.article-related-links',
        '.injected-related-story', '.brands-most-popular', '.recirculation-modules',
        '.trending-stories-widget', '.article-related-artists', '.social-share',
        '.newsletter', '.OUTBRAIN', '.article-tags', '.o-comments-link'
      ].join(', ')
    },
    {
      name: 'Hearst',
      domains: ['elle.com'],
      hero: '.content-lead',
      body: '.article-body-content',
      cleanSelector: [
        '[data-embed="watch-next"]', '.oop-ad', '.ad-container',
        '.footer-social-button-group-side-panel',
        '[data-theme-key="action-toolbar-save-button"]'
      ].join(', ')
    },
    {
      name: 'BBC',
      domains: ['bbc.com', 'bbc.co.uk'],
      body: 'main article, article',
      cleanSelector: [
        '[data-component="ad-slot"]', '[data-testid="ad-unit"]',
        '[data-component="tag-list-block"]', '[data-component="video-block"]',
        '[data-testid="google_preferred"]'
      ].join(', ')
    },
    {
      name: 'CNN',
      domains: ['cnn.com'],
      kicker: '.headline__kicker',
      title: 'h1[data-editable="headlineText"], h1',
      authorImage: '.byline__author img.byline__image',
      body: '.article__content-container, .article__content',
      cleanSelector: [
        '.action-bar', '.vossi-action-bar', '.follow-topics-bar',
        '[data-uri*="social-share"]', '.video-resource', '.ad-feedback-link-container'
      ].join(', ')
    },
    {
      name: 'The Guardian',
      domains: ['theguardian.com'],
      kicker: 'a.content__label__link',
      lead: '[data-gu-name="standfirst"] p',
      hero: '[data-gu-name="media"] figure',
      body: '#maincontent .article-body-commercial-selector',
      cleanSelector: [
        'gu-island', '.js-ad-slot', '.ad-slot-container',
        '[data-print-layout="hide"]', '[data-gu-name="right-column"]'
      ].join(', ')
    },
    {
      name: 'Fox News',
      domains: ['foxnews.com'],
      kicker: '.eyebrow a',
      lead: 'h2.sub-headline',
      authorImage: '.author-byline .author-headshot img',
      body: '.article-body',
      cleanSelector: [
        '.featured-video', '.video-container', '.ad-container', '.ad.gam',
        '.article-social', '.author-bio', '.related-topics', '.item-newsletter',
        'hedgehog-comment-embed'
      ].join(', ')
    },
    {
      name: 'Daily Mail',
      domains: ['dailymail.co.uk'],
      title: 'h1.article-page-headline',
      keyPoints: 'ul.mol-bullets-with-font li',
      body: '#js-article-text',
      cleanSelector: [
        '.banner-adverts', 'ad-slot', '.taboola', '.googleAds',
        '.mol-fe-new-bar-js', '[class*="stickyShareContainer"]', '.stickySocialLogos',
        '.moduleFull.mol-video', '.most-watched-videos-lazy-container', '.puff',
        '.linkButtonRow', '.wideCommentAdvert', '.reader-comments'
      ].join(', ')
    },
    {
      name: 'Infobae',
      domains: ['infobae.com'],
      kicker: 'a.article-section-tag',
      lead: 'h2.article-subheadline',
      authorImage: '.byline-author-image',
      body: 'article .body-article, .body-article',
      cleanSelector: [
        '.ai-tools', '#ai-tool-listen', '.sharebar-container',
        '.byline-follow-seguir', '.ad-wrapper', '.arcad', '.marfeel-recommender',
        '.body-share-note', '.article-tags-container', '.article-breadcrumb-follow-icon'
      ].join(', ')
    },
    {
      name: 'HuffPost',
      domains: ['huffpost.com'],
      lead: '.dek p',
      authorImage: '.headshot__img img',
      body: 'section.entry__content-list',
      cleanSelector: [
        '.cli-advertisement', '.ad-spot--gam', '.connatix-wrapper', '.share-bar',
        '.social-buttons', '.support-huffpost-loading', '.cli-related-articles',
        '.entry__tags', '.newsletter--inline', '.taboola-container',
        '.outbrain-module', '.OUTBRAIN'
      ].join(', ')
    },
    {
      name: 'TIME',
      domains: ['time.com'],
      title: 'h1#intro-section, h1',
      body: 'article, main',
      cleanSelector: [
        '[data-testid*="marfeel"]',
        '[data-testid="time-article-actions-newsletter-slot"]',
        '.inline-ad-wrapper', '.bg-warm-grey-ads',
        '[data-testid="inline-video-wrapper"]'
      ].join(', ')
    },
    {
      name: 'The Intercept',
      domains: ['theintercept.com'],
      kicker: '.column-header__author',
      title: 'h1.post__title, h1',
      authorImage: '.article-byline__avatar img',
      hero: 'figure.wp-block-ft-photo',
      body: '.entry-content__content, .entry-content',
      cleanSelector: [
        '#article-social-share--donate-desktop', '.sticky-sidebar__donate',
        '#share-menu', '.promote-related-post', '.newsletter-embed',
        '.newsletter-shortcode', '.most-read', '.related-posts', '.emailwall'
      ].join(', ')
    },
    {
      name: 'Les Echos',
      domains: ['lesechos.fr'],
      authorImage: 'div.flex.-space-x-2 picture img',
      body: 'div.typography-content.my-inarticle, article',
      cleanSelector: [
        '.article-paywall', '.adBanner', '.ad-banner', '.ad-box',
        '.deprecated-newsletter'
      ].join(', ')
    },
    {
      name: 'Handelsblatt',
      domains: ['handelsblatt.com'],
      kicker: 'app-header-content-kicker',
      title: 'hmg-headline, h1',
      lead: 'app-header-content-lead-text, hmg-lead-text',
      keyPoints: 'app-ai-summary li, app-ai-summary p',
      body: 'app-storyline-elements, article',
      cleanSelector: [
        'app-special-advertisement', 'app-advertisement',
        'app-static-advertisements', 'app-storyline-advertisement',
        'app-toolbar-audio-controls', 'app-paywall', 'hmg-paywall',
        'app-outbrain', 'app-related-content-teaser-group',
        'app-commercial-teaser-group'
      ].join(', ')
    },
    {
      name: 'HBR',
      domains: ['hbr.org'],
      kicker: 'span.Gxatoa_headline-topic',
      lead: 'p._4nZYCa_dek-byline-content',
      keyPoints: 'div.yt85fq_summary .oECGIa_summary-text, div.yt85fq_summary li',
      authorImage: '.yt85fq_author img.XkRYkq_author-picture',
      hero: 'div.yt85fq_hero-image',
      body: 'div.yt85fq_content, article',
      cleanSelector: [
        '#executive-banner', '.yt85fq_top-utils', '.yt85fq_primary-ad-container',
        '.ad-container', '.f6hLha_paywall', '.paywall-creative-container',
        '.persistent-banner', '.yt85fq_bottom-related-topics'
      ].join(', ')
    },
    {
      name: 'Business Insider',
      domains: ['businessinsider.com'],
      authorImage: '.post-bottom-authors img.author-profile-image',
      hero: 'div.post-hero',
      body: 'section.post-story-body-content, section.post-body-content',
      cleanSelector: [
        '.follow-button', '.in-post-sticky', '.ad-callout-wrapper',
        '.dynamic-module', '.newsletter-dynamic', '.preferred-sources-module',
        '.inline-backup-paywall', '.trending-bar-section'
      ].join(', ')
    },
    {
      name: 'CNBC',
      domains: ['cnbc.com'],
      kicker: 'a.ArticleHeader-eyebrow',
      title: 'h1.ArticleHeader-headline',
      keyPoints: '[data-test="keyPoints-1"] li, .RenderKeyPoints-keyPoints li',
      authorImage: 'img.Author-authorPortrait',
      body: '[data-test="articleBody-2"], .ArticleBody-articleBody',
      cleanSelector: [
        '.WatchLive-container', '.ArticleBody-extraData',
        '#RegularArticle-RelatedQuotes', '.RelatedQuotes-relatedQuotes',
        '.HighlightShare-hidden', '.TopBanner-container'
      ].join(', ')
    },
    {
      name: 'El Espanol / El Cultural',
      domains: ['elespanol.com'],
      kicker: '.article-header__kicker, .kicker, .article-header__section a',
      title: 'h1.article-header__heading, h1',
      lead: '.article-header__subtitle, h2.subtitle',
      body: '.article-body__content, .article-body, article',
      cleanSelector: [
        '.ad-slot', '.adv', '.paywall', '.newsletter-box',
        '.related-news', '.social-share', '.article-tags', '.taboola-container'
      ].join(', ')
    },
    {
      name: 'Open Culture',
      domains: ['openculture.com'],
      kicker: '.cat-links a, .entry-categories a',
      title: 'h1.entry-title, .post h2 a, .post h1, h1',
      body: '.post .entry, div.entry, .entry-content',
      cleanSelector: [
        '.sharedaddy', '.jp-relatedposts', '.yarpp-related',
        '.ad-container', '.adsense', '.newsletter-signup',
        '.oc-center-da', '.da_bottom', '.a2a_block', '.addtoany_shortcode',
        '.pagination', '.begbox', '[data-fuse]'
      ].join(', '),
      customClean(bodyClone, relatedCollector, baseUrl) {
        const paragraphs = Array.from(bodyClone.querySelectorAll('p'));
        for (let i = 0; i < paragraphs.length; i++) {
          const p = paragraphs[i];
          if (!bodyClone.contains(p)) continue;
          const text = getInnerText(p);
          if (/^related\s+content\s*:?$/i.test(text)) {
            let sib = p.nextElementSibling;
            while (sib && sib.tagName === 'P') {
              const nextSib = sib.nextElementSibling;
              const links = Array.from(sib.querySelectorAll('a[href]'));
              if (links.length === 0) break;
              const sibText = getInnerText(sib);
              const linkTextLen = links.reduce((sum, a) => sum + getInnerText(a).length, 0);
              if (sibText.length - linkTextLen > 40) break;
              if (relatedCollector) {
                collectRelatedLinksFromEl(sib, baseUrl, relatedCollector);
              }
              sib.remove();
              sib = nextSib;
            }
            p.remove();
            continue;
          }
          if (!text && !p.querySelector('img, video, iframe, audio, svg, canvas, object, embed')) {
            p.remove();
          }
        }
      }
    },
    {
      name: 'El Blog Salmon',
      domains: ['elblogsalmon.com'],
      kicker: '.article-category a, .kicker',
      title: 'h1.article-title, h1',
      lead: '.article-subtitle, .article-lead',
      body: '.article-content, .blob, .post-content, article',
      cleanSelector: [
        '.ad-container', '.m-ad', '.article-social',
        '.article-tags', '.related-articles', '.newsletter-box'
      ].join(', ')
    },
    {
      name: 'Business Standard',
      domains: ['business-standard.com'],
      kicker: '.story-cat, .breadcrumb a',
      title: 'h1.story-title, h1',
      lead: '.story-subtitle, .p-summary',
      body: '.story-content, .p-story, #story_content, article',
      cleanSelector: [
        '.ad-slot', '.ads-box', '.related-stories',
        '.share-icons', '.subscribe-banner', '.taboola', '.outbrain'
      ].join(', ')
    },
    {
      name: 'Economic Times',
      domains: ['economictimes.indiatimes.com'],
      kicker: '.artCat, .breadcrumb a',
      title: 'h1.artTitle, h1',
      lead: '.artSyn, .summary',
      body: '.artText, .article_content, article',
      cleanSelector: [
        '.adBox', '.ad_box', '.mgid', '.taboola', '.outbrain',
        '.social_share', '.related_stories', '.prime_banner', '.paywall'
      ].join(', ')
    },
    {
      name: 'Reuters',
      domains: ['reuters.com'],
      body: '[data-testid="ArticleBody"], article [itemprop="articleBody"], article, main',
      authorImageSelector: '[data-testid="AuthorByline"] img, img[src*="resizer/v2"][src*="height=60"], img[src*="reuters"][src*="width=60"]',
      bylineSelector: '[data-testid="AuthorByline"] a[href*="/authors/"], a[href*="/authors/"]',
      cleanSelector: '[data-testid="AuthorByline"], [data-testid*="Trust"], [data-testid*="Licensing"], [data-testid*="Promo"], [data-testid*="Share"], [data-testid*="ad-"], [class*="trust-principles"], [class*="licensing"]',
      customClean(bodyClone) {
        const textNodes = Array.from(bodyClone.querySelectorAll('p, span, div'));
        for (let i = 0; i < textNodes.length; i++) {
          const el = textNodes[i];
          if (!bodyClone.contains(el)) continue;
          const text = getInnerText(el);
          if (
            /^(exclusive|thomson\s+reuters|purchase\s+licensing\s+rights)$/i.test(text) ||
            /^our\s+standards:\s*the\s+thomson\s+reuters\s+trust\s+principles/i.test(text)
          ) {
            el.remove();
          }
        }
        const blockNodes = Array.from(bodyClone.querySelectorAll('div, p'));
        for (let i = 0; i < blockNodes.length; i++) {
          const el = blockNodes[i];
          if (!bodyClone.contains(el)) continue;
          if (el.querySelector('a[href*="/authors/"], a[href*="trust-principles.html"]')) {
            el.remove();
          }
        }
      }
    },
    {
      name: 'AP News',
      domains: ['apnews.com'],
      body: '.RichTextStoryBody, .Article, article [itemprop="articleBody"], article, main',
      authorImageSelector: '.Page-authors img, [class*="Author"] img, img[src*="dims.apnews.com"][src*="resize/100x100"], img[src*="dims.apnews.com"][src*="resize/60x60"]',
      cleanSelector: '.Page-actions, [class*="Share"], [class*="SocialShare"], [class*="Comments"], img[src*="veifora-comment-icon"], [class*="Page-authors"], [class*="AuthorBio"]',
      customClean(bodyClone) {
        const imgs = Array.from(bodyClone.querySelectorAll('img'));
        for (let i = 0; i < imgs.length; i++) {
          const img = imgs[i];
          if (!bodyClone.contains(img)) continue;
          const alt = (img.getAttribute('alt') || '').trim();
          const src = (img.getAttribute('src') || img.getAttribute('data-src') || '').trim();
          const attrW = parseInt(img.getAttribute('width'), 10);
          const isSmallWidth = (attrW > 0 && attrW <= 120) || (img.width > 0 && img.width <= 120);
          if (
            /^comments$/i.test(alt) ||
            /veifora-comment-icon/i.test(src) ||
            /resize\/(?:60x60|100x100)/i.test(src) ||
            isSmallWidth
          ) {
            img.remove();
          }
        }

        const links = Array.from(bodyClone.querySelectorAll('a'));
        for (let i = 0; i < links.length; i++) {
          const a = links[i];
          if (!bodyClone.contains(a)) continue;
          const href = a.getAttribute('href') || '';
          const text = getInnerText(a);
          if (
            /newsroom\.ap\.org\/editorial-photos-videos/i.test(href) ||
            /^license\s+this\s+photo$/i.test(text)
          ) {
            a.remove();
          }
        }

        const lists = Array.from(bodyClone.querySelectorAll('ul'));
        for (let i = 0; i < lists.length; i++) {
          const ul = lists[i];
          if (!bodyClone.contains(ul)) continue;
          const text = getInnerText(ul);
          const hasShareText = /facebook/i.test(text) && (/copy\s+link/i.test(text) || /bluesky/i.test(text) || /flipboard/i.test(text));
          const hasShareLinks = Boolean(ul.querySelector('a[href*="facebook.com/dialog/share"], a[href*="twitter.com/intent/tweet"]'));
          if (hasShareText || hasShareLinks) {
            ul.remove();
          }
        }

        const containers = Array.from(bodyClone.querySelectorAll('div, p'));
        for (let i = 0; i < containers.length; i++) {
          const el = containers[i];
          if (!bodyClone.contains(el)) continue;
          const text = getInnerText(el);
          if (/^share$/i.test(text) || /^(twitter\s+mailto|mailto)$/i.test(text)) {
            el.remove();
            continue;
          }
          const elLinks = Array.from(el.querySelectorAll('a'));
          if (elLinks.length > 0) {
            const allTwitterOrMailto = elLinks.every((link) => {
              const h = link.getAttribute('href') || '';
              return /twitter\.com\//i.test(h) || /^mailto:/i.test(h);
            });
            const hasTwitter = elLinks.some((link) => /twitter\.com\//i.test(link.getAttribute('href') || ''));
            const hasMailto = elLinks.some((link) => /^mailto:/i.test(link.getAttribute('href') || ''));
            if (allTwitterOrMailto && hasTwitter && hasMailto) {
              const linkTextLen = elLinks.reduce((sum, link) => sum + getInnerText(link).length, 0);
              if (text.replace(/\s+/g, '').length <= linkTextLen) {
                el.remove();
              }
            }
          }
        }
      }
    },
    {
      name: 'Smithsonian Magazine',
      domains: ['smithsonianmag.com'],
      kicker: '.longform-header-container .series-tag a, .article-header .series-tag a, .category-label',
      title: 'article.longform-article h1.headline, h1.headline, h1',
      lead: 'article.longform-article h2.tagline, h2.article-tagline, .subtitle',
      byline: '.article-header .author-box .author a, .article-header .author-box .photographer a, .author-box .author-name a',
      authorImage: '.footer-author-box .author-headshot img, .author-headshot img',
      hero: 'figure.lead-article-image, .longform-header-container .desktop-heading img',
      body: '.articleWrap[data-article-body], [data-article-body], .article-body, .article__body, .article-content',
      skipHeroIfBodyHasImages: true,
      cleanSelector: '.article-header, .ad-wrapper, .ad-container, .ad-slot, .share-control, .in-article-newsletter, .dianomi_context, .tag-list, .footer-author-box, .articleRight',
      customClean(bodyClone, relatedCollector, baseUrl) {
        const relatedNodes = Array.from(bodyClone.querySelectorAll('#id_related_pages, .widget-related-articles'));
        for (let i = 0; i < relatedNodes.length; i++) {
          if (relatedCollector) {
            collectRelatedLinksFromEl(relatedNodes[i], baseUrl, relatedCollector);
          }
          relatedNodes[i].remove();
        }
      }
    }
  ];

  const GENERIC_FALLBACK_PROFILE = {
    name: 'Global Fallback',
    kicker: '[data-testid="kicker"], .kicker, .eyebrow, .article-kicker',
    title: 'h1',
    lead: '[data-testid="standfirst"], .standfirst, .article-dek, .subheadline, .subtitle',
    body: 'article [itemprop="articleBody"], [itemprop="articleBody"], main article, article .article-body, article .entry-content, article, main',
    cleanSelector: [
      '[data-testid="ad-unit"]', '[data-component="ad-slot"]', '.ad-wrapper',
      '.paywall', '.paywall-banner', '.newsletter-module', '.related-links',
      '.social-share', '.share-bar', '.OUTBRAIN', '[id^="taboola-"]'
    ].join(', ')
  };

  function getMatchedDomain(hostname) {
    const h = normalizeHostname(hostname);
    if (!h) return '';
    for (let i = 0; i < GLOBAL_DOMAINS.length; i++) {
      if (matchesDomain(h, GLOBAL_DOMAINS[i])) {
        return GLOBAL_DOMAINS[i];
      }
    }
    return '';
  }

  function getProfileForHost(hostname) {
    const h = normalizeHostname(hostname);
    if (!h) return null;
    for (let i = 0; i < PROFILES.length; i++) {
      const profile = PROFILES[i];
      for (let j = 0; j < profile.domains.length; j++) {
        if (matchesDomain(h, profile.domains[j])) {
          return profile;
        }
      }
    }
    if (getMatchedDomain(h)) {
      return GENERIC_FALLBACK_PROFILE;
    }
    return null;
  }

  function isGlobalNewsPage(hostnameOverride) {
    const host = hostnameOverride || (typeof location !== 'undefined' ? location.hostname : '');
    return Boolean(getMatchedDomain(host));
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

  function pickBestBodyElement(doc, bodySelector) {
    if (!doc || !bodySelector) return null;
    const selectors = String(bodySelector)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    let bestEl = null;
    let bestScore = -1;

    for (let s = 0; s < selectors.length; s++) {
      const sel = selectors[s];
      const isGeneric = /^(main|article)$/i.test(sel);
      let nodes;
      try {
        nodes = doc.querySelectorAll(sel);
      } catch (_) {
        continue;
      }

      let specificBestEl = null;
      let specificBestScore = -1;

      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (el.closest('nav, header, footer, aside, .main-hero, .longform-header-container')) {
          continue;
        }
        const textLen = getInnerText(el).length;
        const imgCount = el.querySelectorAll('img').length;
        const score = textLen + imgCount * 250;

        if (!isGeneric && (textLen >= 300 || imgCount >= 3) && score > specificBestScore) {
          specificBestScore = score;
          specificBestEl = el;
        }

        if (score > bestScore) {
          bestScore = score;
          bestEl = el;
        }
      }

      if (specificBestEl) {
        return specificBestEl;
      }
    }

    return bestEl;
  }

  function sanitizeNode(node, doc, baseUrl) {
    if (!node) return null;

    if (node.nodeType === Node.TEXT_NODE) {
      return doc.createTextNode(node.textContent);
    }

    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const tag = node.tagName.toUpperCase();
    if (tag === 'DIV' && node.classList && node.classList.contains('fr-carousel')) {
      return node.cloneNode(true);
    }
    const igEmbed = global.FocusReaderExtractor?.createInstagramEmbed?.(node, doc);
    if (igEmbed) return igEmbed;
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

  function buildKeyPointsFromNodes(nodes, doc, defaultTitle) {
    if (!nodes || nodes.length === 0) return null;

    if (nodes.length === 1 && (nodes[0].tagName === 'UL' || nodes[0].tagName === 'OL' || nodes[0].tagName === 'DIV' || nodes[0].tagName === 'SECTION')) {
      const sourceEl = nodes[0];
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

    const container = doc.createElement('div');
    container.className = 'fr-key-points';
    if (defaultTitle) {
      const h = doc.createElement('h3');
      h.textContent = defaultTitle;
      container.appendChild(h);
    }

    let listEl = null;
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!getInnerText(node)) continue;
      if (node.tagName === 'LI') {
        if (!listEl) {
          listEl = doc.createElement('ul');
          container.appendChild(listEl);
        }
        listEl.appendChild(node.cloneNode(true));
      } else {
        listEl = null;
        container.appendChild(node.cloneNode(true));
      }
    }

    return getInnerText(container) ? container : null;
  }

  function findHeroMedia(doc, profile, baseUrl, jsonLdHero) {
    if (profile && profile.hero) {
      const el = queryFirstValid(doc, profile.hero, profile.excludeTitleClosest);
      if (el) {
        const img = el.tagName === 'IMG' ? el : el.querySelector('img');
        if (img) {
          const src = getImageSrc(img, baseUrl);
          if (src) {
            const figure = img.closest('figure') || (el.tagName === 'FIGURE' ? el : null);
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

  function normalizeImageCompareKey(url) {
    if (!url) return '';
    const raw = String(url).trim();
    if (!raw) return '';

    const tail = raw.replace(/^https?:\/\//i, '');
    const embeddedRaw = tail.match(/https?:\/\/.+/i);
    if (embeddedRaw) {
      let inner = embeddedRaw[0];
      try {
        inner = decodeURIComponent(inner);
      } catch (e) {}
      return inner.split(/[?#]/)[0];
    }

    const embeddedEncoded = raw.match(/https?%3A%2F%2F[^&#\s]+/i);
    if (embeddedEncoded) {
      try {
        const decoded = decodeURIComponent(embeddedEncoded[0]);
        return decoded.split(/[?#]/)[0];
      } catch (e) {}
    }

    try {
      const parsed = new URL(raw, 'https://example.invalid');
      return parsed.pathname
        .replace(/\/(?:fit-in|resize|crop)\/\d+x\d+[^/]*/gi, '')
        .replace(/\/\d+x\d+(?=\/|$)/g, '')
        .replace(/-\d+x\d+(?=\.[a-z0-9]+$)/i, '')
        .replace(/\/+/g, '/');
    } catch (e) {
      return raw.split(/[?#]/)[0];
    }
  }

  function bodyContainsImage(wrapper, targetSrc) {
    if (!wrapper || !targetSrc) return false;
    const stripQuery = (u) => String(u).split('?')[0];
    const targetNoQuery = stripQuery(targetSrc);
    const targetKey = normalizeImageCompareKey(targetSrc);
    const imgs = wrapper.querySelectorAll('img');
    for (let i = 0; i < imgs.length; i++) {
      const src = imgs[i].getAttribute('src') || '';
      if (
        src === targetSrc ||
        stripQuery(src) === targetNoQuery ||
        (targetKey && normalizeImageCompareKey(src) === targetKey)
      ) {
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

  function detectLanguage(doc, ld) {
    const htmlLang = doc && doc.documentElement
      ? (doc.documentElement.getAttribute('lang') || doc.documentElement.lang || '').trim()
      : '';
    const raw = htmlLang || (ld && ld.inLanguage) || getMetaContent(doc, ['og:locale', 'content-language']) || 'en';
    const primary = String(raw).trim().toLowerCase().split(/[-_]/)[0];
    return primary || 'en';
  }

  const CAROUSEL_SELECTOR = [
    '.Carousel', '[class*="Carousel"]', '.Gallery', '.wp-block-gallery',
    '.pmc-gallery', '.swiper-wrapper', '.slick-track',
    '[data-component="gallery-block"]'
  ].join(', ');

  function isIgnoredCarouselImage(img, src) {
    if (!src) return true;
    const lower = src.toLowerCase();
    if (
      /veifora-comment-icon/.test(lower) ||
      /(?:^|\/|[_=])(?:60x60|100x100)(?:[/?#&.]|$)/.test(lower) ||
      /resize\/(?:60x60|100x100)/.test(lower) ||
      /[?&](?:width|height)=(?:60|100)(?:&|$)/.test(lower) ||
      /(?:1x1|spacer|blank|placeholder|avatar)/.test(lower) ||
      /^data:image\/gif;base64/.test(lower)
    ) {
      return true;
    }
    const cls = (img.getAttribute('class') || '').toLowerCase();
    const alt = (img.getAttribute('alt') || '').toLowerCase();
    if (/\b(?:avatar|icon|placeholder)\b/.test(cls) || /\b(?:avatar|icon|placeholder)\b/.test(alt)) {
      return true;
    }
    const attrW = parseInt(img.getAttribute('width'), 10);
    const attrH = parseInt(img.getAttribute('height'), 10);
    if ((attrW > 0 && attrW <= 120) || (attrH > 0 && attrH <= 120)) {
      return true;
    }
    return false;
  }

  function extractCaptionForImage(img, figureEl) {
    const fig = figureEl || (img && img.closest ? img.closest('figure') : null);
    if (!fig) return '';
    const figcaption = fig.querySelector('figcaption');
    if (!figcaption) return '';
    const text = getInnerText(figcaption);
    if (!text || /license this photo/i.test(text)) return '';
    return text;
  }

  function buildCarousel(slidesData, doc) {
    const carousel = doc.createElement('div');
    carousel.className = 'fr-carousel';

    const track = doc.createElement('div');
    track.className = 'fr-carousel-track';

    for (let j = 0; j < slidesData.length; j++) {
      const item = slidesData[j];
      const slide = doc.createElement('div');
      slide.className = 'fr-carousel-slide';
      if (item.caption) {
        slide.setAttribute('data-caption', item.caption);
      }
      const imgEl = doc.createElement('img');
      imgEl.setAttribute('src', item.src);
      imgEl.setAttribute('loading', 'lazy');
      slide.appendChild(imgEl);
      track.appendChild(slide);
    }

    const prevBtn = doc.createElement('button');
    prevBtn.setAttribute('type', 'button');
    prevBtn.className = 'fr-carousel-prev';
    prevBtn.setAttribute('aria-label', 'Foto anterior');

    const nextBtn = doc.createElement('button');
    nextBtn.setAttribute('type', 'button');
    nextBtn.className = 'fr-carousel-next';
    nextBtn.setAttribute('aria-label', 'Siguiente foto');

    const footer = doc.createElement('div');
    footer.className = 'fr-carousel-footer';

    const dots = doc.createElement('div');
    dots.className = 'fr-carousel-dots';

    const counter = doc.createElement('span');
    counter.className = 'fr-carousel-counter';
    counter.textContent = `1 / ${slidesData.length}`;

    footer.appendChild(dots);
    footer.appendChild(counter);

    carousel.appendChild(track);
    carousel.appendChild(prevBtn);
    carousel.appendChild(nextBtn);
    carousel.appendChild(footer);

    return carousel;
  }

  function extractGalleryChildSlide(el, resolvedBaseUrl) {
    if (!el || !el.tagName) return null;
    if (el.classList && el.classList.contains('fr-carousel')) return null;

    const tag = el.tagName.toUpperCase();
    if (tag === 'IMG') {
      const src = getImageSrc(el, resolvedBaseUrl);
      if (isIgnoredCarouselImage(el, src)) return null;
      return { src, caption: extractCaptionForImage(el, null) };
    }

    if (tag === 'FIGURE') {
      const imgs = Array.from(el.querySelectorAll('img'));
      const validImgs = imgs.filter((img) => !isIgnoredCarouselImage(img, getImageSrc(img, resolvedBaseUrl)));
      if (validImgs.length !== 1) return null;
      const img = validImgs[0];
      const src = getImageSrc(img, resolvedBaseUrl);
      return { src, caption: extractCaptionForImage(img, el) };
    }

    if (tag === 'DIV' || tag === 'P') {
      if (el.querySelector('.fr-carousel')) return null;
      const imgs = Array.from(el.querySelectorAll('img'));
      const validImgs = imgs.filter((img) => !isIgnoredCarouselImage(img, getImageSrc(img, resolvedBaseUrl)));
      if (validImgs.length !== 1) return null;
      const text = getInnerText(el);
      if (text.length >= 220) return null;
      const img = validImgs[0];
      const src = getImageSrc(img, resolvedBaseUrl);
      return { src, caption: extractCaptionForImage(img, null) };
    }

    return null;
  }

  function groupConsecutiveGalleryRun(container, run, doc) {
    const seenUrls = new Set();
    const slidesData = [];
    for (let i = 0; i < run.length; i++) {
      const { slide } = run[i];
      if (!seenUrls.has(slide.src)) {
        seenUrls.add(slide.src);
        slidesData.push(slide);
      }
    }
    if (slidesData.length < 3) return;
    const carousel = buildCarousel(slidesData, doc);
    container.insertBefore(carousel, run[0].el);
    for (let i = 0; i < run.length; i++) {
      run[i].el.remove();
    }
  }

  function transformCarousels(bodyClone, doc, baseUrl) {
    if (!bodyClone || !doc) return;
    const resolvedBaseUrl = baseUrl || (doc.location ? doc.location.href : '');
    const containers = Array.from(bodyClone.querySelectorAll(CAROUSEL_SELECTOR));
    for (let i = 0; i < containers.length; i++) {
      const container = containers[i];
      if (!bodyClone.contains(container) || container.closest('.fr-carousel')) continue;

      const imgs = Array.from(container.querySelectorAll('img'));
      const seenUrls = new Set();
      const slidesData = [];
      for (let j = 0; j < imgs.length; j++) {
        const img = imgs[j];
        const src = getImageSrc(img, resolvedBaseUrl);
        if (isIgnoredCarouselImage(img, src)) continue;
        if (!seenUrls.has(src)) {
          seenUrls.add(src);
          slidesData.push({ src, caption: extractCaptionForImage(img, null) });
        }
      }

      if (slidesData.length < 2 || !container.parentNode) continue;

      const carousel = buildCarousel(slidesData, doc);
      container.parentNode.replaceChild(carousel, container);
    }

    const galleryParents = [bodyClone].concat(
      Array.from(bodyClone.querySelectorAll('div, section, article, main'))
    );
    for (let i = 0; i < galleryParents.length; i++) {
      const parent = galleryParents[i];
      if (parent !== bodyClone && !bodyClone.contains(parent)) continue;
      if (parent.closest && parent.closest('.fr-carousel')) continue;

      const children = Array.from(parent.children);
      let run = [];
      for (let j = 0; j < children.length; j++) {
        const child = children[j];
        const slide = extractGalleryChildSlide(child, resolvedBaseUrl);
        if (slide) {
          run.push({ el: child, slide });
        } else {
          if (run.length >= 3) {
            groupConsecutiveGalleryRun(parent, run, doc);
          }
          run = [];
        }
      }
      if (run.length >= 3) {
        groupConsecutiveGalleryRun(parent, run, doc);
      }
    }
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

    const matchedDomain = getMatchedDomain(hostname);
    const profile = getProfileForHost(hostname);
    const ld = parseJsonLd(sourceDoc);

    const kickerEl = profile && profile.kicker ? queryFirstValid(sourceDoc, profile.kicker) : null;
    const kicker = (kickerEl ? getInnerText(kickerEl) : '') || ld.kicker || getMetaContent(sourceDoc, ['article:section']) || '';

    const titleEl = profile && profile.title ? queryFirstValid(sourceDoc, profile.title, profile.excludeTitleClosest) : null;
    const title = (titleEl ? getInnerText(titleEl) : '') || ld.title || getMetaContent(sourceDoc, ['og:title', 'twitter:title']) || sourceDoc.title || 'Untitled article';

    const leadEl = profile && profile.lead ? queryFirstValid(sourceDoc, profile.lead) : null;
    const lead = (leadEl ? getInnerText(leadEl) : '') || ld.lead || getMetaContent(sourceDoc, ['description', 'og:description']) || '';

    const bylineSelector = profile && (profile.byline || profile.bylineSelector);
    const bylineEl = bylineSelector ? queryFirstValid(sourceDoc, bylineSelector) : null;
    const byline = ld.byline || (bylineEl ? getInnerText(bylineEl).slice(0, 120) : '') || getMetaContent(sourceDoc, ['author', 'article:author']) || '';

    const authorImgSelector = profile && (profile.authorImage || profile.authorImageSelector);
    const authorImgEl = authorImgSelector ? queryFirstValid(sourceDoc, authorImgSelector) : null;
    const domAuthorImg = authorImgEl ? getImageSrc(authorImgEl, baseUrl) : '';
    const authorImage = isValidAuthorImage(domAuthorImg)
      ? domAuthorImg
      : (isValidAuthorImage(ld.authorImage) ? ld.authorImage : '');

    const siteName =
      SITE_NAMES[matchedDomain] ||
      ld.siteName ||
      getMetaContent(sourceDoc, ['og:site_name']) ||
      normalizeHostname(hostname).replace(/^www\./, '');

    const lang = detectLanguage(sourceDoc, ld);

    const bodySelector = (profile && profile.body) || GENERIC_FALLBACK_PROFILE.body;
    const bodyEl = bodySelector ? pickBestBodyElement(sourceDoc, bodySelector) : null;
    const bodyClone = bodyEl ? bodyEl.cloneNode(true) : sourceDoc.body.cloneNode(true);

    const relatedCollector = { seen: new Set(), items: [] };
    const relatedBlocks = bodyClone.querySelectorAll(INLINE_RELATED_SELECTOR);
    for (let i = 0; i < relatedBlocks.length; i++) {
      collectRelatedLinksFromEl(relatedBlocks[i], baseUrl, relatedCollector);
      relatedBlocks[i].remove();
    }
    const inlineCandidates = bodyClone.querySelectorAll('p, li');
    for (let i = 0; i < inlineCandidates.length; i++) {
      const candidate = inlineCandidates[i];
      if (!bodyClone.contains(candidate)) continue;
      const candidateText = getInnerText(candidate);
      if (RELATED_PREFIX_RE.test(candidateText)) {
        collectRelatedLinksFromEl(candidate, baseUrl, relatedCollector);
        candidate.remove();
      }
    }

    removeMatching(bodyClone, GLOBAL_NOISE_SELECTOR);
    if (profile) {
      removeMatching(bodyClone, profile.cleanSelector);
      if (typeof profile.customClean === 'function') {
        profile.customClean(bodyClone, relatedCollector, baseUrl);
      }
      if (profile.keyPoints) {
        const inBodyKpNodes = Array.from(bodyClone.querySelectorAll(profile.keyPoints));
        if (inBodyKpNodes.length > 0) {
          const kpNode = buildKeyPointsFromNodes(inBodyKpNodes, sourceDoc, profile.keyPointsTitle);
          const firstParent = inBodyKpNodes[0].parentNode;
          if (kpNode && firstParent) {
            firstParent.insertBefore(kpNode, inBodyKpNodes[0]);
            for (let i = 0; i < inBodyKpNodes.length; i++) {
              const p = inBodyKpNodes[i].parentNode;
              inBodyKpNodes[i].remove();
              if (p && p !== kpNode && (p.tagName === 'UL' || p.tagName === 'OL') && !getInnerText(p)) {
                p.remove();
              }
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

    // Prepend key points if they lived outside the body container
    if (profile && profile.keyPoints && !wrapper.querySelector('.fr-key-points')) {
      const outsideKpNodes = Array.from(sourceDoc.querySelectorAll(profile.keyPoints));
      if (outsideKpNodes.length > 0) {
        const kpNode = buildKeyPointsFromNodes(outsideKpNodes, sourceDoc, profile.keyPointsTitle);
        const sanitizedKp = sanitizeNode(kpNode, sourceDoc, baseUrl);
        if (sanitizedKp) {
          wrapper.insertBefore(sanitizedKp, wrapper.firstChild);
        }
      }
    }

    // Prepend hero image if not already in body and not equal to authorImage
    const hero = findHeroMedia(sourceDoc, profile, baseUrl, ld.heroImage);
    const existingImgKeys = new Set();
    const existingImgs = wrapper.querySelectorAll('img');
    for (let i = 0; i < existingImgs.length; i++) {
      const src = existingImgs[i].getAttribute('src') || '';
      if (!src) continue;
      existingImgKeys.add(src);
      const normKey = normalizeImageCompareKey(src);
      if (normKey) {
        existingImgKeys.add(normKey);
      }
    }
    const heroNormKey = hero && hero.src ? normalizeImageCompareKey(hero.src) : '';
    const skipHeroForBodyImages = Boolean(profile && profile.skipHeroIfBodyHasImages && existingImgKeys.size > 0);
    const heroAlreadyInBody = Boolean(
      hero &&
      hero.src &&
      (existingImgKeys.has(hero.src) || (heroNormKey && existingImgKeys.has(heroNormKey)))
    );
    if (hero && hero.src && hero.src !== authorImage && !skipHeroForBodyImages && !heroAlreadyInBody) {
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

    appendRelatedReadsSection(wrapper, relatedCollector.items);

    const outline = buildOutlineAndIds(wrapper);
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
      lang,
      html: wrapper.innerHTML,
      outline,
      wordCount,
      readingTimeMinutes,
      isSelection: false,
      isGlobalNews: true
    };
  }

  global.FocusReaderGlobalNewsExtractor = {
    isGlobalNewsPage,
    extract
  };
})(window);
