document.addEventListener('DOMContentLoaded', () => {
  const items = window.UARTES_ITEMS || [];
  const searchEl = document.getElementById('search');
  const tabsEl = document.getElementById('tabs');
  const listEl = document.getElementById('list');
  const countEl = document.getElementById('count');
  const statusEl = document.getElementById('status');

  let activeCategory = 'all';

  function showStatus(msg) {
    statusEl.textContent = msg;
    setTimeout(() => {
      if (statusEl.textContent === msg) statusEl.textContent = '';
    }, 2000);
  }

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      showStatus(`${label} copiado`);
    } catch (_) {
      showStatus('No se pudo copiar');
    }
  }

  function createIcon(svgInner) {
    const span = document.createElement('span');
    span.style.display = 'inline-flex';
    span.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${svgInner}</svg>`;
    return span;
  }

  const COPY_ICON = '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>';
  const MAIL_ICON = '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>';
  const LINK_ICON = '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" x2="21" y1="14" y2="3"/>';

  function render() {
    const q = searchEl.value.trim().toLowerCase();
    const filtered = items.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) return false;
      if (!q) return true;
      const haystack = `${item.title} ${item.subtitle || ''} ${item.email || ''} ${item.tags || ''}`.toLowerCase();
      return haystack.includes(q);
    });

    countEl.textContent = `${filtered.length} resultados`;
    listEl.innerHTML = '';

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty">No se encontraron coincidencias</div>';
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'card';

      const titleEl = document.createElement('div');
      titleEl.className = 'card-title';
      titleEl.textContent = item.title;
      card.appendChild(titleEl);

      if (item.subtitle) {
        const subEl = document.createElement('div');
        subEl.className = 'card-sub';
        subEl.textContent = item.subtitle;
        card.appendChild(subEl);
      }

      if (item.email) {
        const emailEl = document.createElement('div');
        emailEl.className = 'card-email';
        emailEl.textContent = item.email;
        card.appendChild(emailEl);
      }

      const actionsEl = document.createElement('div');
      actionsEl.className = 'card-actions';

      if (item.email) {
        const copyEmailBtn = document.createElement('button');
        copyEmailBtn.className = 'btn';
        copyEmailBtn.appendChild(createIcon(COPY_ICON));
        copyEmailBtn.appendChild(document.createTextNode('Copiar correo'));
        copyEmailBtn.addEventListener('click', () => copyText(item.email, 'Correo'));
        actionsEl.appendChild(copyEmailBtn);

        const mailLink = document.createElement('a');
        mailLink.className = 'btn';
        mailLink.href = `mailto:${item.email}`;
        mailLink.appendChild(createIcon(MAIL_ICON));
        mailLink.appendChild(document.createTextNode('Escribir'));
        actionsEl.appendChild(mailLink);
      }

      if (item.phone) {
        const copyPhoneBtn = document.createElement('button');
        copyPhoneBtn.className = 'btn';
        copyPhoneBtn.appendChild(createIcon(COPY_ICON));
        copyPhoneBtn.appendChild(document.createTextNode(item.displayPhone || 'Copiar teléfono'));
        copyPhoneBtn.addEventListener('click', () => copyText(item.displayPhone || item.phone, 'Teléfono'));
        actionsEl.appendChild(copyPhoneBtn);
      }

      if (item.url) {
        const openBtn = document.createElement('a');
        openBtn.className = 'btn btn-primary';
        openBtn.href = item.url;
        openBtn.target = '_blank';
        openBtn.rel = 'noopener noreferrer';
        openBtn.appendChild(createIcon(LINK_ICON));
        openBtn.appendChild(document.createTextNode('Abrir'));
        actionsEl.appendChild(openBtn);
      }

      card.appendChild(actionsEl);
      frag.appendChild(card);
    });

    listEl.appendChild(frag);
  }

  tabsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    tabsEl.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    activeCategory = btn.dataset.cat;
    render();
  });

  searchEl.addEventListener('input', render);
  render();
});
