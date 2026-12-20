export const DISCIPLINES = [
  { id: 'all', label: 'Todas' },
  { id: 'musica', label: 'Música' },
  { id: 'teatro', label: 'Teatro' },
  { id: 'danza', label: 'Danza' },
  { id: 'visuales', label: 'Artes Visuales' },
  { id: 'cine', label: 'Cine' },
  { id: 'literatura', label: 'Literatura' },
  { id: 'general', label: 'Multidisciplinar' },
];

export const OPPORTUNITY_TYPES = [
  { id: 'all', label: 'Todos' },
  { id: 'fondo_concursable', label: 'Fondos' },
  { id: 'beca', label: 'Becas' },
  { id: 'doctorado', label: 'Doctorados' },
  { id: 'maestria', label: 'Maestrías' },
  { id: 'residencia', label: 'Residencias' },
];

export const OPPORTUNITY_TYPE_LABELS = {
  fondo_concursable: 'Fondo Concursable',
  beca: 'Beca',
  doctorado: 'Doctorado',
  maestria: 'Maestría',
  residencia: 'Residencia',
};

export const DISCIPLINE_LABELS = Object.fromEntries(
  DISCIPLINES.map((d) => [d.id, d.label])
);

const MS_PER_DAY = 86_400_000;

export function parseIsoDateLocal(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dt = new Date(year, month, day);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

export function getDeadlineStatus(dateStr, now = new Date()) {
  const target = parseIsoDateLocal(dateStr);
  if (!target) {
    return { status: 'open', daysLeft: null, label: 'Abierta' };
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / MS_PER_DAY);

  if (diffDays < 0) {
    return { status: 'closed', daysLeft: diffDays, label: 'Cerrada' };
  }
  if (diffDays === 0) {
    return { status: 'urgent', daysLeft: 0, label: 'Cierra hoy' };
  }
  if (diffDays <= 7) {
    return {
      status: 'urgent',
      daysLeft: diffDays,
      label: diffDays === 1 ? 'Cierra mañana' : `Cierra en ${diffDays} días`,
    };
  }
  if (diffDays <= 21) {
    return { status: 'soon', daysLeft: diffDays, label: `Cierra en ${diffDays} días` };
  }
  return { status: 'open', daysLeft: diffDays, label: 'Abierta' };
}

export function formatShortDate(dateStr) {
  const dt = parseIsoDateLocal(dateStr);
  if (!dt) return dateStr || '';
  return dt.toLocaleDateString('es-EC', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function matchesSearch(item, query) {
  const q = normalizeText(query).trim();
  if (!q) return true;
  const haystack = normalizeText(
    [
      item.titulo,
      item.institucion,
      item.fuente,
      item.ciudad,
      item.resumen,
      item.lugar,
      item.monto_o_beneficio,
      ...(Array.isArray(item.disciplinas) ? item.disciplinas : []),
    ].join(' ')
  );
  return haystack.includes(q);
}

export function matchesDiscipline(item, discipline) {
  if (!discipline || discipline === 'all') return true;
  const list = Array.isArray(item.disciplinas) ? item.disciplinas : [];
  return list.includes(discipline) || list.includes('general');
}

export function matchesCity(item, city) {
  if (!city || city === 'all') return true;
  const target = normalizeText(city);
  const itemCity = normalizeText(item.ciudad || '');
  if (target === 'nacional') {
    return itemCity.includes('nacional') || itemCity.includes('ecuador');
  }
  return itemCity.includes(target);
}

export function filterOpportunities(
  items,
  { query = '', discipline = 'all', type = 'all', city = 'all', favoritesOnly = false, favorites = [] } = {},
  now = new Date()
) {
  const favSet = new Set(favorites);
  return (items || [])
    .filter((item) => {
      if (favoritesOnly && !favSet.has(item.id)) return false;
      if (type !== 'all' && item.tipo !== type) return false;
      if (!matchesDiscipline(item, discipline)) return false;
      if (!matchesCity(item, city)) return false;
      if (!matchesSearch(item, query)) return false;
      return true;
    })
    .sort((a, b) => {
      const favDiff = Number(favSet.has(b.id)) - Number(favSet.has(a.id));
      if (favDiff !== 0) return favDiff;

      const aDeadline = getDeadlineStatus(a.fecha_cierre, now);
      const bDeadline = getDeadlineStatus(b.fecha_cierre, now);
      if (aDeadline.status === 'closed' && bDeadline.status !== 'closed') return 1;
      if (bDeadline.status === 'closed' && aDeadline.status !== 'closed') return -1;

      const aDays = aDeadline.daysLeft ?? 9999;
      const bDays = bDeadline.daysLeft ?? 9999;
      return aDays - bDays;
    });
}

export function filterGenericItems(
  items,
  { query = '', discipline = 'all', city = 'all', favoritesOnly = false, favorites = [] } = {}
) {
  const favSet = new Set(favorites);
  return (items || []).filter((item) => {
    if (favoritesOnly && !favSet.has(item.id)) return false;
    if (!matchesDiscipline(item, discipline)) return false;
    if (!matchesCity(item, city)) return false;
    if (!matchesSearch(item, query)) return false;
    return true;
  });
}
