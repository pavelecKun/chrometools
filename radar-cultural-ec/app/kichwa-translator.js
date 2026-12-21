/**
 * Traductor y normalizador propio al Kichwa Unificado del Ecuador (Runa Shimi / ALKI-SEIBE).
 * Combina glosario cultural ecuatoriano + Google Translate (sl=es&tl=qu) +
 * adaptación ortográfica y morfológica del quechua sureño al Kichwa ecuatoriano.
 */

const KICHWA_PHRASE_GLOSSARY = [
  [/\borquesta sinf[oó]nica\b/gi, 'Hatun Taki Tantanakuy'],
  [/\borquesta filarm[oó]nica\b/gi, 'Taki Tantanakuy'],
  [/\bconcierto navide[nñ]o\b/gi, 'Navidad Taki Rikuchiy'],
  [/\bconcierto\b/gi, 'Taki Rikuchiy'],
  [/\bfestival\b/gi, 'Raymi'],
  [/\bmuseo\b/gi, 'Ñawpa Wasi'],
  [/\bteatro\b/gi, 'Aranway Wasi'],
  [/\buniversidad\b/gi, 'Hatun Yachaywasi'],
  [/\bconservatorio\b/gi, 'Taki Yachaywasi'],
  [/\bescuela de m[uú]sica\b/gi, 'Taki Yachaywasi'],
  [/\bbecas?\b/gi, 'Yachay Yanapay'],
  [/\bmaestr[ií]as?\b/gi, 'Hatun Yachay'],
  [/\bdoctorados?\b/gi, 'Aswan Hatun Yachay'],
  [/\bfondos? concursables?\b/gi, 'Kullki Yanapay'],
  [/\bconvocatorias?\b/gi, 'Kayay'],
  [/\bcultura\b/gi, 'Kawsay'],
  [/\bcultural(es)?\b/gi, 'kawsaypak'],
  [/\bpatrimonio\b/gi, 'Ñawpa Kawsay'],
  [/\bcomunidad de lectura\b/gi, 'Killka Mashikuna'],
  [/\binscripciones?\b/gi, 'Killkariy'],
  [/\badmisiones?\b/gi, 'Yaykuy'],
  [/\bentrada libre\b/gi, 'Yankalla yaykuy'],
  [/\bgratuito\b/gi, 'Yankalla'],
];

const SOUTHERN_TO_KICHWA_EC_WORDS = [
  [/\bllapa\b/gi, 'tukuy'],
  [/\blliw\b/gi, 'tukuy'],
  [/\ballin\b/gi, 'alli'],
  [/\ballillan\b/gi, 'allilla'],
  [/\bsumaq\b/gi, 'sumak'],
  [/\bmosoq\b/gi, 'mushuk'],
  [/\bmusuq\b/gi, 'mushuk'],
  [/\bqillqa/gi, 'killka'],
  [/\bqelqa/gi, 'killka'],
  [/\bqhari\b/gi, 'kari'],
  [/\bqari\b/gi, 'kari'],
  [/\bqhawa/gi, 'kawa'],
  [/\bqawa/gi, 'kawa'],
  [/\bqhatu/gi, 'katu'],
  [/\bqori\b/gi, 'kuri'],
  [/\bquri\b/gi, 'kuri'],
  [/\bqullqi/gi, 'kullki'],
  [/\bqolqe/gi, 'kullki'],
  [/\byachay wasi/gi, 'yachaywasi'],
  [/\btakiy\b/gi, 'taki'],
  [/\bwillakuy/gi, 'willay'],
];

/**
 * Adapta texto en quechua sureño (salida estándar de Google Translate `qu`)
 * a la ortografía unificada del Kichwa del Ecuador:
 * - Elimina apóstrofos glotales/aspirados (k', ch', p', t', q', h)
 * - Convierte `q` -> `k`
 * - Ajusta sufijos característicos: -paq -> -pak, -sqa -> -shka, -chka -> -ku
 */
export function normalizeSouthernQuechuaToKichwaEC(text) {
  let out = (text || '').trim();
  if (!out) return '';

  for (const [re, rep] of SOUTHERN_TO_KICHWA_EC_WORDS) {
    out = out.replace(re, rep);
  }

  // Quitar marcas glotalizadas/aspiradas de quechua sureño
  out = out.replace(/([kptq]|ch)['’h]/gi, '$1');
  // Ortografía unificada Ecuador: q -> k (no hay /q/ uvular en Kichwa EC)
  out = out.replace(/Q/g, 'K').replace(/q/g, 'k');
  // Sufijos frecuentes: -paq -> -pak, -sqa -> -shka, -chka -> -ku
  out = out.replace(/pak\b/gi, 'pak');
  out = out.replace(/ska\b/gi, 'shka');
  out = out.replace(/chka/gi, 'ku');

  return out;
}

/**
 * Pre-aplica glosario cultural ecuatoriano antes de enviar a Google Translate
 * o como respaldo directo si no hay conexión.
 */
export function applyEcuadorianKichwaGlossary(spanishText) {
  let text = (spanishText || '').trim();
  if (!text) return '';
  for (const [re, rep] of KICHWA_PHRASE_GLOSSARY) {
    text = text.replace(re, rep);
  }
  return text;
}
